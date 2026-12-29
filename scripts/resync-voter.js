/**
 * Emergency script: Re-register a voter directly on the current Hardhat node.
 * Run this after a Hardhat node restart wipes blockchain state.
 * The election must exist on the current contract (a node restart wipes elections too).
 * Usage: node scripts/resync-voter.js <electionId> <walletAddress>
 */
const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');

// Manually parse backend/.env without dotenv dependency
function loadEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}
loadEnv(path.join(__dirname, '../backend/.env'));

async function main() {
  const electionId = Number(process.argv[2]);
  const walletAddress = process.argv[3];
  if (!Number.isInteger(electionId) || electionId < 1 || !walletAddress) {
    console.error('Usage: node scripts/resync-voter.js <electionId> <walletAddress>');
    process.exit(1);
  }

  const RPC_URL = 'http://127.0.0.1:8545';
  const contractAddress = process.env.CONTRACT_ADDRESS;
  const privateKey = process.env.PRIVATE_KEY;

  if (!contractAddress || !privateKey) {
    console.error('CONTRACT_ADDRESS and PRIVATE_KEY must be set in backend/.env');
    process.exit(1);
  }

  console.log('Connecting to Hardhat node at', RPC_URL);
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const wallet = new ethers.Wallet(privateKey, provider);

  const artifactPath = path.join(__dirname, '../artifacts/contracts/artifacts/Voting.sol/Voting.json');
  const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
  const contract = new ethers.Contract(contractAddress, artifact.abi, wallet);

  console.log(`Contract address : ${contractAddress}`);
  console.log(`Admin (deployer) : ${wallet.address}`);
  console.log(`Voter to sync    : ${walletAddress}`);

  const electionCount = Number(await contract.getElectionCount());
  if (electionId > electionCount) {
    throw new Error(`Election ${electionId} does not exist on this contract (elections found: ${electionCount}).`);
  }

  // Check current status
  const isAlreadyRegistered = await contract.registeredVoters(electionId, walletAddress);
  if (isAlreadyRegistered) {
    console.log('\n✅ Voter is already registered on-chain. No action needed.');
    return;
  }

  console.log('\n⏳ Registering voter on-chain...');
  const tx = await contract.authorizeVoter(electionId, walletAddress);
  const receipt = await tx.wait();
  console.log(`✅ Voter registered! TxHash: ${receipt.hash}`);

  // Verify
  const confirmed = await contract.registeredVoters(electionId, walletAddress);
  console.log(`\nVerification - isVoterAuthorized: ${confirmed}`);
  console.log('\nThe voter can now log in.');
}

main().catch((err) => {
  console.error('\n❌ Error:', err.message);
  process.exit(1);
});
