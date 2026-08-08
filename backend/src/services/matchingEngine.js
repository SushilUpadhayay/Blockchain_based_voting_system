/**
 * Rule-Based Matching Engine for Voter Roster vs Submitted Voter Registration Data.
 * Pure functions — no database side effects.
 */

const STRONG_FIELDS = ['citizenshipNumber'];
const SUPPORTING_FIELDS = ['fullName', 'employeeId', 'dateOfBirth', 'address'];

/**
 * Normalize input string: trim, collapse consecutive whitespace to a single space, lowercase.
 * No fuzzy matching or abbreviation dictionaries per specification.
 * 
 * @param {*} value 
 * @returns {string}
 */
const normalizeField = (value) => {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value)
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
};

/**
 * Validate employeeId format against canonical alphanumeric/hyphen/space pattern.
 * 
 * @param {*} value 
 * @returns {boolean}
 */
const validateEmployeeIdFormat = (value) => {
  if (value === null || value === undefined) {
    return false;
  }
  const str = String(value).trim();
  if (str.length === 0) {
    return false;
  }
  return /^[A-Za-z0-9 _-]+$/.test(str);
};

/**
 * Compare all relevant fields between roster document and submitted registration data.
 * 
 * @param {Object} rosterDoc - Plain object or Mongoose document representing roster record
 * @param {Object} submittedData - Plain object containing raw user submitted fields
 * @returns {Object} matchDetails map per field
 */
const compareFields = (rosterDoc = {}, submittedData = {}) => {
  const matchDetails = {};
  const allFields = [...STRONG_FIELDS, ...SUPPORTING_FIELDS];

  for (const field of allFields) {
    const rosterVal = rosterDoc ? rosterDoc[field] : undefined;
    const submittedVal = submittedData ? submittedData[field] : undefined;

    const normRoster = normalizeField(rosterVal);
    const normSubmitted = normalizeField(submittedVal);

    const matched = normRoster !== '' && normSubmitted !== '' && normRoster === normSubmitted;

    matchDetails[field] = {
      matched,
      roster: rosterVal !== undefined && rosterVal !== null ? rosterVal : '',
      submitted: submittedVal !== undefined && submittedVal !== null ? submittedVal : '',
    };
  }

  return matchDetails;
};

/**
 * Classify overall match result based on matchDetails:
 * - Any STRONG_FIELDS mismatch -> 'manual_review'
 * - 0 SUPPORTING_FIELDS mismatches -> 'full_match'
 * - 1 SUPPORTING_FIELDS mismatch -> 'partial_match'
 * - 2+ SUPPORTING_FIELDS mismatches -> 'manual_review'
 * 
 * @param {Object} matchDetails 
 * @returns {'full_match'|'partial_match'|'manual_review'}
 */
const classifyMatch = (matchDetails = {}) => {
  // Check strong fields first
  for (const field of STRONG_FIELDS) {
    if (!matchDetails[field] || !matchDetails[field].matched) {
      return 'manual_review';
    }
  }

  // Count supporting field mismatches
  let supportingMismatches = 0;
  for (const field of SUPPORTING_FIELDS) {
    if (!matchDetails[field] || !matchDetails[field].matched) {
      supportingMismatches += 1;
    }
  }

  if (supportingMismatches === 0) {
    return 'full_match';
  }
  if (supportingMismatches === 1) {
    return 'partial_match';
  }
  return 'manual_review';
};

module.exports = {
  normalizeField,
  validateEmployeeIdFormat,
  STRONG_FIELDS,
  SUPPORTING_FIELDS,
  compareFields,
  classifyMatch,
};
