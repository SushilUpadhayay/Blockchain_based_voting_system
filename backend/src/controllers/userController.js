const User = require('../models/User');
const { serializeSessionUserWithVerifierContacts } = require('../utils/userResponse');

// @desc    Connect Blockchain Wallet (disabled post-registration)
// @route   POST /api/user/connect-wallet
// @access  Private
const connectWallet = async (req, res, next) => {
  try {
    res.status(400);
    throw new Error('Wallet linking after login is disabled. Wallet must be connected during registration.');
  } catch (error) {
    next(error);
  }
};

// @desc    Get user profile
// @route   GET /api/user/profile
// @access  Private
const getProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);

    if (user) {
      res.json(await serializeSessionUserWithVerifierContacts(user));
    } else {
      res.status(404);
      throw new Error('User not found');
    }
  } catch (error) {
    next(error);
  }
};

module.exports = {
  connectWallet,
  getProfile,
};
