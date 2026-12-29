const fs = require('fs');
const path = require('path');
const util = require('util');
const { AsyncLocalStorage } = require('async_hooks');

/**
 * Backend logging.
 *
 * captureConsole() sends every console.* message to the terminal AND to a daily
 * file, backend/logs/YYYY-MM-DD.log. Each line has Nepali time, a level and,
 * when it belongs to an HTTP request, that request's ID.
 *
 * Privacy: emails are partly hidden, secrets and tokens are removed.
 * Never log anything that links a person to the time they voted: vote
 * transactions are public, so the time alone could reveal their choice.
 */
const LOG_DIR = process.env.LOG_DIR || path.join(__dirname, '..', '..', 'logs');
const KEEP_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const NPT_OFFSET_MS = (5 * 60 + 45) * 60 * 1000; // UTC+5:45, no daylight saving
const LOG_FILE_NAME = /^(\d{4}-\d{2}-\d{2})\.log$/;
const SECRET_ENV_KEYS = ['JWT_SECRET', 'PRIVATE_KEY', 'EMAIL_PASS', 'MONGO_URI'];

const terminal = { log: console.log, warn: console.warn, error: console.error };
const requestContext = new AsyncLocalStorage();
let currentDay = null;
let writeFailed = false;

const nepaliTime = (ms = Date.now()) => {
  const iso = new Date(ms + NPT_OFFSET_MS).toISOString();
  return { day: iso.slice(0, 10), time: iso.slice(11, 19) };
};

const redact = (text) => {
  let out = text;
  for (const key of SECRET_ENV_KEYS) {
    const value = process.env[key];
    if (value && value.length >= 8) out = out.split(value).join(`[${key}]`);
  }
  return out
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[jwt]')
    // Signatures and raw transaction data. Transaction hashes (64 digits) are kept.
    .replace(/0x[0-9a-fA-F]{65,}/g, '[hex data]')
    // Invitation tokens and nonces: 32 or 64 hex digits without 0x
    .replace(/(?<![0-9a-zA-Z])(?:[0-9a-fA-F]{64}|[0-9a-fA-F]{32})(?![0-9a-zA-Z])/g, '[token]')
    .replace(/([A-Za-z0-9])[A-Za-z0-9._%+-]*@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/g, '$1***@$2');
};

const deleteOldLogs = () => {
  const oldestKept = nepaliTime(Date.now() - (KEEP_DAYS - 1) * DAY_MS).day;
  for (const name of fs.readdirSync(LOG_DIR)) {
    const match = LOG_FILE_NAME.exec(name);
    if (match && match[1] < oldestKept) fs.unlinkSync(path.join(LOG_DIR, name));
  }
};

const writeToFile = (day, line) => {
  try {
    if (day !== currentDay) {
      fs.mkdirSync(LOG_DIR, { recursive: true });
      currentDay = day;
      deleteOldLogs();
    }
    // Sync, so the last lines before a crash are not lost
    fs.appendFileSync(path.join(LOG_DIR, `${day}.log`), line + '\n');
    writeFailed = false;
  } catch (error) {
    // A full disk or locked file must never break the API
    if (!writeFailed) terminal.error('[Logger] Cannot write log file:', error.message);
    writeFailed = true;
  }
};

const write = (level, args) => {
  const { day, time } = nepaliTime();
  const requestId = requestContext.getStore()?.requestId;
  // Indent extra lines so text from a user cannot look like a separate log entry
  const message = redact(util.format(...args)).replace(/\r?\n/g, '\n    ');
  const line = `${day} ${time} NPT [${level}]${requestId ? ` [${requestId}]` : ''} ${message}`;

  const print = level === 'ERROR' ? terminal.error : level === 'WARN' ? terminal.warn : terminal.log;
  print(line);
  writeToFile(day, line);
};

const captureConsole = () => {
  console.log = (...args) => write('INFO', args);
  console.info = (...args) => write('INFO', args);
  console.warn = (...args) => write('WARN', args);
  console.error = (...args) => write('ERROR', args);
  // Records the crash; Node still prints it and exits as usual
  process.on('uncaughtExceptionMonitor', (error) => write('ERROR', ['[CRASH]', error]));
};

/**
 * Record an important action, e.g. logEvent('voter.approved', { electionId: 1, txHash }).
 */
const logEvent = (action, fields = {}) => {
  const details = Object.entries(fields)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => `${key}=${value}`)
    .join(' ');
  console.info(`[EVENT] ${action} ${details}`.trim());
};

module.exports = { captureConsole, logEvent, redact, requestContext };
