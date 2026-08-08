const crypto = require('crypto');
const VoterRoster = require('../models/VoterRoster');
const Election = require('../models/Election');

/**
 * Generate a cryptographically secure 32-byte (64 hex char) invitation token.
 * Unique per individual voter invitation.
 * @returns {string}
 */
const generateInvitationToken = () => {
  return crypto.randomBytes(32).toString('hex');
};

/**
 * Issue invitation tokens for all eligible voters in a given election roster.
 * 
 * @param {number} electionId - Target election ID
 * @param {Object} [options]
 * @param {boolean} [options.regenerate=false] - If true, re-generates tokens even if already present
 * @returns {Promise<{ total: number, issued: number, skipped: number, failed: Array<{ voterId: string, email: string, error: string }> }>}
 */
const issueTokensForElection = async (electionId, { regenerate = false } = {}) => {
  const election = await Election.findOne({ electionId });
  if (!election) {
    throw new Error(`Election with ID ${electionId} not found`);
  }

  // Determine token expiry: registration endDate if set, otherwise default to 14 days from now
  let expiresAt;
  if (election.registrationPeriod && election.registrationPeriod.endDate) {
    expiresAt = new Date(election.registrationPeriod.endDate);
  } else {
    expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  }

  const voters = await VoterRoster.find({ electionId });

  const summary = {
    total: voters.length,
    issued: 0,
    skipped: 0,
    failed: [],
  };

  for (const voter of voters) {
    if (voter.invitationToken && !regenerate) {
      summary.skipped += 1;
      continue;
    }

    let saved = false;
    let attempts = 0;
    const maxAttempts = 3;

    while (!saved && attempts < maxAttempts) {
      attempts += 1;
      const newToken = generateInvitationToken();

      voter.invitationToken = newToken;
      voter.tokenExpiresAt = expiresAt;

      try {
        await voter.save();
        saved = true;
        summary.issued += 1;
      } catch (err) {
        // E11000 is MongoDB duplicate key error code
        const isDuplicateKey = err.code === 11000 || (err.message && err.message.includes('E11000'));
        if (isDuplicateKey && attempts < maxAttempts) {
          console.warn(`[invitationTokenService] Collision on token attempt ${attempts} for voter ${voter._id}, retrying...`);
          continue;
        }

        summary.failed.push({
          voterId: voter._id ? voter._id.toString() : null,
          email: voter.email,
          error: err.message,
        });
        break;
      }
    }
  }

  return summary;
};

/**
 * Find a VoterRoster record by its unique invitationToken.
 * 
 * @param {string} token
 * @returns {Promise<Object|null>}
 */
const getVoterByToken = async (token) => {
  if (!token || typeof token !== 'string') {
    return null;
  }
  return VoterRoster.findOne({ invitationToken: token.trim() });
};

module.exports = {
  generateInvitationToken,
  issueTokensForElection,
  getVoterByToken,
};
