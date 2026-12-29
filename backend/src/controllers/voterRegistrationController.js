const Election = require('../models/Election');
const { formatNepaliTime } = require('../utils/nepaliTime');
const { getVoterByToken } = require('../services/invitationTokenService');
const { compareFields, classifyMatch } = require('../services/matchingEngine');
const { logEvent } = require('../utils/logger');
const { verifySignature } = require('../services/walletService');

const normalizeWallet = (addr) => (addr ? addr.toLowerCase().trim() : null);

/**
 * Common token validation helper.
 * Enforces generic rejection (no detailed information leakage).
 */
const validateToken = async (token) => {
  if (!token || typeof token !== 'string') {
    return { valid: false };
  }

  const voter = await getVoterByToken(token);
  if (!voter) {
    return { valid: false };
  }

  // Check if token expired
  if (voter.tokenExpiresAt && new Date(voter.tokenExpiresAt) < new Date()) {
    return { valid: false };
  }

  // Check if token already consumed
  if (voter.tokenConsumedAt !== null && voter.tokenConsumedAt !== undefined) {
    return { valid: false };
  }

  if (voter.status === 'blocked') {
    return { valid: false };
  }

  // Registration must have begun
  const election = await Election.findOne({ electionId: voter.electionId });
  const startDate = election?.registrationPeriod?.startDate;
  if (startDate && new Date() < startDate) {
    return { valid: false, notOpenMessage: `Registration opens on ${formatNepaliTime(startDate)}. Please use this link again after that time.` };
  }

  return { valid: true, voter, election };
};

// 400, not 403: the frontend treats 403 as a lost session and leaves the page
const sendInvalidToken = (res, result) =>
  result.notOpenMessage
    ? res.status(400).json({ message: result.notOpenMessage, notOpenYet: true })
    : res.status(404).json({ message: 'Invalid or expired invitation link.' });

/**
 * @desc    Validate per-voter invitation token and return basic election info
 * @route   GET /api/register/:token
 * @access  Public
 */
const validateVoterToken = async (req, res, next) => {
  try {
    const { token } = req.params;
    const result = await validateToken(token);

    if (!result.valid) {
      return sendInvalidToken(res, result);
    }

    const { election } = result;

    return res.json({
      valid: true,
      electionTitle: election?.title || null,
      electionId: result.voter.electionId,
      status: election?.status || null,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Submit voter registration fields with wallet proof; run rule-based matching engine
 * @route   POST /api/register/:token
 * @access  Public
 */
const submitVoterRegistration = async (req, res, next) => {
  try {
    const { token } = req.params;
    const result = await validateToken(token);

    if (!result.valid) {
      return sendInvalidToken(res, result);
    }

    const { fullName, employeeId, citizenshipNumber, dateOfBirth, address, walletAddress, signature, message } = req.body;

    if (!fullName || !employeeId || !citizenshipNumber || !dateOfBirth || !address) {
      return res.status(400).json({
        message: 'All required fields (fullName, employeeId, citizenshipNumber, dateOfBirth, address) must be provided',
      });
    }

    if (!walletAddress || !signature || !message) {
      return res.status(400).json({
        message: 'Wallet address, cryptographic signature, and signing message are required',
      });
    }

    const cleanWallet = normalizeWallet(walletAddress);
    if (!cleanWallet) {
      return res.status(400).json({ message: 'Invalid wallet address' });
    }

    // Verify cryptographic proof of wallet ownership
    await verifySignature(cleanWallet, signature, message);

    const voter = result.voter;

    // Store wallet address directly on the roster record
    voter.walletAddress = cleanWallet;

    // Run Rule-Based Matching Engine against the submitted fields
    const submittedData = {
      fullName: String(fullName).trim(),
      employeeId: String(employeeId).trim(),
      citizenshipNumber: String(citizenshipNumber).trim(),
      dateOfBirth: String(dateOfBirth).trim(),
      address: String(address).trim(),
    };

    const matchDetails = compareFields(voter, submittedData);
    const matchResult = classifyMatch(matchDetails);

    voter.matchDetails = matchDetails;
    voter.matchResult = matchResult;

    // A rejected voter who registers again goes back into the review queue
    if (voter.status === 'rejected') {
      voter.status = 'pending';
      voter.rejectionReason = null;
    }

    // Increment failedAttemptCount if classified as manual_review
    if (matchResult === 'manual_review') {
      voter.failedAttemptCount = (voter.failedAttemptCount || 0) + 1;
    }

    await voter.save();
    logEvent('voter.registration_submitted', { electionId: voter.electionId, voterId: voter._id, matchResult });

    return res.json({ received: true, matchResult });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  validateVoterToken,
  submitVoterRegistration,
};
