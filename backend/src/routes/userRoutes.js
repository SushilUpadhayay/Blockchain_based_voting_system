const express = require('express');
const router = express.Router();
const { connectWallet, getProfile } = require('../controllers/userController');
const { getCandidates } = require('../controllers/electionController');
const { protect } = require('../middleware/auth');

router.post('/connect-wallet', protect, connectWallet);
router.get('/profile', protect, getProfile);
router.get('/candidates-meta', protect, getCandidates);

module.exports = router;
