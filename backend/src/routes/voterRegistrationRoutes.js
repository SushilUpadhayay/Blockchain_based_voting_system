const express = require('express');
const router = express.Router();
const { validateVoterToken, submitVoterRegistration } = require('../controllers/voterRegistrationController');
const { registrationLimiter, networkLimiter, createAuthLimiter } = require('../middleware/rateLimiter');

router.use(networkLimiter);

router.get('/:token', validateVoterToken);
router.post('/:token', registrationLimiter, createAuthLimiter(), submitVoterRegistration);

module.exports = router;
