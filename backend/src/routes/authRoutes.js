const express = require('express');
const router = express.Router();
const { 
  loginUser, 
  adminLoginInit,
  verifyOtp, 
  requestVoteOTP, 
  verifyVoteOTP,
  registerVerifierInit,
  verifyVerifierOtp,
  registerSuperAdminInit,
  verifySuperAdminOtp,
  getWalletNonce,
  verifyLoginSignature
} = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const {
  validateNonceFetch,
  validateLogin,
  validateAdminLogin,
  validateVerifyOtp,
  validateVerifierRegisterInit,
  validateVerifyVerifierOtp,
  validateSuperAdminRegisterInit,
  validateVerifySuperAdminOtp,
  validateVerifyVoteOtp
} = require('../middleware/validator');
const { createAuthLimiter, createVoteOtpLimiter, networkLimiter, nonceLimiter } = require('../middleware/rateLimiter');

router.use(networkLimiter);

router.get('/nonce', nonceLimiter, validateNonceFetch, getWalletNonce);
router.post('/login', createAuthLimiter(), validateLogin, loginUser);
router.post('/verify-signature', createAuthLimiter(), verifyLoginSignature);
router.post('/admin-login', createAuthLimiter(), validateAdminLogin, adminLoginInit);
router.post('/verify-otp', createAuthLimiter(), validateVerifyOtp, verifyOtp);

// Voting OTP routes (protected)
router.post('/request-vote-otp', protect, createVoteOtpLimiter(), requestVoteOTP);
router.post('/verify-vote-otp', protect, createVoteOtpLimiter(), validateVerifyVoteOtp, verifyVoteOTP);

// Verifier self-registration routes (public)
router.post('/register-verifier-init', createAuthLimiter(), validateVerifierRegisterInit, registerVerifierInit);
router.post('/verify-verifier-otp', createAuthLimiter(), validateVerifyVerifierOtp, verifyVerifierOtp);

// Election Administrator registration & wizard routes (public)
router.post('/register-superadmin-init', createAuthLimiter(), validateSuperAdminRegisterInit, registerSuperAdminInit);
router.post('/verify-superadmin-otp', createAuthLimiter(), validateVerifySuperAdminOtp, verifySuperAdminOtp);

module.exports = router;
