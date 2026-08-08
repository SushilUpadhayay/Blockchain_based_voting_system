const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { isRegistrationVerifier } = require('../middleware/electionRole');
const { validateRejectUser } = require('../middleware/validator');
const {
  getRegistrations,
  approveRegistration,
  bulkApproveRegistrations,
  rejectRegistration,
  blockRegistration,
} = require('../controllers/voterApprovalController');

// Rule-based registration approval endpoints
router.get('/elections/:electionId/registrations', protect, isRegistrationVerifier, getRegistrations);
router.post('/elections/:electionId/registrations/bulk-approve', protect, isRegistrationVerifier, bulkApproveRegistrations);
router.post('/elections/:electionId/registrations/:voterId/approve', protect, isRegistrationVerifier, approveRegistration);
router.post('/elections/:electionId/registrations/:voterId/reject', protect, isRegistrationVerifier, validateRejectUser, rejectRegistration);
router.post('/elections/:electionId/registrations/:voterId/block', protect, isRegistrationVerifier, blockRegistration);

module.exports = router;
