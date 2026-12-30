// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title Voting
 * @notice Multi-election decentralized voting smart contract
 * @dev Identity verification is handled off-chain. Elections are isolated
 *      via electionId — all state is nested under it.
 *
 *      Votes are encrypted. The election super admin and one verifier each hold a secret key.
 *      Every vote is locked with both keys in the voter's browser. After the election ends,
 *      both keys are released here and this contract decrypts and counts the votes itself.
 */
contract Voting {
    // STRUCTS
    struct Candidate {
        uint256 id;
        string name;
        uint256 voteCount;
    }

    struct Election {
        uint256 id;
        string title;
        address superAdmin;
        bool isActive;
        bool electionStarted;
        uint256 candidateCount;
        uint256 votingStart; // unix seconds
        uint256 votingEnd;   // unix seconds
    }

    /// @dev Point on the secp256k1 curve
    struct PublicKey {
        uint256 x;
        uint256 y;
    }

    /// @dev An encrypted vote, see sealVote() in frontend/src/utils/voteCrypto.js
    struct SealedVote {
        uint256 ephemeralX;     // the voter's one-time public key (x coordinate)
        uint8 ephemeralParity;  // 0 if its y coordinate is even, 1 if odd
        address voter;
        bytes32 sealedChoice;   // candidate ID XOR a key that needs both secrets
    }

    struct VoteKeys {
        bytes32 electionCode;   // random, part of the message that the key holders sign
        PublicKey adminKey;
        PublicKey verifierKey;
        address keyHolder;      // the verifier whose key is used, fixed when the election starts
        uint256 adminSecret;    // 0 until released
        uint256 verifierSecret; // 0 until released
        uint256 openedVotes;
        uint256 invalidVotes;
        bool resultsOpen;
    }

    // Order of the secp256k1 group, its field size, and the x coordinate of its generator
    uint256 private constant N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141;
    uint256 private constant P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2F;
    uint256 private constant GX = 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798;

    // STATE VARIABLES
    address public immutable admin;

    uint256 public electionCount;

    mapping(uint256 => Election) public elections;
    mapping(uint256 => mapping(uint256 => Candidate)) private candidates; // electionId => candidateId => Candidate
    mapping(uint256 => mapping(address => bool)) public registeredVoters; // electionId => voter => bool
    mapping(uint256 => mapping(address => bool)) public hasVoted;         // electionId => voter => bool
    mapping(uint256 => mapping(address => bool)) public registrationVerifiers; // electionId => verifier => bool
    mapping(uint256 => VoteKeys) private voteKeys;
    mapping(uint256 => SealedVote[]) private sealedVotes;
    mapping(uint256 => address[]) private verifierList; // electionId => every verifier ever assigned
    mapping(uint256 => mapping(address => PublicKey)) public verifierKeys; // electionId => verifier => key

    // EVENTS
    event ElectionCreated(uint256 indexed electionId, string title, address indexed superAdmin);
    event CandidateAdded(uint256 indexed electionId, uint256 indexed candidateId, string name);
    event VoterAuthorized(uint256 indexed electionId, address indexed voter);
    event VoterRevoked(uint256 indexed electionId, address indexed voter);
    event RegistrationVerifierAssigned(uint256 indexed electionId, address indexed verifier);
    event RegistrationVerifierRemoved(uint256 indexed electionId, address indexed verifier);
    event ElectionStarted(uint256 indexed electionId, uint256 timestamp);
    event ElectionEnded(uint256 indexed electionId, uint256 timestamp);
    event VoteCast(uint256 indexed electionId, address indexed voter);
    event KeyReleased(uint256 indexed electionId, bool byAdmin);
    event ResultsOpened(uint256 indexed electionId, uint256 totalVotes, uint256 invalidVotes);

    // MODIFIERS
    modifier onlyAdmin() {
        require(msg.sender == admin, "Only admin allowed");
        _;
    }

    modifier onlySuperAdmin(uint256 electionId) {
        require(msg.sender == elections[electionId].superAdmin, "Only election super admin allowed");
        _;
    }

    /// @dev `admin` is the backend server key. It relays actions already authorised off-chain.
    modifier onlySuperAdminOrServer(uint256 electionId) {
        require(
            msg.sender == elections[electionId].superAdmin || msg.sender == admin,
            "Only election super admin allowed"
        );
        _;
    }

    modifier onlyRegistrar(uint256 electionId) {
        require(
            msg.sender == elections[electionId].superAdmin ||
                msg.sender == admin ||
                registrationVerifiers[electionId][msg.sender],
            "Only super admin or registration verifier allowed"
        );
        _;
    }

    modifier electionExists(uint256 electionId) {
        require(electionId >= 1 && electionId <= electionCount, "Election does not exist");
        _;
    }

    modifier electionActive(uint256 electionId) {
        require(elections[electionId].isActive, "Election not active");
        _;
    }

    modifier beforeElection(uint256 electionId) {
        require(!elections[electionId].electionStarted, "Election already started");
        _;
    }

    // CONSTRUCTOR
    constructor() {
        admin = msg.sender;
    }

    // ADMIN FUNCTIONS
    /**
     * @param electionCode Random value. The key holders sign it to create their keys again later.
     * @param adminKey Public half of the creator's vote key
     */
    function createElection(
        string memory title,
        uint256 votingStart,
        uint256 votingEnd,
        bytes32 electionCode,
        PublicKey calldata adminKey
    ) external returns (uint256) {
        require(bytes(title).length > 0, "Empty title");
        require(electionCode != bytes32(0), "Missing election code");
        _requireValidKey(adminKey);
        require(votingStart < votingEnd, "Invalid voting period");
        require(votingEnd > block.timestamp, "Voting period already over");

        electionCount += 1;
        uint256 electionId = electionCount;

        elections[electionId] = Election({
            id: electionId,
            title: title,
            superAdmin: msg.sender,
            isActive: false,
            electionStarted: false,
            candidateCount: 0,
            votingStart: votingStart,
            votingEnd: votingEnd
        });

        voteKeys[electionId].electionCode = electionCode;
        voteKeys[electionId].adminKey = adminKey;

        emit ElectionCreated(electionId, title, msg.sender);
        return electionId;
    }

    function addCandidate(uint256 electionId, string memory name)
        external
        electionExists(electionId)
        onlySuperAdmin(electionId)
        beforeElection(electionId)
    {
        require(bytes(name).length > 0, "Empty name");

        Election storage election = elections[electionId];
        uint256 id = election.candidateCount + 1;
        candidates[electionId][id] = Candidate(id, name, 0);
        election.candidateCount = id;

        emit CandidateAdded(electionId, id, name);
    }

    /// @param key Public half of the verifier's vote key
    function assignRegistrationVerifier(uint256 electionId, address verifier, PublicKey calldata key)
        external
        electionExists(electionId)
        onlySuperAdminOrServer(electionId)
    {
        require(verifier != address(0), "Invalid address");
        require(verifier != elections[electionId].superAdmin, "Verifier must not be the election super admin");
        require(voteKeys[electionId].keyHolder != verifier, "This verifier's key is in use");
        _requireValidKey(key);
        // Otherwise one person could open the votes alone
        require(key.x != voteKeys[electionId].adminKey.x, "Verifier must have a different key");

        PublicKey storage known = verifierKeys[electionId][verifier];
        if (known.x == 0) {
            verifierList[electionId].push(verifier);
            verifierKeys[electionId][verifier] = key;
        } else {
            // A key cannot be swapped after the verifier has checked it
            require(known.x == key.x && known.y == key.y, "This verifier already has another key");
        }
        registrationVerifiers[electionId][verifier] = true;
        emit RegistrationVerifierAssigned(electionId, verifier);
    }

    function removeRegistrationVerifier(uint256 electionId, address verifier)
        external
        electionExists(electionId)
        onlySuperAdmin(electionId)
    {
        VoteKeys storage keys = voteKeys[electionId];
        require(keys.keyHolder != verifier || keys.resultsOpen, "This verifier's key is needed to open the results");

        registrationVerifiers[electionId][verifier] = false;
        emit RegistrationVerifierRemoved(electionId, verifier);
    }

    function authorizeVoter(uint256 electionId, address voter)
        external
        electionExists(electionId)
        onlyRegistrar(electionId)
    {
        require(voter != address(0), "Invalid address");
        require(!registeredVoters[electionId][voter], "Already registered");

        registeredVoters[electionId][voter] = true;
        emit VoterAuthorized(electionId, voter);
    }

    /// @notice Withdraw a voter's authorization. Only possible before the election starts.
    function revokeVoter(uint256 electionId, address voter)
        external
        electionExists(electionId)
        onlyRegistrar(electionId)
        beforeElection(electionId)
    {
        require(registeredVoters[electionId][voter], "Not registered");

        registeredVoters[electionId][voter] = false;
        emit VoterRevoked(electionId, voter);
    }

    function startElection(uint256 electionId) external electionExists(electionId) onlySuperAdmin(electionId) {
        Election storage election = elections[electionId];
        require(!election.electionStarted, "Already started");
        require(election.candidateCount > 0, "No candidates");
        require(block.timestamp >= election.votingStart, "Voting period has not begun");
        require(block.timestamp < election.votingEnd, "Voting period is over");

        address keyHolder = _firstVerifier(electionId);
        require(keyHolder != address(0), "A verifier must register before the election can start");
        voteKeys[electionId].keyHolder = keyHolder;
        voteKeys[electionId].verifierKey = verifierKeys[electionId][keyHolder];

        election.isActive = true;
        election.electionStarted = true;
        emit ElectionStarted(electionId, block.timestamp);
    }

    function endElection(uint256 electionId)
        external
        electionExists(electionId)
        onlySuperAdmin(electionId)
        electionActive(electionId)
    {
        elections[electionId].isActive = false;
        emit ElectionEnded(electionId, block.timestamp);
    }

    // OPENING THE RESULTS
    /**
     * @notice Publish one of the two secret keys after the election has ended.
     * @dev Anyone may send this, because only the right key is accepted. A released key is public
     *      and works for this election only. It reveals nothing about the holder's wallet key.
     */
    function releaseKey(uint256 electionId, uint256 secret) external electionExists(electionId) {
        require(elections[electionId].electionStarted, "Election not started");
        require(!elections[electionId].isActive, "Election still active");
        require(secret > 0 && secret < N, "Wrong key for this election");

        VoteKeys storage keys = voteKeys[electionId];
        address keyAddress = _multiply(GX, 0, secret);
        bool byAdmin = keyAddress == _toAddress(keys.adminKey);

        if (byAdmin) {
            require(keys.adminSecret == 0, "Key already released");
            keys.adminSecret = secret;
        } else {
            require(keyAddress == _toAddress(keys.verifierKey), "Wrong key for this election");
            require(keys.verifierSecret == 0, "Key already released");
            keys.verifierSecret = secret;
        }
        emit KeyReleased(electionId, byAdmin);
    }

    /**
     * @notice Decrypt and count up to `limit` votes. Repeat until resultsOpen is true.
     * @dev Anyone may send this. The result depends only on the stored votes and keys.
     */
    function openVotes(uint256 electionId, uint256 limit) external electionExists(electionId) {
        VoteKeys storage keys = voteKeys[electionId];
        require(keys.adminSecret != 0 && keys.verifierSecret != 0, "Both keys must be released first");
        require(!keys.resultsOpen, "Results already open");

        SealedVote[] storage votes = sealedVotes[electionId];
        uint256 candidateCount = elections[electionId].candidateCount;
        uint256 index = keys.openedVotes;
        uint256 end = votes.length - index > limit ? index + limit : votes.length;

        for (; index < end; index++) {
            uint256 choice = _openVote(electionId, votes[index], keys.adminSecret, keys.verifierSecret);
            if (choice >= 1 && choice <= candidateCount) {
                candidates[electionId][choice].voteCount += 1;
            } else {
                keys.invalidVotes += 1;
            }
        }
        keys.openedVotes = end;

        if (end == votes.length) {
            keys.resultsOpen = true;
            emit ResultsOpened(electionId, end, keys.invalidVotes);
        }
    }

    function _openVote(uint256 electionId, SealedVote storage sealedVote, uint256 adminSecret, uint256 verifierSecret)
        private
        view
        returns (uint256)
    {
        uint256 x = sealedVote.ephemeralX;
        bytes32 key = keccak256(
            abi.encode(
                _multiply(x, sealedVote.ephemeralParity, adminSecret),
                _multiply(x, sealedVote.ephemeralParity, verifierSecret),
                x,
                electionId,
                sealedVote.voter
            )
        );
        return uint256(sealedVote.sealedChoice ^ key);
    }

    /**
     * @dev Multiplies a curve point by `secret` and returns the result as an address.
     *      ecrecover(h, v, r, s) computes (s * R - h * G) / r. With h = 0 and s = secret * r that is secret * R.
     */
    function _multiply(uint256 x, uint8 parity, uint256 secret) private pure returns (address) {
        return ecrecover(bytes32(0), 27 + parity, bytes32(x), bytes32(mulmod(secret, x, N)));
    }

    function _toAddress(PublicKey storage key) private view returns (address) {
        return address(uint160(uint256(keccak256(abi.encode(key.x, key.y)))));
    }

    function _requireValidKey(PublicKey calldata key) private pure {
        bool onCurve = key.x != 0 && key.x < P && key.y < P &&
            mulmod(key.y, key.y, P) == addmod(mulmod(mulmod(key.x, key.x, P), key.x, P), 7, P);
        require(onCurve, "Invalid vote key");
    }

    function _firstVerifier(uint256 electionId) private view returns (address) {
        address[] storage list = verifierList[electionId];
        for (uint256 i = 0; i < list.length; i++) {
            if (registrationVerifiers[electionId][list[i]]) return list[i];
        }
        return address(0);
    }

    // USER FUNCTION
    /**
     * @param ephemeralX, ephemeralParity, sealedChoice The encrypted vote, see SealedVote
     * @param permitDeadline Unix time after which the permit is no longer valid
     * @param permit Server (`admin`) signature issued after the voter passed the voting OTP.
     *        It names the voter and election only, so the server never learns the chosen candidate here.
     */
    function vote(
        uint256 electionId,
        uint256 ephemeralX,
        uint8 ephemeralParity,
        bytes32 sealedChoice,
        uint256 permitDeadline,
        bytes calldata permit
    )
        external
        electionExists(electionId)
        electionActive(electionId)
    {
        Election storage election = elections[electionId];
        require(election.electionStarted, "Election not started");
        require(block.timestamp < election.votingEnd, "Voting period is over");
        require(registeredVoters[electionId][msg.sender], "Not registered");
        require(!hasVoted[electionId][msg.sender], "Already voted");
        require(
            ephemeralX > 0 && ephemeralX < N && ephemeralParity <= 1 &&
                _multiply(ephemeralX, ephemeralParity, 1) != address(0),
            "Invalid encrypted vote"
        );
        require(block.timestamp <= permitDeadline, "Voting permit expired");
        require(_permitSigner(electionId, msg.sender, permitDeadline, permit) == admin, "Invalid voting permit");

        hasVoted[electionId][msg.sender] = true;
        sealedVotes[electionId].push(SealedVote(ephemeralX, ephemeralParity, msg.sender, sealedChoice));

        emit VoteCast(electionId, msg.sender);
    }

    function _permitSigner(uint256 electionId, address voter, uint256 permitDeadline, bytes calldata permit)
        private
        view
        returns (address)
    {
        require(permit.length == 65, "Invalid voting permit");
        bytes32 digest = keccak256(abi.encode(block.chainid, address(this), electionId, voter, permitDeadline));
        bytes32 signedHash = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", digest));
        return ecrecover(signedHash, uint8(permit[64]), bytes32(permit[0:32]), bytes32(permit[32:64]));
    }

    // VIEW FUNCTIONS
    /// @notice What a browser needs to create a key or to encrypt a vote
    function getVoteKeys(uint256 electionId)
        external
        view
        electionExists(electionId)
        returns (bytes32 electionCode, PublicKey memory adminKey, PublicKey memory verifierKey, address keyHolder)
    {
        VoteKeys storage keys = voteKeys[electionId];
        return (keys.electionCode, keys.adminKey, keys.verifierKey, keys.keyHolder);
    }

    function getOpeningStatus(uint256 electionId)
        external
        view
        electionExists(electionId)
        returns (bool adminReleased, bool verifierReleased, uint256 totalVotes, uint256 invalidVotes, bool resultsOpen)
    {
        VoteKeys storage keys = voteKeys[electionId];
        return (
            keys.adminSecret != 0,
            keys.verifierSecret != 0,
            sealedVotes[electionId].length,
            keys.invalidVotes,
            keys.resultsOpen
        );
    }

    function getSealedVote(uint256 electionId, uint256 index) external view returns (SealedVote memory) {
        return sealedVotes[electionId][index];
    }

    /// @dev voteCount stays 0 until the votes are opened
    function getCandidates(uint256 electionId)
        external
        view
        electionExists(electionId)
        returns (Candidate[] memory)
    {
        uint256 count = elections[electionId].candidateCount;
        Candidate[] memory result = new Candidate[](count);
        for (uint256 i = 0; i < count; i++) {
            result[i] = candidates[electionId][i + 1];
        }
        return result;
    }

    function getCandidate(uint256 electionId, uint256 id)
        external
        view
        electionExists(electionId)
        returns (Candidate memory)
    {
        require(id >= 1 && id <= elections[electionId].candidateCount, "Invalid ID");
        return candidates[electionId][id];
    }

    function getResults(uint256 electionId) external view returns (Candidate[] memory) {
        return this.getCandidates(electionId);
    }

    function getCandidateCount(uint256 electionId) external view electionExists(electionId) returns (uint256) {
        return elections[electionId].candidateCount;
    }

    function getElectionStatus(uint256 electionId)
        external
        view
        electionExists(electionId)
        returns (bool active, bool started)
    {
        Election storage election = elections[electionId];
        return (election.isActive, election.electionStarted);
    }

    function getElectionCount() external view returns (uint256) {
        return electionCount;
    }

    /// @return winnerName Empty if there are no valid votes or if there is a tie
    function getWinner(uint256 electionId) external view electionExists(electionId) returns (string memory winnerName) {
        Election storage election = elections[electionId];
        require(voteKeys[electionId].resultsOpen, "Results are not open yet");

        uint256 winningVoteCount = 0;
        uint256 winnerId = 0; // no candidate has ID 0, so its name is empty
        for (uint256 i = 1; i <= election.candidateCount; i++) {
            uint256 voteCount = candidates[electionId][i].voteCount;
            if (voteCount > winningVoteCount) {
                winningVoteCount = voteCount;
                winnerId = i;
            } else if (voteCount == winningVoteCount) {
                winnerId = 0; // tie, unless a later candidate has more votes
            }
        }
        return candidates[electionId][winnerId].name;
    }
}
