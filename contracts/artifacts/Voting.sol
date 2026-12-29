// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title Voting
 * @notice Multi-election decentralized voting smart contract
 * @dev Identity verification is handled off-chain. Elections are isolated
 *      via electionId — all state is nested under it.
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

    // STATE VARIABLES
    address public immutable admin;

    uint256 public electionCount;

    mapping(uint256 => Election) public elections;
    mapping(uint256 => mapping(uint256 => Candidate)) private candidates; // electionId => candidateId => Candidate
    mapping(uint256 => mapping(address => bool)) public registeredVoters; // electionId => voter => bool
    mapping(uint256 => mapping(address => bool)) public hasVoted;         // electionId => voter => bool
    mapping(uint256 => mapping(address => bool)) public registrationVerifiers; // electionId => verifier => bool

    // EVENTS
    event ElectionCreated(uint256 indexed electionId, string title, address indexed superAdmin);
    event CandidateAdded(uint256 indexed electionId, uint256 indexed candidateId, string name);
    event VoterAuthorized(uint256 indexed electionId, address indexed voter);
    event VoterRevoked(uint256 indexed electionId, address indexed voter);
    event RegistrationVerifierAssigned(uint256 indexed electionId, address indexed verifier);
    event RegistrationVerifierRemoved(uint256 indexed electionId, address indexed verifier);
    event ElectionStarted(uint256 indexed electionId, uint256 timestamp);
    event ElectionEnded(uint256 indexed electionId, uint256 timestamp);
    event VoteCast(uint256 indexed electionId, address indexed voter, uint256 indexed candidateId);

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
    function createElection(string memory title, uint256 votingStart, uint256 votingEnd) external returns (uint256) {
        require(bytes(title).length > 0, "Empty title");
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

    function assignRegistrationVerifier(uint256 electionId, address verifier)
        external
        electionExists(electionId)
        onlySuperAdminOrServer(electionId)
    {
        require(verifier != address(0), "Invalid address");
        registrationVerifiers[electionId][verifier] = true;
        emit RegistrationVerifierAssigned(electionId, verifier);
    }

    function removeRegistrationVerifier(uint256 electionId, address verifier)
        external
        electionExists(electionId)
        onlySuperAdmin(electionId)
    {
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

    // USER FUNCTION
    /**
     * @param permitDeadline Unix time after which the permit is no longer valid
     * @param permit Server (`admin`) signature issued after the voter passed the voting OTP.
     *        It names the voter and election only, so the server never learns the chosen candidate here.
     */
    function vote(uint256 electionId, uint256 candidateId, uint256 permitDeadline, bytes calldata permit)
        external
        electionExists(electionId)
        electionActive(electionId)
    {
        Election storage election = elections[electionId];
        require(election.electionStarted, "Election not started");
        require(block.timestamp < election.votingEnd, "Voting period is over");
        require(registeredVoters[electionId][msg.sender], "Not registered");
        require(!hasVoted[electionId][msg.sender], "Already voted");
        require(candidateId >= 1 && candidateId <= election.candidateCount, "Invalid candidate");
        require(block.timestamp <= permitDeadline, "Voting permit expired");
        require(_permitSigner(electionId, msg.sender, permitDeadline, permit) == admin, "Invalid voting permit");

        hasVoted[electionId][msg.sender] = true;
        candidates[electionId][candidateId].voteCount += 1;

        emit VoteCast(electionId, msg.sender, candidateId);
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

    function getWinner(uint256 electionId) external view electionExists(electionId) returns (string memory winnerName) {
        Election storage election = elections[electionId];
        require(!election.isActive, "Election still active");
        require(election.candidateCount > 0, "No candidates");

        uint256 winningVoteCount = 0;
        uint256 winnerId = 1;
        for (uint256 i = 1; i <= election.candidateCount; i++) {
            if (candidates[electionId][i].voteCount > winningVoteCount) {
                winningVoteCount = candidates[electionId][i].voteCount;
                winnerId = i;
            }
        }
        return candidates[electionId][winnerId].name;
    }
}
