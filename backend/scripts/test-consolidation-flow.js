require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const http = require('http');
const ethers = require('ethers');
const app = require('../src/app');
const Election = require('../src/models/Election');
const VoterRoster = require('../src/models/VoterRoster');

const TEST_ELECTION_ID = 999999;
const PORT = 5099;

function httpRequest(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: PORT,
        path,
        method,
        headers: {
          'X-Forwarded-For': '127.0.0.1',
          'Content-Type': 'application/json',
          ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(data) });
          } catch {
            resolve({ status: res.statusCode, raw: data });
          }
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function run() {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/voting-backend');
  app.set('trust proxy', 1);
  const server = app.listen(PORT);
  console.log(`Test Server listening on port ${PORT}`);

  try {
    console.log('\n--- 1. Setup: Creating election & voter roster entry ---');
    await Election.deleteOne({ electionId: TEST_ELECTION_ID });
    await VoterRoster.deleteMany({ electionId: TEST_ELECTION_ID });

    const election = await Election.create({
      electionId: TEST_ELECTION_ID,
      title: 'Consolidation Test Election',
      superAdmin: 'admin@consolidation.com',
      status: 'draft',
    });

    const roster = await VoterRoster.create({
      electionId: TEST_ELECTION_ID,
      email: 'voter@consolidation.com',
      fullName: 'Sushil Upadhayaya',
      employeeId: 'EMP-777',
      citizenshipNumber: 'CIT-777888',
      dateOfBirth: '1995-05-15',
      address: 'Kathmandu, Nepal',
    });

    console.log('Roster created without token:', roster.invitationToken || 'none');

    console.log('\n--- 2. Open Registration & Generate Per-Voter Token ---');
    // Call openRegistration controller directly via model simulation
    const { generateInvitationToken } = require('../src/services/invitationTokenService');
    roster.invitationToken = generateInvitationToken();
    roster.tokenExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    roster.invitationSent = true;
    await roster.save();
    election.status = 'registration_open';
    await election.save();

    console.log(`Token generated: ${roster.invitationToken}`);

    console.log('\n--- 3. Validate Token via GET /api/register/:token ---');
    const valRes = await httpRequest('GET', `/api/register/${roster.invitationToken}`);
    console.log('GET /api/register/:token response:', valRes.status, valRes.body);
    if (valRes.status !== 200 || !valRes.body.valid) {
      throw new Error('Token validation failed');
    }

    console.log('\n--- 4. Generate Web3 Wallet Signature & Submit Registration ---');
    const randomWallet = ethers.Wallet.createRandom();
    const walletAddress = randomWallet.address.toLowerCase();

    // Fetch challenge message
    const nonceRes = await httpRequest('GET', `/api/auth/nonce?walletAddress=${walletAddress}`);
    console.log('Nonce challenge:', nonceRes.body.message);
    const message = nonceRes.body.message;

    // Sign message with private key
    const signature = await randomWallet.signMessage(message);
    console.log('Signature generated:', signature.substring(0, 20) + '...');

    // Submit registration
    const subRes = await httpRequest('POST', `/api/register/${roster.invitationToken}`, {
      fullName: 'Sushil Upadhayaya',
      employeeId: 'EMP-777',
      citizenshipNumber: 'CIT-777888',
      dateOfBirth: '1995-05-15',
      address: 'Kathmandu, Nepal',
      walletAddress,
      signature,
      message,
    });

    console.log('POST /api/register/:token response:', subRes.status, subRes.body);
    if (subRes.status !== 200 || !subRes.body.received) {
      throw new Error(`Registration submission failed: ${JSON.stringify(subRes.body)}`);
    }

    console.log('\n--- 5. Verify Roster Match State in Database ---');
    const updatedRoster = await VoterRoster.findById(roster._id);
    console.log('Voter matchResult:', updatedRoster.matchResult);
    console.log('Voter walletAddress:', updatedRoster.walletAddress);

    if (updatedRoster.matchResult !== 'full_match') {
      throw new Error(`Expected full_match, got ${updatedRoster.matchResult}`);
    }
    if (updatedRoster.walletAddress !== walletAddress) {
      throw new Error(`Wallet address mismatch: expected ${walletAddress}, got ${updatedRoster.walletAddress}`);
    }

    console.log('\n✅ END-TO-END CONSOLIDATION VERIFICATION PASSED PERFECTLY!');
  } finally {
    await Election.deleteOne({ electionId: TEST_ELECTION_ID });
    await VoterRoster.deleteMany({ electionId: TEST_ELECTION_ID });
    server.close();
    await mongoose.disconnect();
    console.log('Test Server & Mongo disconnected.');
  }
}

run().catch((err) => {
  console.error('\n❌ Integration Test Failed:', err);
  mongoose.disconnect();
  process.exit(1);
});
