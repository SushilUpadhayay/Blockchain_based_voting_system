// Turns a MetaMask, blockchain or API error into one short sentence for the user.
// The full error should still be written to the browser console by the caller.

const KNOWN_ERRORS = [
  {
    pattern: /user (rejected|denied)|ACTION_REJECTED/i,
    message: 'You cancelled the request in MetaMask.',
  },
  {
    pattern: /nonce too (high|low)|nonce has already been used|NONCE_EXPIRED/i,
    message:
      'MetaMask is out of sync with the blockchain. In MetaMask, open Settings > Advanced > Clear activity tab data, then try again.',
  },
  {
    pattern: /insufficient funds|doesn't have enough funds/i,
    message: 'This wallet does not have enough ETH for the transaction.',
  },
  {
    pattern: /already pending|already processing/i,
    message: 'MetaMask already has a request open. Open MetaMask and finish it first.',
  },
  {
    pattern: /failed to fetch|could not detect network|ECONNREFUSED/i,
    message: 'Cannot reach the blockchain. Check that the blockchain node is running.',
  },
];

const MAX_LENGTH = 200;

export const getErrorMessage = (err, fallback = 'Something went wrong. Please try again.') => {
  // The backend already sends readable messages.
  if (err?.response?.data?.message) return err.response.data.message;
  if (err?.code === 'ERR_NETWORK') return 'Cannot reach the server. Please try again.';

  const details = [err?.code, err?.message, err?.error?.message, err?.info?.error?.message]
    .filter(Boolean)
    .join(' ');

  if (err?.code === 4001) return KNOWN_ERRORS[0].message;
  const known = KNOWN_ERRORS.find(({ pattern }) => pattern.test(details));
  if (known) return known.message;

  // The reason text written in Voting.sol, for example "Election already started".
  const reason = err?.reason || details.match(/reverted with reason string '([^']+)'/)?.[1];
  if (reason && !/^require\(false\)/.test(reason)) return reason;

  // ethers adds technical data and "version=" to its own messages, so never show those.
  const message = err?.message;
  const isTechnical = !message || message.length > MAX_LENGTH || /version=|[{}]|0x[0-9a-f]{64}/i.test(message);
  return isTechnical ? fallback : message;
};
