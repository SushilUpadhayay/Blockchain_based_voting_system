const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = rateLimit;

/**
 * Key requests by IP plus the account they target, so people sharing one
 * network (office, campus) do not use up each other's limit.
 */
const accountKey = (req) => {
  const target =
    req.params?.token ||
    req.body?.email ||
    req.body?.inviteToken ||
    req.query?.walletAddress ||
    '';
  return `${ipKeyGenerator(req.ip)}|${String(target).trim().toLowerCase()}`;
};

/**
 * Custom handler to return standardized error messages and exact wait durations.
 */
const rateLimitHandler = (message) => {
  return (req, res, next, options) => {
    const retryAfter = req.rateLimit
      ? Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000)
      : Math.ceil(options.windowMs / 1000);

    res.setHeader('Retry-After', retryAfter);
    res.status(429).json({
      message: `${message} Please try again in ${retryAfter} seconds.`,
      retryAfterSeconds: retryAfter
    });
  };
};

/**
 * Authentication and OTP request rate limiter.
 * Protects: login, OTP requests, and registration endpoints.
 * Limit: 5 requests per 5 minutes per account and IP, counted separately for each route.
 * Call this once per route so the steps of one login do not share a counter.
 */
const createAuthLimiter = (options = {}) => rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: accountKey,
  handler: rateLimitHandler('Too many authentication attempts.'),
  ...options,
});

/**
 * Voting OTP rate limiter. Must run after `protect`.
 * Counts per logged-in user, so voters on the same network do not block each other.
 */
const createVoteOtpLimiter = () => createAuthLimiter({
  keyGenerator: (req) => String(req.user._id),
});

/**
 * Total limit per IP across all auth and registration routes.
 * Stops one machine from trying many different accounts, but leaves room
 * for a shared network (a voter login is 3 requests, a vote is 2).
 */
const networkLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler('Too many requests from this network.')
});

/**
 * Wallet Nonce endpoint rate limiter.
 * Protects: GET /api/auth/nonce
 * Limit: 10 requests per 5 minutes per wallet and IP.
 */
const nonceLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: accountKey,
  handler: rateLimitHandler('Too many signature challenge requests.')
});

/**
 * Voter registration rate limiter.
 * Protects: POST /api/register/:token
 * Limit: 10 successful submissions per 15 minutes per invitation link.
 */
const registrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  keyGenerator: accountKey,
  skipFailedRequests: true, // Don't count failed requests (4xx/5xx) toward limit
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler(
    'Too many registration attempts for this invitation link.'
  )
});

module.exports = {
  createAuthLimiter,
  createVoteOtpLimiter,
  networkLimiter,
  nonceLimiter,
  registrationLimiter,
};
