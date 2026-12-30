const { ethers } = require('ethers');

// Configuration
const RPC_URL = 'http://127.0.0.1:8545';

// Lazy Contract Instance
let _contract = null;
let _provider = null;
let _lastKnownBlockHash = null; // used to detect Hardhat node resets
let _lastKnownContractAddress = null; // used to detect redeployments

const getContractAddress = () => {
  const path = require('path');
  require('dotenv').config({ path: path.join(__dirname, '../../.env'), override: true, quiet: true });
  return process.env.CONTRACT_ADDRESS;
};

const getContractAbi = () => {
  const artifact = require('../config/contractABI.json');
  return artifact.abi ? artifact.abi : artifact;
};

const getProvider = () => {
  if (!_provider) {
    _provider = new ethers.JsonRpcProvider(RPC_URL, undefined, {
      cacheTimeout: -1, // a cached nonce makes back-to-back transactions fail
    });
  }
  return _provider;
};

/**
 * Detects if the Hardhat node has been restarted by checking whether the
 * genesis block hash has changed since last use.
 */
const hasNodeRestarted = async (provider) => {
  try {
    const genesisBlock = await provider.getBlock(0);
    if (!genesisBlock) return true;
    if (_lastKnownBlockHash && _lastKnownBlockHash !== genesisBlock.hash) {
      console.warn('[BlockchainService] Hardhat node restart detected — rebuilding contract instance.');
      return true;
    }
    _lastKnownBlockHash = genesisBlock.hash;
    return false;
  } catch {
    return true;
  }
};

const getContract = async () => {
  try {
    const abi = getContractAbi();
    const provider = getProvider();

    const currentContractAddress = getContractAddress();

    const nodeRestarted = _contract && await hasNodeRestarted(provider);
    const addressChanged = _contract && _lastKnownContractAddress !== currentContractAddress;

    if (nodeRestarted || addressChanged) {
      console.log(`[BlockchainService] Rebuilding contract instance. Reason: ${nodeRestarted ? 'Node restarted' : 'Contract address changed'}`);
      _contract = null;
    }

    if (!_contract) {
      if (!currentContractAddress) {
        throw new Error('CONTRACT_ADDRESS is not set in backend/.env');
      }
      if (!process.env.PRIVATE_KEY) {
        throw new Error('PRIVATE_KEY is not set in backend/.env for signed blockchain operations');
      }
      const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
      _contract = new ethers.Contract(currentContractAddress, abi, wallet);
      _lastKnownContractAddress = currentContractAddress;
      const genesisBlock = await provider.getBlock(0);
      if (genesisBlock) _lastKnownBlockHash = genesisBlock.hash;
    }

    return _contract;
  } catch (error) {
    _contract = null;
    _provider = null;
    throw new Error(
      `Blockchain service unavailable. Ensure the Hardhat node is running and CONTRACT_ADDRESS / PRIVATE_KEY are set. (${error.message})`
    );
  }
};

const getReadOnlyContract = async () => {
  try {
    const currentContractAddress = getContractAddress();
    if (!currentContractAddress) {
      throw new Error('CONTRACT_ADDRESS is not set in backend/.env');
    }

    const provider = getProvider();
    const nodeRestarted = _lastKnownContractAddress && await hasNodeRestarted(provider);
    const addressChanged = _lastKnownContractAddress && _lastKnownContractAddress !== currentContractAddress;

    if (nodeRestarted || addressChanged) {
      _contract = null;
    }

    _lastKnownContractAddress = currentContractAddress;
    const genesisBlock = await provider.getBlock(0);
    if (genesisBlock) _lastKnownBlockHash = genesisBlock.hash;

    return new ethers.Contract(currentContractAddress, getContractAbi(), provider);
  } catch (error) {
    _provider = null;
    throw new Error(
      `Blockchain service unavailable. Ensure the Hardhat node is running and CONTRACT_ADDRESS is set. (${error.message})`
    );
  }
};

let _txQueue = Promise.resolve();

/**
 * Send a contract transaction from the server wallet, one at a time.
 * All server transactions share one account, so parallel sends would reuse a nonce.
 */
const sendTransaction = (method, ...args) => {
  const result = _txQueue.then(async () => {
    const contract = await getContract();
    const tx = await contract[method](...args);
    await tx.wait();
    return tx;
  });
  _txQueue = result.catch(() => {}); // one failure must not block the next transaction
  return result;
};

// Service Functions (Multi-Election Aware)

const registerVoterOnChain = async (electionId, walletAddress) => {
  try {
    const tx = await sendTransaction('authorizeVoter', Number(electionId), walletAddress);
    const receipt = await tx.wait();

    return {
      success: true,
      txHash: receipt.hash,
    };
  } catch (error) {
    console.error('[BlockchainService] registerVoterOnChain error:', error.message);
    throw new Error('Blockchain registration failed: ' + error.message);
  }
};

const revokeVoterOnChain = async (electionId, walletAddress) => {
  try {
    const tx = await sendTransaction('revokeVoter', Number(electionId), walletAddress);
    const receipt = await tx.wait();
    return { success: true, txHash: receipt.hash };
  } catch (error) {
    console.error('[BlockchainService] revokeVoterOnChain error:', error.message);
    throw new Error('Blockchain voter revocation failed: ' + error.message);
  }
};

const VOTE_PERMIT_SECONDS = 10 * 60;

/**
 * Sign the permit that Voting.sol requires in vote().
 * Only call this after the voter has passed the voting OTP.
 */
const signVotePermit = async (electionId, walletAddress) => {
  const contract = await getContract();
  const signer = contract.runner;

  const contractAdmin = await contract.admin();
  if (contractAdmin.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error('PRIVATE_KEY in backend/.env is not the account that deployed the Voting contract.');
  }

  const { chainId } = await signer.provider.getNetwork();
  const deadline = Math.floor(Date.now() / 1000) + VOTE_PERMIT_SECONDS;
  const digest = ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ['uint256', 'address', 'uint256', 'address', 'uint256'],
      [chainId, await contract.getAddress(), Number(electionId), walletAddress, deadline]
    )
  );
  return { deadline, signature: await signer.signMessage(ethers.getBytes(digest)) };
};

const addCandidateOnChain = async (electionId, name) => {
  try {
    const tx = await sendTransaction('addCandidate', Number(electionId), name);
    return await tx.wait();
  } catch (error) {
    console.error('[BlockchainService] addCandidateOnChain error:', error.message);
    throw new Error('Blockchain addCandidate failed: ' + error.message);
  }
};

/** @param voteKey { x, y } public half of the verifier's vote key */
const assignRegistrationVerifierOnChain = async (electionId, verifierAddress, voteKey) => {
  try {
    const tx = await sendTransaction('assignRegistrationVerifier', Number(electionId), verifierAddress, voteKey);
    return await tx.wait();
  } catch (error) {
    console.error('[BlockchainService] assignRegistrationVerifierOnChain error:', error.message);
    throw new Error('Blockchain assignRegistrationVerifier failed: ' + error.message);
  }
};

const removeRegistrationVerifierOnChain = async (electionId, verifierAddress) => {
  try {
    const tx = await sendTransaction('removeRegistrationVerifier', Number(electionId), verifierAddress);
    return await tx.wait();
  } catch (error) {
    console.error('[BlockchainService] removeRegistrationVerifierOnChain error:', error.message);
    throw new Error('Blockchain removeRegistrationVerifier failed: ' + error.message);
  }
};

const startElectionOnChain = async (electionId) => {
  try {
    const tx = await sendTransaction('startElection', Number(electionId));
    return await tx.wait();
  } catch (error) {
    console.error('[BlockchainService] startElectionOnChain error:', error.message);
    throw new Error('Blockchain startElection failed: ' + error.message);
  }
};

const endElectionOnChain = async (electionId) => {
  try {
    const tx = await sendTransaction('endElection', Number(electionId));
    return await tx.wait();
  } catch (error) {
    console.error('[BlockchainService] endElectionOnChain error:', error.message);
    throw new Error('Blockchain endElection failed: ' + error.message);
  }
};

/** Public keys and code needed to create a vote key or to encrypt a vote. */
const getVoteKeysOnChain = async (electionId) => {
  try {
    const contract = await getReadOnlyContract();
    const { electionCode, keyHolder } = await contract.getVoteKeys(Number(electionId));
    return { electionCode, keyHolder: keyHolder.toLowerCase() };
  } catch (error) {
    console.error('[BlockchainService] getVoteKeysOnChain error:', error.message);
    throw new Error('Blockchain vote key retrieval failed: ' + error.message);
  }
};

const getOpeningStatusOnChain = async (electionId) => {
  try {
    const contract = await getReadOnlyContract();
    const status = await contract.getOpeningStatus(Number(electionId));
    return {
      adminReleased: status.adminReleased,
      verifierReleased: status.verifierReleased,
      totalVotes: Number(status.totalVotes),
      invalidVotes: Number(status.invalidVotes),
      resultsOpen: status.resultsOpen,
    };
  } catch (error) {
    console.error('[BlockchainService] getOpeningStatusOnChain error:', error.message);
    throw new Error('Blockchain opening status retrieval failed: ' + error.message);
  }
};

/**
 * Publish a secret vote key. The contract accepts only the right key, and only after the end.
 * Only the reason of a failure is passed on: the full error text would contain the key.
 */
const releaseVoteKeyOnChain = async (electionId, secret) => {
  try {
    const tx = await sendTransaction('releaseKey', Number(electionId), secret);
    return tx.hash;
  } catch (error) {
    throw new Error(error.reason || 'The key could not be released on the blockchain. Please try again.');
  }
};

const VOTES_PER_TRANSACTION = 100;

/** Let the contract decrypt and count all votes, in steps that fit into a block. */
const openVotesOnChain = async (electionId) => {
  for (;;) {
    if ((await getOpeningStatusOnChain(electionId)).resultsOpen) return;
    try {
      await sendTransaction('openVotes', Number(electionId), VOTES_PER_TRANSACTION);
    } catch (error) {
      // Another request may have finished the count in the meantime
      if ((await getOpeningStatusOnChain(electionId)).resultsOpen) return;
      throw new Error('Counting the votes failed: ' + (error.reason || error.message));
    }
  }
};

const getElectionStatusOnChain = async (electionId) => {
  try {
    const contract = await getReadOnlyContract();
    const [active, started] = await contract.getElectionStatus(Number(electionId));
    return { active, started };
  } catch (error) {
    console.error('[BlockchainService] getElectionStatusOnChain error:', error.message);
    throw new Error('Blockchain status retrieval failed: ' + error.message);
  }
};

const getCandidatesFromChain = async (electionId) => {
  try {
    const contract = await getReadOnlyContract();
    const data = await contract.getCandidates(Number(electionId));
    return data.map((c) => ({
      id: Number(c.id),
      name: c.name,
      voteCount: Number(c.voteCount),
    }));
  } catch (error) {
    console.error('[BlockchainService] getCandidatesFromChain error:', error.message);
    throw new Error('Failed to read candidates from blockchain: ' + error.message);
  }
};

const getWinnerFromChain = async (electionId) => {
  try {
    const contract = await getReadOnlyContract();
    const winnerName = await contract.getWinner(Number(electionId));
    return winnerName;
  } catch (error) {
    console.error('[BlockchainService] getWinnerFromChain error:', error.message);
    throw new Error('Blockchain getWinner failed: ' + error.message);
  }
};

/** Voting window stored in the contract. The contract is the source of truth for these dates. */
const getVotingPeriodOnChain = async (electionId) => {
  try {
    const contract = await getReadOnlyContract();
    const election = await contract.elections(Number(electionId));
    return {
      startDate: new Date(Number(election.votingStart) * 1000),
      endDate: new Date(Number(election.votingEnd) * 1000),
    };
  } catch (error) {
    console.error('[BlockchainService] getVotingPeriodOnChain error:', error.message);
    throw new Error('Blockchain voting period retrieval failed: ' + error.message);
  }
};

/**
 * Transaction hash of the latest 'ElectionStarted', 'ElectionEnded' or 'ResultsOpened' event.
 * Used only for logging, so a failure returns null.
 */
const getElectionEventTxHash = async (eventName, electionId) => {
  try {
    const contract = await getReadOnlyContract();
    const events = await contract.queryFilter(contract.filters[eventName](Number(electionId)));
    return events.at(-1)?.transactionHash || null;
  } catch {
    return null;
  }
};

const getElectionSuperAdminOnChain = async (electionId) => {
  try {
    const contract = await getReadOnlyContract();
    const election = await contract.elections(Number(electionId));
    const superAdmin = String(election.superAdmin || '').toLowerCase();

    if (!superAdmin || superAdmin === ethers.ZeroAddress.toLowerCase()) {
      throw new Error(`Election ${electionId} does not exist on-chain`);
    }

    return superAdmin;
  } catch (error) {
    console.error('[BlockchainService] getElectionSuperAdminOnChain error:', error.message);
    throw new Error('Blockchain superAdmin retrieval failed: ' + error.message);
  }
};

module.exports = {
  registerVoterOnChain,
  revokeVoterOnChain,
  signVotePermit,
  addCandidateOnChain,
  assignRegistrationVerifierOnChain,
  removeRegistrationVerifierOnChain,
  startElectionOnChain,
  endElectionOnChain,
  getElectionStatusOnChain,
  getVoteKeysOnChain,
  getOpeningStatusOnChain,
  releaseVoteKeyOnChain,
  openVotesOnChain,
  getCandidatesFromChain,
  getWinnerFromChain,
  getElectionSuperAdminOnChain,
  getVotingPeriodOnChain,
  getElectionEventTxHash,
};
