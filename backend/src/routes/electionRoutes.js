const express = require('express');
const router = express.Router();
const {
  createElection,
  getElections,
  getElectionById,
  getVerifierInviteByToken,
  getSetupSummary,
  uploadVoterRoster,
  openRegistration,
  addCandidate,
  getCandidates,
  assignVerifier,
  removeVerifier,
  startElection,
  endElection,
  openResults,
  getElectionResults,
  syncElectionFromChain,
} = require('../controllers/electionController');
const { protect } = require('../middleware/auth');
const { isSuperAdmin, isRegistrationVerifier } = require('../middleware/electionRole');
const { uploadCandidatePhoto, uploadRosterExcel } = require('../middleware/upload');
const { restoreRequestContext } = require('../middleware/requestLogger');

router.post('/', protect, createElection);
router.get('/', getElections);
router.get('/verifier-invite/:token', getVerifierInviteByToken);
router.get('/:electionId/setup-summary', protect, isSuperAdmin, getSetupSummary);
router.get('/:electionId', getElectionById);

router.post('/:electionId/roster/upload', protect, isSuperAdmin, uploadRosterExcel, restoreRequestContext, uploadVoterRoster);
router.post('/:electionId/open-registration', protect, isSuperAdmin, openRegistration);
router.post('/:electionId/candidates', protect, isSuperAdmin, uploadCandidatePhoto, restoreRequestContext, addCandidate);
router.get('/:electionId/candidates', getCandidates);

router.post('/:electionId/verifiers', protect, isSuperAdmin, assignVerifier);
router.delete('/:electionId/verifiers/:verifierAddress', protect, isSuperAdmin, removeVerifier);

router.post('/:electionId/start', protect, isSuperAdmin, startElection);
router.post('/:electionId/end', protect, isSuperAdmin, endElection);
router.post('/:electionId/open-results', protect, isRegistrationVerifier, openResults);
router.get('/:electionId/results', getElectionResults);

// On-demand blockchain sync (Election Administrator or Verifier may trigger)
router.post('/:electionId/sync-blockchain', protect, isRegistrationVerifier, syncElectionFromChain);

module.exports = router;
