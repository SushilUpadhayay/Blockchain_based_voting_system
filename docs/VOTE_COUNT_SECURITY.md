# Vote Count Security

This document explains who can see the votes and the vote counts in VoteChain, and when.

## In short

- Every vote is encrypted in the voter's browser before it is sent.
- During voting, nobody can see the choices or the counts. This includes the administrator, the verifier, the website owner and a hacker who reads the blockchain or the database.
- The votes open only after the election has ended and both the administrator and the verifier have signed.
- The smart contract `Voting.sol` counts the votes, not the server.
- After opening, the votes are not anonymous. Anyone can see which wallet address voted for whom.

## What each person does

**Administrator**
- Signs one extra time in MetaMask when creating the election.
- Signs one extra time after clicking End Election.

**Verifier**
- Signs one extra time in MetaMask when registering.
- Gets an email after the election ends, clicks Open Results and signs.

**Voter**
- Does nothing extra. The encryption happens automatically.

These signatures are free. There is no password or key to write down.

## How it works

1. The administrator's signature creates a pair of keys in the browser: a public key and a secret key. The same happens for the verifier.
2. Only the public keys are stored in `Voting.sol`. A public key can lock a vote but cannot open it.
3. The voter's browser reads both public keys from `Voting.sol` and locks the vote with both.
4. `Voting.sol` stores the locked vote. The candidate counts stay at 0.
5. After the election ends, the administrator and the verifier sign the same message again. The same MetaMask account always gives the same secret key, so the key never has to be saved.
6. Both secret keys are sent to `Voting.sol`. It accepts only the right keys, and only after the election has ended.
7. `Voting.sol` opens the votes, counts them and shows the results. If there is a tie, all scores are shown and no winner is named. The organization decides what happens next.

A secret key works for one election only. It does not give access to anyone's MetaMask wallet or money.

## Who can see what

| Person | During voting | After the end, before both sign | After both sign |
| :--- | :--- | :--- | :--- |
| Voter | Own choice only | Own choice only | Results |
| Administrator | No choices or counts | No choices or counts | Results |
| Verifier | No choices or counts | No choices or counts | Results |
| Website owner | No choices or counts | No choices or counts | Results |
| Someone reading the blockchain | No choices or counts | No choices or counts | Results, and the choice of each wallet address |

Anyone reading the blockchain can always see which wallet addresses have voted, when they voted, and how many votes there are.

## What is protected

- **One key is not enough.** The administrator or the verifier alone cannot open the votes.
- **No early opening through the contract.** `Voting.sol` refuses the keys while voting is open.
- **The server cannot change the count.** The contract does the counting, and anyone can check it.
- **A vote cannot be copied.** An encrypted vote works only for the wallet address that sent it.
- **The verifier's key cannot be swapped.** After registration, the contract refuses a different key for that verifier. The verifier's browser also checks that the right key arrived, and shows a warning if it did not.
- **The verifier who holds the key cannot be removed** between the start of the election and the opening of the results.

## Limits you should know

1. **The votes are not anonymous after opening.** A wallet address is like an account number without a name. The database links each wallet address to a voter, so a database leak would reveal how each person voted. Voters should use a new MetaMask account only for voting.
2. **Two people working together can look early.** If the administrator and the verifier combine their keys, they can read the votes during voting. The administrator chooses the verifier, so pick someone independent. An administrator who secretly controls the verifier's account can also look early.
3. **A lost account means lost results.** If the administrator or the verifier loses their MetaMask account, or refuses to sign, the votes can never be opened. Both should back up their MetaMask recovery phrase before voting starts.
4. **The website itself must be trusted.** Someone who controls the website could change its code and steal keys or choices. The server also passes on the verifier's public key.
5. **The server key must be kept safe.** Whoever has `PRIVATE_KEY` can approve voters and sign voting permits. That person cannot read votes, but could add fake voters.
6. **Only normal MetaMask accounts work for the administrator and the verifier.** Smart accounts sign in a different way and are refused.
7. **The encryption has not been audited.** It was written for this project. It uses known methods, but no outside expert has checked it.

## Before a real election

- Replace `PRIVATE_KEY`. The one in the setup guide is a public test key that everyone knows.
- Do not use the Hardhat test accounts. Their keys are public, so anyone could open the votes.
- Do not use the local Hardhat blockchain. It is a testing tool, and anyone who can reach it can change its data.
- Use HTTPS, and limit who can access the server and the database.
- Ask an independent expert to check the encryption and `Voting.sol`.

## How it was tested

- The contract tests cover encryption, wrong keys, early opening, copied votes, replaced keys and counting 100 votes at once. Run them with `npm test`.
- A full election was also run through the server and through the website pages, with a stand-in for MetaMask.

## Where the code is

- [Voting.sol](../contracts/artifacts/Voting.sol): stores, opens and counts the votes
- [voteCrypto.js](../frontend/src/utils/voteCrypto.js): creates the keys and encrypts the vote
- [VotingContext.jsx](../frontend/src/context/VotingContext.jsx): sends the encrypted vote and opens the results
- [Voting.test.js](../test/Voting.test.js): contract tests
