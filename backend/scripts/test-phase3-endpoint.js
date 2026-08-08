require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const http = require('http');
const app = require('../src/app');
const Election = require('../src/models/Election');
const VoterRoster = require('../src/models/VoterRoster');
const { generateInvitationToken } = require('../src/services/invitationTokenService');

const TEST_ELECTION_ID = 888888;
const PORT = 5099;

function httpRequest(method, path, body = null, ip = '127.0.0.1') {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: PORT,
        path: path,
        method: method,
        headers: {
          'X-Forwarded-For': ip,
          ...(payload
            ? {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload),
              }
            : {}),
        },
      },
      (res) => {
        let responseData = '';
        res.on('data', (chunk) => {
          responseData += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(responseData);
            resolve({ status: res.statusCode, body: parsed });
          } catch (err) {
            resolve({ status: res.statusCode, raw: responseData });
          }
        });
      }
    );

    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runPhase3Tests() {
  const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/voting-backend';
  console.log(`Connecting to MongoDB at ${mongoUri}...`);
  await mongoose.connect(mongoUri);

  app.set('trust proxy', 1);
  const server = app.listen(PORT);
  console.log(`Test Express server listening on port ${PORT}...`);

  try {
    console.log('\n--- Setting up Test Data ---');
    await Election.deleteOne({ electionId: TEST_ELECTION_ID });
    await VoterRoster.deleteMany({ electionId: TEST_ELECTION_ID });

    // 1. Create Election with newRegistrationFlowEnabled = false initially
    const testElection = await Election.create({
      electionId: TEST_ELECTION_ID,
      title: 'Phase 3 Test Election',
      superAdmin: 'admin@phase3.com',
      newRegistrationFlowEnabled: false,
    });

    const validToken = generateInvitationToken();
    const expiredToken = generateInvitationToken();
    const consumedToken = generateInvitationToken();

    const voterValid = await VoterRoster.create({
      electionId: TEST_ELECTION_ID,
      email: 'validvoter@phase3.com',
      fullName: 'Valid Voter',
      employeeId: 'EMP_V3_1',
      citizenshipNumber: 'CIT_V3_1',
      dateOfBirth: '1995-05-05',
      address: 'Kathmandu',
      invitationToken: validToken,
      tokenExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // tomorrow
    });

    await VoterRoster.create({
      electionId: TEST_ELECTION_ID,
      email: 'expiredvoter@phase3.com',
      fullName: 'Expired Voter',
      employeeId: 'EMP_V3_2',
      citizenshipNumber: 'CIT_V3_2',
      dateOfBirth: '1995-05-05',
      address: 'Kathmandu',
      invitationToken: expiredToken,
      tokenExpiresAt: new Date(Date.now() - 60 * 1000), // expired 1 min ago
    });

    await VoterRoster.create({
      electionId: TEST_ELECTION_ID,
      email: 'consumedvoter@phase3.com',
      fullName: 'Consumed Voter',
      employeeId: 'EMP_V3_3',
      citizenshipNumber: 'CIT_V3_3',
      dateOfBirth: '1995-05-05',
      address: 'Kathmandu',
      invitationToken: consumedToken,
      tokenExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      tokenConsumedAt: new Date(),
    });

    console.log('Created test election & roster records.');

    // ----------------------------------------------------
    // Scenario 1: Nonexistent token
    // ----------------------------------------------------
    console.log('\n--- Scenario 1: Nonexistent Token ---');
    const fakeToken = generateInvitationToken();
    const res1Get = await httpRequest('GET', `/api/register-v2/${fakeToken}`);
    console.log('GET fake token res:', res1Get);
    if (res1Get.status !== 404 || res1Get.body.message !== 'invalid or expired invitation') {
      throw new Error('Scenario 1 GET failed');
    }

    const res1Post = await httpRequest('POST', `/api/register-v2/${fakeToken}`, {
      fullName: 'Fake',
      employeeId: 'EMP',
      citizenshipNumber: 'CIT',
      dateOfBirth: '1990-01-01',
      address: 'Somewhere',
    });
    console.log('POST fake token res:', res1Post);
    if (res1Post.status !== 404 || res1Post.body.message !== 'invalid or expired invitation') {
      throw new Error('Scenario 1 POST failed');
    }

    // ----------------------------------------------------
    // Scenario 2: Feature flag disabled (newRegistrationFlowEnabled: false)
    // ----------------------------------------------------
    console.log('\n--- Scenario 2: Feature Flag Disabled ---');
    const res2Get = await httpRequest('GET', `/api/register-v2/${validToken}`);
    console.log('GET valid token (flag=false) res:', res2Get);
    if (res2Get.status !== 404 || res2Get.body.message !== 'invalid or expired invitation') {
      throw new Error('Scenario 2 GET failed');
    }

    const res2Post = await httpRequest('POST', `/api/register-v2/${validToken}`, {
      fullName: 'Valid Name',
      employeeId: 'EMP_V3_1',
      citizenshipNumber: 'CIT_V3_1',
      dateOfBirth: '1995-05-05',
      address: 'Kathmandu',
    });
    console.log('POST valid token (flag=false) res:', res2Post);
    if (res2Post.status !== 404 || res2Post.body.message !== 'invalid or expired invitation') {
      throw new Error('Scenario 2 POST failed');
    }

    // ----------------------------------------------------
    // Enable feature flag on Election
    // ----------------------------------------------------
    console.log('\n--- Toggling newRegistrationFlowEnabled = true ---');
    testElection.newRegistrationFlowEnabled = true;
    await testElection.save();

    // ----------------------------------------------------
    // Scenario 3: Expired token
    // ----------------------------------------------------
    console.log('\n--- Scenario 3: Expired Token ---');
    const res3Get = await httpRequest('GET', `/api/register-v2/${expiredToken}`);
    console.log('GET expired token res:', res3Get);
    if (res3Get.status !== 404 || res3Get.body.message !== 'invalid or expired invitation') {
      throw new Error('Scenario 3 GET failed');
    }

    // ----------------------------------------------------
    // Scenario 4: Consumed token
    // ----------------------------------------------------
    console.log('\n--- Scenario 4: Consumed Token ---');
    const res4Get = await httpRequest('GET', `/api/register-v2/${consumedToken}`);
    console.log('GET consumed token res:', res4Get);
    if (res4Get.status !== 404 || res4Get.body.message !== 'invalid or expired invitation') {
      throw new Error('Scenario 4 GET failed');
    }

    // ----------------------------------------------------
    // Scenario 5: Valid token & Flag enabled (Success Path)
    // ----------------------------------------------------
    console.log('\n--- Scenario 5: Valid Token & Flag Enabled (Success Path) ---');
    const res5Get = await httpRequest('GET', `/api/register-v2/${validToken}`);
    console.log('GET valid token res:', res5Get);
    if (res5Get.status !== 200 || res5Get.body.valid !== true) {
      throw new Error('Scenario 5 GET failed');
    }

    const sampleSubmissionExact = {
      fullName: 'Valid Voter',
      employeeId: 'EMP_V3_1',
      citizenshipNumber: 'CIT_V3_1',
      dateOfBirth: '1995-05-05',
      address: 'Kathmandu',
    };
    const res5Post = await httpRequest('POST', `/api/register-v2/${validToken}`, sampleSubmissionExact);
    console.log('POST valid token res:', res5Post);
    if (res5Post.status !== 200 || res5Post.body.received !== true) {
      throw new Error('Scenario 5 POST failed');
    }

    // Database verification for full_match
    const updatedVoter1 = await VoterRoster.findById(voterValid._id);
    console.log('\nUpdated Voter Record in DB (Full Match Run):', {
      email: updatedVoter1.email,
      submittedData: updatedVoter1.submittedData,
      matchResult: updatedVoter1.matchResult,
      matchDetails: updatedVoter1.matchDetails,
      failedAttemptCount: updatedVoter1.failedAttemptCount,
    });

    if (updatedVoter1.matchResult !== 'full_match') {
      throw new Error(`DB verification failed: expected matchResult full_match, got ${updatedVoter1.matchResult}`);
    }
    if (updatedVoter1.failedAttemptCount !== 0) {
      throw new Error(`DB verification failed: failedAttemptCount should be 0, got ${updatedVoter1.failedAttemptCount}`);
    }

    // Submitting a second attempt with 2 supporting mismatches to test manual_review & failedAttemptCount increment
    console.log('\n--- Scenario 6: Resubmission Resulting in Manual Review ---');
    const sampleSubmissionMismatch = {
      fullName: 'Different Name',
      employeeId: 'EMP_V3_1',
      citizenshipNumber: 'CIT_V3_1',
      dateOfBirth: '1995-05-05',
      address: 'Pokhara',
    };
    const res6Post = await httpRequest('POST', `/api/register-v2/${validToken}`, sampleSubmissionMismatch);
    console.log('POST resubmission res:', res6Post);

    const updatedVoter2 = await VoterRoster.findById(voterValid._id);
    console.log('\nUpdated Voter Record in DB (Manual Review Run):', {
      email: updatedVoter2.email,
      matchResult: updatedVoter2.matchResult,
      matchDetails: updatedVoter2.matchDetails,
      failedAttemptCount: updatedVoter2.failedAttemptCount,
    });

    if (updatedVoter2.matchResult !== 'manual_review') {
      throw new Error(`DB verification failed: expected matchResult manual_review, got ${updatedVoter2.matchResult}`);
    }
    if (updatedVoter2.failedAttemptCount !== 1) {
      throw new Error(`DB verification failed: failedAttemptCount should be 1, got ${updatedVoter2.failedAttemptCount}`);
    }

    console.log('\n✅ ALL PHASE 3 & PHASE 4 ENDPOINT VERIFICATIONS PASSED SUCCESSFULLY!');
  } finally {
    await Election.deleteOne({ electionId: TEST_ELECTION_ID });
    await VoterRoster.deleteMany({ electionId: TEST_ELECTION_ID });
    server.close();
    await mongoose.disconnect();
    console.log('Disconnected server and MongoDB.');
  }
}

runPhase3Tests().catch((err) => {
  console.error('\n❌ Test Execution Failed:', err);
  mongoose.disconnect();
  process.exit(1);
});
