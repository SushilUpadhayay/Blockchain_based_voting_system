const { check, query, param, validationResult } = require('express-validator');

/**
 * Helper to intercept validation results and cleanly pass the first error message 
 * to the global Express error handler.
 */
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400);
    // Extract the first clean error message and throw it to be caught by global errorHandler
    return next(new Error(errors.array()[0].msg));
  }
  next();
};

// Cryptographic Hex/Ethereum address format validator (starts with 0x and is 42 chars long)
const isEthereumAddress = (value) => {
  const ethRegex = /^0x[a-fA-F0-9]{40}$/;
  if (!ethRegex.test(value)) {
    throw new Error('Invalid Ethereum wallet address format');
  }
  return true;
};

// Cryptographic signature format validator (starts with 0x and is hex format)
const isEthSignature = (value) => {
  const sigRegex = /^0x[a-fA-F0-9]+$/;
  if (!sigRegex.test(value)) {
    throw new Error('Invalid cryptographic signature format');
  }
  return true;
};

const isVoteKey = (value) => {
  const coordinate = /^0x[a-fA-F0-9]{64}$/;
  if (!coordinate.test(value?.x) || !coordinate.test(value?.y)) {
    throw new Error('The vote key is missing. Please reload the page and sign again.');
  }
  return true;
};

// Authentication Input Validators

const validateNonceFetch = [
  query('walletAddress')
    .exists().withMessage('Wallet address query parameter is required')
    .bail()
    .custom(isEthereumAddress),
  validate
];


const validateLogin = [
  check('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please enter a valid email address')
    .toLowerCase(),

  validate
];

const validateAdminLogin = [
  check('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please enter a valid email address')
    .toLowerCase(),

  check('password')
    .notEmpty().withMessage('Password is required'),

  validate
];

const validateVerifyOtp = [
  check('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Invalid email format'),

  check('otp')
    .trim()
    .notEmpty().withMessage('6-digit OTP code is required')
    .isNumeric().withMessage('OTP must consist of numbers only')
    .isLength({ min: 6, max: 6 }).withMessage('OTP must be exactly 6 digits'),

  check('signature')
    .optional({ nullable: true })
    .custom(isEthSignature),

  check('message')
    .optional({ nullable: true })
    .trim()
    .notEmpty().withMessage('Verification challenge message cannot be empty if signature is provided'),

  validate
];

const validateVerifierRegisterInit = [
  check('inviteToken')
    .trim()
    .notEmpty().withMessage('Verifier invitation token is required'),

  check('inviteCode')
    .trim()
    .notEmpty().withMessage('One-time invitation code is required'),

  check('name')
    .trim()
    .notEmpty().withMessage('Verifier full name is required')
    .isLength({ min: 2, max: 100 }).withMessage('Verifier name must be between 2 and 100 characters'),

  check('phone')
    .trim()
    .notEmpty().withMessage('Phone number is required')
    .matches(/^\d{10}$/).withMessage('Phone number must contain exactly 10 digits'),

  check('password')
    .notEmpty().withMessage('Password is required')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),

  check('walletAddress')
    .exists().withMessage('Wallet address is required')
    .bail()
    .custom(isEthereumAddress),

  check('signature')
    .exists().withMessage('Cryptographic wallet signature is required')
    .bail()
    .custom(isEthSignature),

  check('message')
    .trim()
    .notEmpty().withMessage('Original signing verification challenge message is required'),

  check('voteKey').custom(isVoteKey),

  validate
];

const validateVerifyVerifierOtp = [
  check('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Invalid email format'),

  check('otp')
    .trim()
    .notEmpty().withMessage('6-digit OTP code is required')
    .isNumeric().withMessage('OTP must consist of numbers only')
    .isLength({ min: 6, max: 6 }).withMessage('OTP must be exactly 6 digits'),

  check('inviteToken')
    .trim()
    .notEmpty().withMessage('Verifier invitation token is required'),

  validate
];

const validateSuperAdminRegisterInit = [
  check('name')
    .trim()
    .notEmpty().withMessage('Election Administrator full name is required')
    .isLength({ min: 2, max: 100 }).withMessage('Name must be between 2 and 100 characters'),

  check('email')
    .trim()
    .notEmpty().withMessage('Email address is required')
    .isEmail().withMessage('Please enter a valid email address'),

  check('phone')
    .trim()
    .notEmpty().withMessage('Phone number is required')
    .matches(/^\d{10}$/).withMessage('Phone number must contain exactly 10 digits'),

  check('organizationName')
    .trim()
    .notEmpty().withMessage('Organization name is required')
    .isLength({ min: 2, max: 200 }).withMessage('Organization name must be between 2 and 200 characters'),

  check('password')
    .notEmpty().withMessage('Password is required')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),

  check('walletAddress')
    .exists().withMessage('Wallet address is required')
    .bail()
    .custom(isEthereumAddress),

  check('signature')
    .exists().withMessage('Cryptographic wallet signature is required')
    .bail()
    .custom(isEthSignature),

  check('message')
    .trim()
    .notEmpty().withMessage('Original signing verification challenge message is required'),

  check('electionDetails.title')
    .trim()
    .notEmpty().withMessage('Election title is required'),

  check('electionDetails.description')
    .trim()
    .notEmpty().withMessage('Election description is required'),

  check('electionDetails.registrationPeriod.startDate')
    .notEmpty().withMessage('Registration start date is required')
    .isISO8601().withMessage('Registration start date must be a valid date')
    .custom((value) => {
      const regStart = new Date(value);
      const bufferNow = new Date(Date.now() - 5 * 60 * 1000);
      if (regStart < bufferNow) {
        throw new Error('Registration start date cannot be in the past');
      }
      return true;
    }),

  check('electionDetails.registrationPeriod.endDate')
    .notEmpty().withMessage('Registration end date is required')
    .isISO8601().withMessage('Registration end date must be a valid date')
    .custom((value, { req }) => {
      const startDateStr = req.body?.electionDetails?.registrationPeriod?.startDate;
      if (startDateStr) {
        const regStart = new Date(startDateStr);
        const regEnd = new Date(value);
        if (isNaN(regStart.getTime()) || isNaN(regEnd.getTime())) {
          throw new Error('Invalid registration dates provided');
        }
        if (regEnd.getTime() - regStart.getTime() < 30 * 60 * 1000) {
          throw new Error('Registration end date must be at least 30 minutes after the registration start date');
        }
      }
      return true;
    }),

  check('electionDetails.votingPeriod.startDate')
    .notEmpty().withMessage('Election start date is required')
    .isISO8601().withMessage('Election start date must be a valid date')
    .custom((value, { req }) => {
      const regEndDateStr = req.body?.electionDetails?.registrationPeriod?.endDate;
      if (regEndDateStr) {
        const regEnd = new Date(regEndDateStr);
        const votingStart = new Date(value);
        if (isNaN(regEnd.getTime()) || isNaN(votingStart.getTime())) {
          throw new Error('Invalid dates provided');
        }
        if (votingStart <= regEnd) {
          throw new Error('Election start date must be strictly after the registration end date');
        }
      }
      return true;
    }),

  check('electionDetails.votingPeriod.endDate')
    .notEmpty().withMessage('Election end date is required')
    .isISO8601().withMessage('Election end date must be a valid date')
    .custom((value, { req }) => {
      const startDateStr = req.body?.electionDetails?.votingPeriod?.startDate;
      if (startDateStr) {
        const votingStart = new Date(startDateStr);
        const votingEnd = new Date(value);
        if (isNaN(votingStart.getTime()) || isNaN(votingEnd.getTime())) {
          throw new Error('Invalid election dates provided');
        }
        if (votingEnd.getTime() - votingStart.getTime() < 30 * 60 * 1000) {
          throw new Error('Election end date must be at least 30 minutes after the election start date');
        }
      }
      return true;
    }),

  validate
];

const validateVerifySuperAdminOtp = [
  check('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Invalid email format'),

  check('otp')
    .trim()
    .notEmpty().withMessage('6-digit OTP code is required')
    .isNumeric().withMessage('OTP must consist of numbers only')
    .isLength({ min: 6, max: 6 }).withMessage('OTP must be exactly 6 digits'),

  validate
];

const validateVerifyVoteOtp = [
  check('otp')
    .trim()
    .notEmpty().withMessage('6-digit voting OTP code is required')
    .isNumeric().withMessage('OTP must consist of numbers only')
    .isLength({ min: 6, max: 6 }).withMessage('OTP must be exactly 6 digits'),

  validate
];

// Administrative Input Validators

const validateRejectUser = [
  param('voterId')
    .isMongoId().withMessage('Invalid identity resource identifier format'),

  check('reason')
    .trim()
    .notEmpty().withMessage('Rejection reason is required')
    .isLength({ min: 5, max: 500 }).withMessage('Rejection reason must be between 5 and 500 characters'),

  validate
];

module.exports = {
  validateNonceFetch,
  validateLogin,
  validateAdminLogin,
  validateVerifyOtp,
  validateVerifierRegisterInit,
  validateVerifyVerifierOtp,
  validateSuperAdminRegisterInit,
  validateVerifySuperAdminOtp,
  validateVerifyVoteOtp,
  validateRejectUser,
};
