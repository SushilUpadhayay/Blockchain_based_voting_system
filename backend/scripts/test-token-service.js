require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const Election = require('../src/models/Election');
const VoterRoster = require('../src/models/VoterRoster');
const {
  generateInvitationToken,
  issueTokensForElection,
  getVoterByToken,
} = require('../src/services/invitationTokenService');

const TEST_ELECTION_ID = 999999;

async function runTest() {
  const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/voting-backend';
  console.log(`Connecting to MongoDB at ${mongoUri}...`);
  await mongoose.connect(mongoUri);

  try {
    console.log('--- Step 0: Test Token Generator Format ---');
    const sampleGenToken = generateInvitationToken();
    console.log(`Sample Token: ${sampleGenToken}`);
    console.log(`Token Length: ${sampleGenToken.length} hex chars (expected: 64)`);
    if (sampleGenToken.length !== 64) {
      throw new Error(`Token length mismatch: expected 64, got ${sampleGenToken.length}`);
    }

    console.log('\n--- Step 1: Setting up Test Data ---');
    // Clean up pre-existing test data if any
    await Election.deleteOne({ electionId: TEST_ELECTION_ID });
    await VoterRoster.deleteMany({ electionId: TEST_ELECTION_ID });
    try {
      await VoterRoster.syncIndexes();
    } catch (e) {
      console.log('Index sync note:', e.message);
    }

    const endDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days from now
    await Election.create({
      electionId: TEST_ELECTION_ID,
      title: 'Test Invitation Token Election',
      superAdmin: 'admin@test.com',
      registrationPeriod: {
        startDate: new Date(),
        endDate: endDate,
      },
    });

    const testVoters = [
      {
        electionId: TEST_ELECTION_ID,
        email: 'voter1@test.com',
        fullName: 'Voter One',
        employeeId: 'EMP001',
        citizenshipNumber: 'CIT001',
        dateOfBirth: '1990-01-01',
        address: 'Kathmandu',
      },
      {
        electionId: TEST_ELECTION_ID,
        email: 'voter2@test.com',
        fullName: 'Voter Two',
        employeeId: 'EMP002',
        citizenshipNumber: 'CIT002',
        dateOfBirth: '1992-02-02',
        address: 'Pokhara',
      },
      {
        electionId: TEST_ELECTION_ID,
        email: 'voter3@test.com',
        fullName: 'Voter Three',
        employeeId: 'EMP003',
        citizenshipNumber: 'CIT003',
        dateOfBirth: '1994-03-03',
        address: 'Lalitpur',
      },
    ];

    await VoterRoster.insertMany(testVoters);
    console.log(`Created test election #${TEST_ELECTION_ID} and 3 test voter roster records.`);

    console.log('\n--- Step 2: First Token Issuance Run (regenerate: false) ---');
    const run1Summary = await issueTokensForElection(TEST_ELECTION_ID, { regenerate: false });
    console.log('Run 1 Summary:', JSON.stringify(run1Summary, null, 2));

    if (run1Summary.total !== 3 || run1Summary.issued !== 3 || run1Summary.skipped !== 0) {
      throw new Error(`Run 1 assertion failed: expected total=3, issued=3, skipped=0`);
    }

    // Inspect generated voter records
    const updatedVoters = await VoterRoster.find({ electionId: TEST_ELECTION_ID });
    console.log('\nSample Generated Voter Records:');
    updatedVoters.forEach((v) => {
      console.log(`- ${v.email}: token=${v.invitationToken} (len=${v.invitationToken ? v.invitationToken.length : 0}), expiresAt=${v.tokenExpiresAt ? v.tokenExpiresAt.toISOString() : null}, consumedAt=${v.tokenConsumedAt}, failedAttempts=${v.failedAttemptCount}`);
    });

    console.log('\n--- Step 3: Verify getVoterByToken Helper ---');
    const sampleVoter = updatedVoters[0];
    const fetchedVoter = await getVoterByToken(sampleVoter.invitationToken);
    console.log(`Fetched voter by token '${sampleVoter.invitationToken.substring(0, 16)}...':`, fetchedVoter ? fetchedVoter.email : null);
    if (!fetchedVoter || fetchedVoter.email !== sampleVoter.email) {
      throw new Error('getVoterByToken lookup failed to return matching voter');
    }

    console.log('\n--- Step 4: Second Token Issuance Run (Idempotency Check, regenerate: false) ---');
    const run2Summary = await issueTokensForElection(TEST_ELECTION_ID, { regenerate: false });
    console.log('Run 2 Summary:', JSON.stringify(run2Summary, null, 2));

    if (run2Summary.issued !== 0 || run2Summary.skipped !== 3) {
      throw new Error(`Run 2 assertion failed: expected issued=0, skipped=3, got issued=${run2Summary.issued}, skipped=${run2Summary.skipped}`);
    }

    console.log('\n--- Step 5: Third Token Issuance Run (Regeneration Check, regenerate: true) ---');
    const run3Summary = await issueTokensForElection(TEST_ELECTION_ID, { regenerate: true });
    console.log('Run 3 Summary:', JSON.stringify(run3Summary, null, 2));

    if (run3Summary.issued !== 3 || run3Summary.skipped !== 0) {
      throw new Error(`Run 3 assertion failed: expected issued=3, skipped=0, got issued=${run3Summary.issued}, skipped=${run3Summary.skipped}`);
    }

    console.log('\n✅ ALL PHASE 2 VERIFICATIONS PASSED SUCCESSFULLY!');
  } finally {
    // Cleanup test data
    await Election.deleteOne({ electionId: TEST_ELECTION_ID });
    await VoterRoster.deleteMany({ electionId: TEST_ELECTION_ID });
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
  }
}

runTest().catch((err) => {
  console.error('\n❌ Test Execution Failed:', err);
  mongoose.disconnect();
  process.exit(1);
});
