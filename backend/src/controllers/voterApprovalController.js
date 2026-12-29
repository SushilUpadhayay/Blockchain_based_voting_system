const VoterRoster = require('../models/VoterRoster');
const User = require('../models/User');
const Election = require('../models/Election');
const { registerVoterOnChain, revokeVoterOnChain } = require('../services/blockchainService');
const { logEvent } = require('../utils/logger');
const { sendStatusNotificationEmail } = require('../services/otpService');

/**
 * Helper to ensure the election has not started.
 */
const checkElectionStarted = async (electionId, res) => {
  const election = await Election.findOne({ electionId });
  if (!election) {
    res.status(404);
    throw new Error('Election not found');
  }
  if (election.status === 'voting_active') {
    res.status(400);
    throw new Error('Cannot modify user status after the election has started.');
  }
};

/**
 * Helper function to approve a single VoterRoster record:
 * 1. Authorizes voter on-chain FIRST via registerVoterOnChain
 * 2. Updates VoterRoster state in MongoDB
 * 3. Links or creates User record with status='registered'
 */
const processApproval = async (voter, electionId, walletAddress, approverWallet, approverId) => {
  if (!walletAddress) {
    throw new Error(`Wallet address is required to approve voter ${voter.email}`);
  }

  const cleanWallet = walletAddress.toLowerCase().trim();

  // 1. Authorize on-chain FIRST before any DB mutations.
  //    If the chain already has this voter registered (idempotent re-approval or
  //    partial failure on a previous attempt), treat it as success and continue.
  let txHash = null;
  try {
    const chainResult = await registerVoterOnChain(electionId, cleanWallet);
    txHash = chainResult ? chainResult.txHash : null;
  } catch (chainErr) {
    const msg = (chainErr.message || '').toLowerCase();
    const isAlreadyRegistered =
      msg.includes('already registered') ||
      (chainErr.reason && chainErr.reason.toLowerCase().includes('already registered'));

    if (isAlreadyRegistered) {
      console.warn(
        `[voterApprovalController] Voter ${voter._id} is already registered on-chain for election ${electionId}. Treating as idempotent approval.`
      );
      // txHash remains null — we did not submit a new transaction
    } else {
      // Genuine blockchain error — re-throw to caller
      throw chainErr;
    }
  }

  // 2. Update VoterRoster doc
  voter.status = 'approved';
  voter.tokenConsumedAt = new Date();
  voter.walletAddress = cleanWallet;

  // 3. Link or create User account
  let user = await User.findOne({ email: voter.email.toLowerCase() });
  if (user) {
    user.setElectionRegistration(electionId, {
      status: 'registered',
      approvedBy: approverWallet,
      approvedAt: new Date(),
      txHash,
    });
    if (!user.walletAddress) {
      user.walletAddress = cleanWallet;
    }
    await user.save();
  } else {
    user = await User.create({
      name: voter.fullName,
      email: voter.email.toLowerCase(),
      walletAddress: cleanWallet,
      isVerified: true,
      // Populate known identity fields from the roster record
      citizenshipNumber: voter.citizenshipNumber || undefined,
      employeeId: voter.employeeId || undefined,
      dob: voter.dateOfBirth || undefined,
      address: voter.address || undefined,
      elections: [
        {
          electionId,
          status: 'registered',
          approvedBy: approverWallet,
          approvedAt: new Date(),
          txHash,
        },
      ],
    });
  }

  voter.registeredUserId = user._id;
  await voter.save();
  logEvent('voter.approved', { electionId, voterId: voter._id, by: approverId, txHash });

  // Send status email asynchronously
  sendStatusNotificationEmail(user, 'registered').catch((err) => {
    console.error('[voterApprovalController] Status email error:', err.message);
  });

  return { txHash, userId: user._id };
};

/**
 * @desc    Get all voter registrations for a specific election, optionally filtered by tier
 * @route   GET /api/admin/elections/:electionId/registrations
 * @access  Private/RegistrationVerifier/Election Administrator
 */
const getRegistrations = async (req, res, next) => {
  try {
    const electionId = Number(req.params.electionId);
    const { tier } = req.query;

    const query = { electionId };

    if (tier === 'unsubmitted') {
      query.matchResult = null;
    } else if (tier && ['full_match', 'partial_match', 'manual_review'].includes(tier)) {
      query.matchResult = tier;
    } else {
      // Default / 'all': returns all submitted registrations
      query.matchResult = { $ne: null };
    }

    const registrations = await VoterRoster.find(query).sort({ updatedAt: -1 });

    const fullMatchCount    = await VoterRoster.countDocuments({ electionId, matchResult: 'full_match' });
    const partialMatchCount = await VoterRoster.countDocuments({ electionId, matchResult: 'partial_match' });
    const manualReviewCount = await VoterRoster.countDocuments({ electionId, matchResult: 'manual_review' });
    const unsubmittedCount  = await VoterRoster.countDocuments({ electionId, matchResult: null });
    const approvedCount     = await VoterRoster.countDocuments({ electionId, status: 'approved' });
    const rejectedCount     = await VoterRoster.countDocuments({ electionId, status: 'rejected' });
    const blockedCount      = await VoterRoster.countDocuments({ electionId, status: 'blocked' });
    const totalRosterCount  = await VoterRoster.countDocuments({ electionId });

    const totalSubmittedCount = fullMatchCount + partialMatchCount + manualReviewCount;

    res.json({
      registrations,
      counts: {
        all: totalSubmittedCount,
        full_match: fullMatchCount,
        partial_match: partialMatchCount,
        manual_review: manualReviewCount,
        unsubmitted: unsubmittedCount,
        // Roster-level stats
        totalRoster: totalRosterCount,
        submitted: totalSubmittedCount,
        notSubmitted: unsubmittedCount,
        approved: approvedCount,
        rejected: rejectedCount,
        blocked: blockedCount,
      },
    });
  } catch (error) {
    next(error);
  }
};


/**
 * @desc    Approve a single voter registration (on-chain authorization first)
 * @route   POST /api/admin/elections/:electionId/registrations/:voterId/approve
 * @access  Private/RegistrationVerifier/Election Administrator
 */
const approveRegistration = async (req, res, next) => {
  try {
    const electionId = Number(req.params.electionId);
    await checkElectionStarted(electionId, res);

    const voter = await VoterRoster.findOne({ _id: req.params.voterId, electionId });
    if (!voter) {
      res.status(404);
      throw new Error('Voter roster record not found');
    }

    if (voter.status === 'approved') {
      res.status(400);
      throw new Error('This voter registration is already approved.');
    }

    if (voter.status === 'blocked') {
      res.status(400);
      throw new Error('This voter is permanently blocked and cannot be approved.');
    }

    // Only the wallet the voter proved they own (by signature, at registration) is accepted
    const walletAddress = voter.walletAddress;
    if (!walletAddress) {
      res.status(400);
      throw new Error('This voter has not registered a wallet yet. They must submit the registration form first.');
    }

    const approverWallet = req.user?.walletAddress || 'registration_verifier';
    const result = await processApproval(voter, electionId, walletAddress, approverWallet, req.user?._id);

    res.json({
      message: 'Voter approval confirmed on-chain and saved to database',
      status: 'approved',
      txHash: result.txHash,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Bulk approve voter registrations (restricted ONLY to full_match tier)
 * @route   POST /api/admin/elections/:electionId/registrations/bulk-approve
 * @access  Private/RegistrationVerifier/Election Administrator
 */
const bulkApproveRegistrations = async (req, res, next) => {
  try {
    const electionId = Number(req.params.electionId);
    await checkElectionStarted(electionId, res);

    const { tier } = req.body || {};
    if (tier !== 'full_match') {
      res.status(400);
      throw new Error('Bulk approval is strictly restricted to the full_match tier.');
    }

    const voters = await VoterRoster.find({
      electionId,
      matchResult: 'full_match',
      // Only undecided voters: rejected or blocked voters must never be bulk approved
      status: { $in: ['pending', null] },
    });

    const approverWallet = req.user?.walletAddress || 'registration_verifier';
    let approvedCount = 0;
    let failedCount = 0;
    const results = [];

    for (const voter of voters) {
      const walletAddress = voter.walletAddress;
      if (!walletAddress) {
        failedCount += 1;
        results.push({ voterId: voter._id, email: voter.email, success: false, error: 'Missing wallet address' });
        continue;
      }

      try {
        const result = await processApproval(voter, electionId, walletAddress, approverWallet, req.user?._id);
        approvedCount += 1;
        results.push({ voterId: voter._id, email: voter.email, success: true, txHash: result.txHash });
      } catch (err) {
        failedCount += 1;
        console.error(`[voterApprovalController] Bulk approval failed for voter ${voter._id}:`, err.message);
        results.push({ voterId: voter._id, email: voter.email, success: false, error: err.message });
      }
    }

    res.json({
      message: `Bulk approval finished. Approved: ${approvedCount}, Failed: ${failedCount}`,
      total: voters.length,
      approvedCount,
      failedCount,
      results,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Reject a voter registration
 * @route   POST /api/admin/elections/:electionId/registrations/:voterId/reject
 * @access  Private/RegistrationVerifier/Election Administrator
 */
const rejectRegistration = async (req, res, next) => {
  try {
    const electionId = Number(req.params.electionId);
    await checkElectionStarted(electionId, res);

    const { reason } = req.body || {};
    if (!reason) {
      res.status(400);
      throw new Error('Rejection reason is required');
    }

    const voter = await VoterRoster.findOne({ _id: req.params.voterId, electionId });
    if (!voter) {
      res.status(404);
      throw new Error('Voter roster record not found');
    }

    if (voter.status === 'approved') {
      res.status(400);
      throw new Error('This voter is already approved. Block the voter to remove their voting access.');
    }

    voter.status = 'rejected';
    voter.rejectionReason = reason;
    await voter.save();
    logEvent('voter.rejected', { electionId, voterId: voter._id, by: req.user?._id });

    const mockUser = { name: voter.fullName, email: voter.email };
    sendStatusNotificationEmail(mockUser, 'rejected', reason).catch((err) => {
      console.error('[voterApprovalController] Rejection email error:', err.message);
    });

    res.json({
      message: 'Voter registration rejected',
      status: 'rejected',
      reason,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Permanently block a voter registration
 * @route   POST /api/admin/elections/:electionId/registrations/:voterId/block
 * @access  Private/RegistrationVerifier/Election Administrator
 */
const blockRegistration = async (req, res, next) => {
  try {
    const electionId = Number(req.params.electionId);
    await checkElectionStarted(electionId, res);

    const { reason } = req.body || {};
    const blockReason = reason ? String(reason).trim() : 'Permanently blocked by verifier';

    const voter = await VoterRoster.findOne({ _id: req.params.voterId, electionId });
    if (!voter) {
      res.status(404);
      throw new Error('Voter roster record not found');
    }

    // Remove on-chain voting rights FIRST; if this fails, nothing is changed in MongoDB
    let revokeTxHash = null;
    if (voter.status === 'approved' && voter.walletAddress) {
      try {
        ({ txHash: revokeTxHash } = await revokeVoterOnChain(electionId, voter.walletAddress));
      } catch (chainErr) {
        // Not registered on-chain means there is nothing left to revoke
        if (!chainErr.message.toLowerCase().includes('not registered')) throw chainErr;
      }
    }

    voter.status = 'blocked';
    voter.rejectionReason = blockReason;
    await voter.save();
    logEvent('voter.blocked', { electionId, voterId: voter._id, by: req.user?._id, txHash: revokeTxHash });

    const user = await User.findOne({ email: voter.email.toLowerCase() });
    if (user) {
      user.setElectionRegistration(electionId, {
        status: 'blocked',
        approvedBy: req.user?.walletAddress,
        approvedAt: new Date(),
      });
      await user.save();
    }

    const mockUser = { name: voter.fullName, email: voter.email };
    sendStatusNotificationEmail(mockUser, 'blocked').catch((err) => {
      console.error('[voterApprovalController] Block email error:', err.message);
    });

    res.json({
      message: 'Voter registration permanently blocked',
      status: 'blocked',
      reason: blockReason,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getRegistrations,
  approveRegistration,
  bulkApproveRegistrations,
  rejectRegistration,
  blockRegistration,
};
