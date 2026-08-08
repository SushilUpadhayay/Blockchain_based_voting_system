const express = require('express');
const router = express.Router();
const { validateVoterToken, submitVoterRegistration } = require('../controllers/voterRegistrationController');
const { registrationLimiter, authLimiter } = require('../middleware/rateLimiter');

router.get('/:token', validateVoterToken);
router.post('/:token', registrationLimiter, authLimiter, submitVoterRegistration);

module.exports = router;
