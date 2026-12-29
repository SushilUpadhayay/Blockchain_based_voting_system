const crypto = require('crypto');
const { requestContext } = require('../utils/logger');

// These requests happen seconds before a public vote transaction, so the user is not logged
const VOTING_ROUTES = /^\/api\/auth\/(request|verify)-vote-otp\/?$/i;

// Query strings are dropped and link tokens hidden
const safePath = (url) =>
  url
    .split('?')[0]
    .replace(/^(\/api\/register\/)[^/]+/i, '$1[token]')
    .replace(/(\/verifier-invite\/)[^/]+/i, '$1[token]');

/**
 * Gives every request an ID and logs one line when it ends:
 * method, path, status, time taken and user ID.
 */
const requestLogger = (req, res, next) => {
  if (req.method === 'OPTIONS') return next();

  const requestId = crypto.randomBytes(4).toString('hex');
  const startedAt = process.hrtime.bigint();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  res.on('close', () => {
    const ms = Number((process.hrtime.bigint() - startedAt) / 1000000n);
    const url = safePath(req.originalUrl);
    const user = req.user && !VOTING_ROUTES.test(url) ? ` user=${req.user._id}` : '';
    const result = res.writableFinished ? res.statusCode : 'ABORTED';
    const log = result >= 500 ? console.error : result >= 400 || result === 'ABORTED' ? console.warn : console.info;
    requestContext.run({ requestId }, () => log(`[HTTP] ${req.method} ${url} ${result} ${ms}ms${user}`));
  });

  requestContext.run({ requestId }, next);
};

/**
 * Some middleware (multer) loses the request context while reading a file.
 * Put this after it so later log lines keep the request ID.
 */
const restoreRequestContext = (req, res, next) => requestContext.run({ requestId: req.requestId }, next);

module.exports = { requestLogger, restoreRequestContext };
