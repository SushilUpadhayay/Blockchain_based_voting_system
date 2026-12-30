import { AbiCoder, SigningKey, Signature, hexlify, keccak256, randomBytes, toBeHex, verifyMessage } from 'ethers';

/**
 * Vote encryption.
 *
 * The administrator and one verifier each have a secret key. The key is made from a MetaMask
 * signature: signing the same message again gives the same key, so nobody has to store it.
 * A vote is locked with both keys. Voting.sol opens the votes after both keys are released.
 */

export const KEY_ROLES = { ADMIN: 'Administrator', VERIFIER: 'Verifier' };

// Order of the secp256k1 group
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

export const newElectionCode = () => hexlify(randomBytes(32));

/**
 * Do not change this text. Elections that are not opened yet could then never be opened,
 * because a different message gives a different key.
 */
export const buildKeyMessage = (electionCode, role) =>
  [
    'VoteChain: protect the votes of this election.',
    '',
    'Sign this only on the VoteChain website. It costs nothing.',
    '',
    `Role: ${role}`,
    `Election code: ${electionCode}`,
  ].join('\n');

const toPoint = (uncompressedKey) => ({
  x: `0x${uncompressedKey.slice(4, 68)}`,
  y: `0x${uncompressedKey.slice(68)}`,
});

export const deriveElectionKey = (signature) => {
  let secret = keccak256(Signature.from(signature).serialized);
  while (BigInt(secret) === 0n || BigInt(secret) >= N) secret = keccak256(secret);
  return { secret, publicKey: toPoint(new SigningKey(secret).publicKey) };
};

/** Asks MetaMask for the signature and returns { secret, publicKey }. The secret stays in the browser. */
export const requestElectionKey = async (ethereum, account, electionCode, role) => {
  const message = buildKeyMessage(electionCode, role);
  const signature = await ethereum.request({ method: 'personal_sign', params: [message, account] });

  // Smart accounts sign differently and may not give the same signature twice
  let signer = '';
  try {
    signer = verifyMessage(message, signature);
  } catch {
    // handled below
  }
  if (signer.toLowerCase() !== account.toLowerCase()) {
    throw new Error('This type of wallet cannot protect votes. Please use a normal MetaMask account.');
  }
  return deriveElectionKey(signature);
};

export const isSameKey = (a, b) => BigInt(a.x) === BigInt(b.x) && BigInt(a.y) === BigInt(b.y);

/** Makes the key again after the election and checks it against the one stored in the contract. */
export const recoverElectionKey = async (ethereum, account, electionCode, role, expectedKey) => {
  const key = await requestElectionKey(ethereum, account, electionCode, role);
  if (!isSameKey(key.publicKey, expectedKey)) {
    throw new Error('Wrong MetaMask account. Use the account you had when you joined this election.');
  }
  return key.secret;
};

const sharedAddress = (oneTimeKey, publicKey) => {
  const point = `0x04${toBeHex(publicKey.x, 32).slice(2)}${toBeHex(publicKey.y, 32).slice(2)}`;
  const shared = oneTimeKey.computeSharedSecret(point);
  return `0x${keccak256(`0x${shared.slice(4)}`).slice(26)}`;
};

/** Encrypts a candidate ID. Voting.sol reverses this in _openVote(). */
export const sealVote = ({ electionId, candidateId, voter, adminKey, verifierKey }) => {
  let oneTimeKey;
  let compressed;
  do {
    oneTimeKey = new SigningKey(randomBytes(32));
    compressed = oneTimeKey.compressedPublicKey;
  } while (BigInt(`0x${compressed.slice(4)}`) >= N); // the contract needs x below N

  const ephemeralX = `0x${compressed.slice(4)}`;
  const mask = keccak256(
    AbiCoder.defaultAbiCoder().encode(
      ['address', 'address', 'uint256', 'uint256', 'address'],
      [sharedAddress(oneTimeKey, adminKey), sharedAddress(oneTimeKey, verifierKey), ephemeralX, electionId, voter]
    )
  );

  return {
    ephemeralX,
    ephemeralParity: compressed.startsWith('0x03') ? 1 : 0,
    sealedChoice: toBeHex(BigInt(mask) ^ BigInt(candidateId), 32),
  };
};
