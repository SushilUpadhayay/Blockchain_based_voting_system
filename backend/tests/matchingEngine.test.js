const assert = require('assert');
const {
  normalizeField,
  validateEmployeeIdFormat,
  compareFields,
  classifyMatch,
} = require('../src/services/matchingEngine');

function runMatchingEngineTests() {
  console.log('--- Running Matching Engine Unit Tests ---');

  // 1. normalizeField tests
  console.log('Testing normalizeField...');
  assert.strictEqual(normalizeField('  John   DOE  '), 'john doe');
  assert.strictEqual(normalizeField('KATHMANDU\tNEPAL'), 'kathmandu nepal');
  assert.strictEqual(normalizeField(null), '');
  assert.strictEqual(normalizeField(12345), '12345');

  // 2. validateEmployeeIdFormat tests
  console.log('Testing validateEmployeeIdFormat...');
  assert.strictEqual(validateEmployeeIdFormat('EMP001'), true);
  assert.strictEqual(validateEmployeeIdFormat('EMP-12345'), true);
  assert.strictEqual(validateEmployeeIdFormat('EMP_999'), true);
  assert.strictEqual(validateEmployeeIdFormat(''), false);
  assert.strictEqual(validateEmployeeIdFormat(null), false);

  // Table-driven test cases for compareFields & classifyMatch
  const rosterBaseline = {
    fullName: 'Aakash Sharma',
    employeeId: 'EMP-1001',
    citizenshipNumber: 'CIT-98765',
    dateOfBirth: '1995-08-08',
    address: 'Kathmandu, Nepal',
  };

  const testCases = [
    {
      name: 'Case 1: All fields match exactly -> full_match',
      roster: rosterBaseline,
      submitted: {
        fullName: 'Aakash Sharma',
        employeeId: 'EMP-1001',
        citizenshipNumber: 'CIT-98765',
        dateOfBirth: '1995-08-08',
        address: 'Kathmandu, Nepal',
      },
      expectedResult: 'full_match',
      expectedMismatchedFields: [],
    },
    {
      name: 'Case 2: Case & extra whitespace differences -> full_match',
      roster: rosterBaseline,
      submitted: {
        fullName: '  aakash   SHARMA ',
        employeeId: 'emp-1001',
        citizenshipNumber: '  cit-98765  ',
        dateOfBirth: '1995-08-08',
        address: 'kathmandu,   NEPAL',
      },
      expectedResult: 'full_match',
      expectedMismatchedFields: [],
    },
    {
      name: 'Case 3: 1 supporting field mismatch (address) -> partial_match',
      roster: rosterBaseline,
      submitted: {
        fullName: 'Aakash Sharma',
        employeeId: 'EMP-1001',
        citizenshipNumber: 'CIT-98765',
        dateOfBirth: '1995-08-08',
        address: 'Pokhara, Nepal', // mismatched
      },
      expectedResult: 'partial_match',
      expectedMismatchedFields: ['address'],
    },
    {
      name: 'Case 4: 2 supporting field mismatches (address & dob) -> manual_review',
      roster: rosterBaseline,
      submitted: {
        fullName: 'Aakash Sharma',
        employeeId: 'EMP-1001',
        citizenshipNumber: 'CIT-98765',
        dateOfBirth: '1999-01-01', // mismatched
        address: 'Pokhara, Nepal', // mismatched
      },
      expectedResult: 'manual_review',
      expectedMismatchedFields: ['dateOfBirth', 'address'],
    },
    {
      name: 'Case 5: Strong field mismatch (citizenshipNumber) with all supporting matching -> manual_review',
      roster: rosterBaseline,
      submitted: {
        fullName: 'Aakash Sharma',
        employeeId: 'EMP-1001',
        citizenshipNumber: 'CIT-WRONG-111', // strong mismatch
        dateOfBirth: '1995-08-08',
        address: 'Kathmandu, Nepal',
      },
      expectedResult: 'manual_review',
      expectedMismatchedFields: ['citizenshipNumber'],
    },
    {
      name: 'Case 6: Strong field mismatch + all supporting mismatching -> manual_review',
      roster: rosterBaseline,
      submitted: {
        fullName: 'John Doe',
        employeeId: 'EMP-9999',
        citizenshipNumber: 'CIT-00000',
        dateOfBirth: '2000-12-31',
        address: 'Lalitpur',
      },
      expectedResult: 'manual_review',
      expectedMismatchedFields: ['citizenshipNumber', 'fullName', 'employeeId', 'dateOfBirth', 'address'],
    },
  ];

  testCases.forEach((tc) => {
    console.log(`Running: ${tc.name}`);
    const details = compareFields(tc.roster, tc.submitted);
    const result = classifyMatch(details);

    assert.strictEqual(result, tc.expectedResult, `Failed result expectation for ${tc.name}`);

    // Verify matchDetails breakdown per field
    Object.keys(details).forEach((field) => {
      const isMismatchedExpected = tc.expectedMismatchedFields.includes(field);
      assert.strictEqual(
        details[field].matched,
        !isMismatchedExpected,
        `Field '${field}' match status mismatch in ${tc.name}`
      );
    });
  });

  console.log('✅ ALL MATCHING ENGINE UNIT TESTS PASSED SUCCESSFULLY!');
}

try {
  runMatchingEngineTests();
} catch (err) {
  console.error('❌ Matching Engine Unit Test Failed:', err);
  process.exit(1);
}
