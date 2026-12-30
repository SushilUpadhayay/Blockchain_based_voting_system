const { expect } = require('chai');
const { ethers } = require('hardhat');
const { loadFixture, time } = require('@nomicfoundation/hardhat-network-helpers');

const DAY = 24 * 60 * 60;
const CODE = ethers.id('election code');

// The tests encrypt votes with the same code as the voter's browser
let crypto;
before(async () => {
  crypto = await import('../frontend/src/utils/voteCrypto.js');
});

// Works like MetaMask's personal_sign for a test account
const walletOf = (signer) => ({ request: ({ params }) => signer.signMessage(params[0]) });
const keyOf = (signer, role = crypto.KEY_ROLES.VERIFIER, code = CODE) =>
  crypto.requestElectionKey(walletOf(signer), signer.address, code, role);

describe('Voting', () => {
  // `server` deploys the contract, like the backend key. `owner` is a different wallet.
  async function deployFixture() {
    const [server, owner, verifier, voter, voter2, stranger] = await ethers.getSigners();
    const voting = await (await ethers.getContractFactory('Voting')).deploy();
    const start = (await time.latest()) + DAY;
    const end = start + DAY;
    const adminKey = await keyOf(owner, crypto.KEY_ROLES.ADMIN);
    const verifierKey = await keyOf(verifier);
    await voting.connect(owner).createElection('Board election', start, end, CODE, adminKey.publicKey);
    await voting.connect(owner).addCandidate(1, 'Asha');
    await voting.connect(owner).addCandidate(1, 'Bikash');
    return { voting, server, owner, verifier, voter, voter2, stranger, start, end, adminKey, verifierKey };
  }

  async function activeFixture() {
    const ctx = await deployFixture();
    await ctx.voting.authorizeVoter(1, ctx.voter.address);
    await ctx.voting.authorizeVoter(1, ctx.voter2.address);
    await ctx.voting.assignRegistrationVerifier(1, ctx.verifier.address, ctx.verifierKey.publicKey);
    await time.increaseTo(ctx.start);
    await ctx.voting.connect(ctx.owner).startElection(1);
    return ctx;
  }

  // Same encoding as signVotePermit in backend/src/services/blockchainService.js
  async function signPermit(voting, signer, voter, { electionId = 1, deadline } = {}) {
    const permitDeadline = deadline ?? (await time.latest()) + 600;
    const { chainId } = await ethers.provider.getNetwork();
    const digest = ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(
        ['uint256', 'address', 'uint256', 'address', 'uint256'],
        [chainId, await voting.getAddress(), electionId, voter.address, permitDeadline]
      )
    );
    return [permitDeadline, await signer.signMessage(ethers.getBytes(digest))];
  }

  // Same steps as executeVoteOnChain in frontend/src/context/VotingContext.jsx
  async function seal(voting, voter, candidateId) {
    const { adminKey, verifierKey } = await voting.getVoteKeys(1);
    const vote = crypto.sealVote({ electionId: 1, candidateId, voter: voter.address, adminKey, verifierKey });
    return [vote.ephemeralX, vote.ephemeralParity, vote.sealedChoice];
  }

  async function castVote({ voting, server }, voter, candidateId) {
    const sealed = await seal(voting, voter, candidateId);
    return voting.connect(voter).vote(1, ...sealed, ...(await signPermit(voting, server, voter)));
  }

  describe('creating an election', () => {
    it('stores the voting period and the creator', async () => {
      const { voting, owner, start, end } = await loadFixture(deployFixture);
      const election = await voting.elections(1);
      expect(election.superAdmin).to.equal(owner.address);
      expect(election.votingStart).to.equal(start);
      expect(election.votingEnd).to.equal(end);
    });

    it('rejects an empty title and invalid periods', async () => {
      const { voting, owner, start, end } = await loadFixture(deployFixture);
      const { publicKey } = await keyOf(owner, crypto.KEY_ROLES.ADMIN);
      const create = (...args) => voting.createElection(...args, CODE, publicKey);
      await expect(create('', start, end)).to.be.revertedWith('Empty title');
      await expect(create('X', end, start)).to.be.revertedWith('Invalid voting period');
      await expect(create('X', 1, 2)).to.be.revertedWith('Voting period already over');
    });

    it('rejects a missing code and invalid keys', async () => {
      const { voting, start, end, adminKey } = await loadFixture(deployFixture);
      await expect(voting.createElection('X', start, end, ethers.ZeroHash, adminKey.publicKey)).to.be.revertedWith(
        'Missing election code'
      );
      for (const key of [{ x: 0, y: 0 }, { x: 1, y: 1 }, { ...adminKey.publicKey, y: 5 }]) {
        await expect(voting.createElection('X', start, end, CODE, key)).to.be.revertedWith('Invalid vote key');
      }
    });
  });

  describe('candidates', () => {
    it('can only be added by the election owner', async () => {
      const { voting, server, stranger } = await loadFixture(deployFixture);
      for (const signer of [server, stranger]) {
        await expect(voting.connect(signer).addCandidate(1, 'X')).to.be.revertedWith('Only election super admin allowed');
      }
    });

    it('cannot be added after the election starts', async () => {
      const { voting, owner } = await loadFixture(activeFixture);
      await expect(voting.connect(owner).addCandidate(1, 'Late')).to.be.revertedWith('Election already started');
    });
  });

  describe('voter authorization', () => {
    it('works for the server, owner and assigned verifier, for an election the server did not create', async () => {
      const { voting, server, owner, verifier, verifierKey, voter, voter2, stranger } = await loadFixture(deployFixture);
      await voting.connect(server).assignRegistrationVerifier(1, verifier.address, verifierKey.publicKey);
      await voting.connect(server).authorizeVoter(1, voter.address);
      await voting.connect(owner).authorizeVoter(1, voter2.address);
      await voting.connect(verifier).authorizeVoter(1, stranger.address);
      expect(await voting.registeredVoters(1, voter.address)).to.equal(true);
    });

    it('is refused for strangers and removed verifiers', async () => {
      const { voting, server, owner, verifier, verifierKey, voter, stranger } = await loadFixture(deployFixture);
      const message = 'Only super admin or registration verifier allowed';
      await expect(voting.connect(stranger).authorizeVoter(1, voter.address)).to.be.revertedWith(message);
      await expect(
        voting.connect(stranger).assignRegistrationVerifier(1, stranger.address, verifierKey.publicKey)
      ).to.be.revertedWith('Only election super admin allowed');
      await voting.connect(server).assignRegistrationVerifier(1, verifier.address, verifierKey.publicKey);
      await voting.connect(owner).removeRegistrationVerifier(1, verifier.address);
      await expect(voting.connect(verifier).authorizeVoter(1, voter.address)).to.be.revertedWith(message);
    });

    it('can be revoked, and a revoked voter cannot vote', async () => {
      const { voting, server, owner, verifier, verifierKey, voter, stranger, start } = await loadFixture(deployFixture);
      await voting.assignRegistrationVerifier(1, verifier.address, verifierKey.publicKey);
      await voting.authorizeVoter(1, voter.address);
      await expect(voting.connect(stranger).revokeVoter(1, voter.address)).to.be.reverted;
      await expect(voting.revokeVoter(1, voter.address)).to.emit(voting, 'VoterRevoked').withArgs(1, voter.address);
      await expect(voting.revokeVoter(1, voter.address)).to.be.revertedWith('Not registered');
      await time.increaseTo(start);
      await voting.connect(owner).startElection(1);
      await expect(castVote({ voting, server }, voter, 1)).to.be.revertedWith('Not registered');
    });

    it('cannot be revoked after the election starts', async () => {
      const { voting, voter } = await loadFixture(activeFixture);
      await expect(voting.revokeVoter(1, voter.address)).to.be.revertedWith('Election already started');
    });
  });

  describe('voting period', () => {
    it('blocks starting too early or too late', async () => {
      const { voting, owner, start, end } = await loadFixture(deployFixture);
      await expect(voting.connect(owner).startElection(1)).to.be.revertedWith('Voting period has not begun');
      await time.increaseTo(end);
      await expect(voting.connect(owner).startElection(1)).to.be.revertedWith('Voting period is over');
      expect(start).to.be.lessThan(end);
    });

    it('blocks votes after the end date even if nobody ended the election', async () => {
      const { voting, server, voter, end } = await loadFixture(activeFixture);
      await time.increaseTo(end);
      await expect(castVote({ voting, server }, voter, 1)).to.be.revertedWith('Voting period is over');
    });
  });

  describe('voting', () => {
    it('accepts one encrypted vote per voter and hides the choice', async () => {
      const ctx = await loadFixture(activeFixture);
      const { voting, voter } = ctx;
      const tx = await castVote(ctx, voter, 2);
      await expect(tx).to.emit(voting, 'VoteCast').withArgs(1, voter.address);
      await expect(castVote(ctx, voter, 2)).to.be.revertedWith('Already voted');

      expect((await voting.getOpeningStatus(1)).totalVotes).to.equal(1);
      for (const candidate of await voting.getCandidates(1)) expect(candidate.voteCount).to.equal(0);
      await expect(voting.getWinner(1)).to.be.revertedWith('Results are not open yet');
      expect(BigInt((await voting.getSealedVote(1, 0)).sealedChoice)).to.be.greaterThan(2n ** 200n);
    });

    it('encrypts the same choice differently every time', async () => {
      const { voting, voter } = await loadFixture(activeFixture);
      const [a, b] = [await seal(voting, voter, 1), await seal(voting, voter, 1)];
      expect(a[0]).to.not.equal(b[0]);
      expect(a[2]).to.not.equal(b[2]);
    });

    it('rejects a missing, forged, borrowed, altered or expired permit', async () => {
      const { voting, server, owner, voter, voter2 } = await loadFixture(activeFixture);
      const bad = 'Invalid voting permit';
      const later = (await time.latest()) + 600;
      const good = await signPermit(voting, server, voter);
      const sealed = await seal(voting, voter, 1);
      const cast = (...permit) => voting.connect(voter).vote(1, ...sealed, ...permit);

      await expect(cast(later, '0x')).to.be.revertedWith(bad);
      await expect(cast(later, '0x' + '00'.repeat(65))).to.be.revertedWith(bad);
      await expect(cast(...(await signPermit(voting, owner, voter)))).to.be.revertedWith(bad);
      await expect(cast(...(await signPermit(voting, server, voter2)))).to.be.revertedWith(bad);
      await expect(cast(...(await signPermit(voting, server, voter, { electionId: 2 })))).to.be.revertedWith(bad);
      await expect(cast(good[0] + 1, good[1])).to.be.revertedWith(bad);

      await time.increaseTo(good[0] + 1);
      await expect(cast(...good)).to.be.revertedWith('Voting permit expired');
    });

    it('rejects unregistered wallets and malformed votes', async () => {
      const ctx = await loadFixture(activeFixture);
      const { voting, server, voter, stranger } = ctx;
      await expect(castVote(ctx, stranger, 1)).to.be.revertedWith('Not registered');

      const [x, parity, choice] = await seal(voting, voter, 1);
      const permit = await signPermit(voting, server, voter);
      // x = 5 is not the x coordinate of any point on the curve
      for (const sealed of [[0, parity, choice], [5, parity, choice], [x, 2, choice], [ethers.MaxUint256, 0, choice]]) {
        await expect(voting.connect(voter).vote(1, ...sealed, ...permit)).to.be.revertedWith('Invalid encrypted vote');
      }
    });
  });

  describe('vote keys', () => {
    it('are the same every time the same account signs, and differ by account, role and election', async () => {
      const { owner, verifier } = await loadFixture(deployFixture);
      const { ADMIN, VERIFIER } = crypto.KEY_ROLES;
      const first = await keyOf(owner, ADMIN);
      expect((await keyOf(owner, ADMIN)).secret).to.equal(first.secret);
      const others = [await keyOf(verifier, ADMIN), await keyOf(owner, VERIFIER), await keyOf(owner, ADMIN, ethers.id('x'))];
      for (const other of others) expect(other.secret).to.not.equal(first.secret);
    });

    it('are refused from a wallet that does not sign like a normal account', async () => {
      const { owner, voter } = await loadFixture(deployFixture);
      await expect(
        crypto.requestElectionKey(walletOf(voter), owner.address, CODE, crypto.KEY_ROLES.ADMIN)
      ).to.be.rejectedWith('normal MetaMask account');
      await expect(
        crypto.requestElectionKey({ request: async () => '0x1234' }, owner.address, CODE, crypto.KEY_ROLES.ADMIN)
      ).to.be.rejectedWith('normal MetaMask account');
    });

    it('of a verifier are required to start, and a removed verifier does not count', async () => {
      const { voting, owner, verifier, voter, verifierKey, start } = await loadFixture(deployFixture);
      const missing = 'A verifier must register before the election can start';
      await time.increaseTo(start);
      await expect(voting.connect(owner).startElection(1)).to.be.revertedWith(missing);
      await voting.assignRegistrationVerifier(1, verifier.address, verifierKey.publicKey);
      await voting.connect(owner).removeRegistrationVerifier(1, verifier.address);
      await expect(voting.connect(owner).startElection(1)).to.be.revertedWith(missing);

      const second = await keyOf(voter);
      await voting.assignRegistrationVerifier(1, voter.address, second.publicKey);
      await voting.connect(owner).startElection(1);
      const keys = await voting.getVoteKeys(1);
      expect(keys.keyHolder).to.equal(voter.address);
      expect(keys.verifierKey.x).to.equal(second.publicKey.x);
    });

    it('cannot belong to one person twice', async () => {
      const { voting, owner, adminKey } = await loadFixture(deployFixture);
      await expect(voting.assignRegistrationVerifier(1, owner.address, adminKey.publicKey)).to.be.revertedWith(
        'Verifier must not be the election super admin'
      );
    });

    it('of a verifier cannot be swapped before the start, or be the same as the administrator key', async () => {
      const { voting, server, owner, verifier, verifierKey, stranger, adminKey } = await loadFixture(deployFixture);
      await expect(voting.assignRegistrationVerifier(1, verifier.address, adminKey.publicKey)).to.be.revertedWith(
        'Verifier must have a different key'
      );
      await voting.assignRegistrationVerifier(1, verifier.address, verifierKey.publicKey);
      const other = await keyOf(stranger);
      for (const signer of [server, owner]) {
        await expect(
          voting.connect(signer).assignRegistrationVerifier(1, verifier.address, other.publicKey)
        ).to.be.revertedWith('This verifier already has another key');
      }

      // A removed verifier can come back with the same key
      await voting.connect(owner).removeRegistrationVerifier(1, verifier.address);
      await voting.assignRegistrationVerifier(1, verifier.address, verifierKey.publicKey);
      expect(await voting.registrationVerifiers(1, verifier.address)).to.equal(true);
      expect((await voting.verifierKeys(1, verifier.address)).x).to.equal(verifierKey.publicKey.x);
    });

    it('cannot be replaced or removed after the election starts', async () => {
      const { voting, owner, verifier, stranger } = await loadFixture(activeFixture);
      const other = await keyOf(stranger);
      await expect(voting.assignRegistrationVerifier(1, verifier.address, other.publicKey)).to.be.revertedWith(
        "This verifier's key is in use"
      );
      await expect(voting.connect(owner).removeRegistrationVerifier(1, verifier.address)).to.be.revertedWith(
        "This verifier's key is needed to open the results"
      );
      await voting.assignRegistrationVerifier(1, stranger.address, other.publicKey);
      expect((await voting.getVoteKeys(1)).keyHolder).to.equal(verifier.address);
    });
  });

  describe('opening the results', () => {
    async function endedFixture() {
      const ctx = await activeFixture();
      await castVote(ctx, ctx.voter, 2);
      await castVote(ctx, ctx.voter2, 2);
      await ctx.voting.connect(ctx.owner).endElection(1);
      return ctx;
    }

    it('counts the votes after both keys are released, in any order', async () => {
      for (const order of [['adminKey', 'verifierKey'], ['verifierKey', 'adminKey']]) {
        const ctx = await loadFixture(endedFixture);
        const { voting } = ctx;
        await expect(voting.openVotes(1, 100)).to.be.revertedWith('Both keys must be released first');
        await voting.releaseKey(1, ctx[order[0]].secret);
        await expect(voting.openVotes(1, 100)).to.be.revertedWith('Both keys must be released first');
        await voting.releaseKey(1, ctx[order[1]].secret);
        await expect(voting.openVotes(1, 100)).to.emit(voting, 'ResultsOpened').withArgs(1, 2, 0);

        expect((await voting.getCandidate(1, 1)).voteCount).to.equal(0);
        expect((await voting.getCandidate(1, 2)).voteCount).to.equal(2);
        expect(await voting.getWinner(1)).to.equal('Bikash');
        await expect(voting.openVotes(1, 100)).to.be.revertedWith('Results already open');
      }
    });

    it('accepts the keys that MetaMask creates again after the election', async () => {
      const { voting, owner, verifier, voter } = await loadFixture(endedFixture);
      const keys = await voting.getVoteKeys(1);
      const { ADMIN, VERIFIER } = crypto.KEY_ROLES;
      const recover = (signer, role, key) =>
        crypto.recoverElectionKey(walletOf(signer), signer.address, keys.electionCode, role, key);

      await expect(recover(voter, VERIFIER, keys.verifierKey)).to.be.rejectedWith('Wrong MetaMask account');
      await voting.releaseKey(1, await recover(owner, ADMIN, keys.adminKey));
      await voting.releaseKey(1, await recover(verifier, VERIFIER, keys.verifierKey));
      await voting.openVotes(1, 100);
      expect((await voting.getCandidate(1, 2)).voteCount).to.equal(2);
    });

    it('refuses keys before the end, wrong keys and repeated keys', async () => {
      const active = await loadFixture(activeFixture);
      await expect(active.voting.releaseKey(1, active.adminKey.secret)).to.be.revertedWith('Election still active');

      const { voting, stranger, adminKey } = await loadFixture(endedFixture);
      for (const secret of [0, 1, ethers.MaxUint256, (await keyOf(stranger)).secret]) {
        await expect(voting.releaseKey(1, secret)).to.be.revertedWith('Wrong key for this election');
      }
      await voting.releaseKey(1, adminKey.secret);
      await expect(voting.releaseKey(1, adminKey.secret)).to.be.revertedWith('Key already released');
    });

    it('cannot be done before the election starts', async () => {
      const { voting, adminKey } = await loadFixture(deployFixture);
      await expect(voting.releaseKey(1, adminKey.secret)).to.be.revertedWith('Election not started');
    });

    it('works in several steps, and without any votes', async () => {
      const ctx = await loadFixture(endedFixture);
      await ctx.voting.releaseKey(1, ctx.adminKey.secret);
      await ctx.voting.releaseKey(1, ctx.verifierKey.secret);
      await ctx.voting.openVotes(1, 1);
      expect((await ctx.voting.getOpeningStatus(1)).resultsOpen).to.equal(false);
      await expect(ctx.voting.getWinner(1)).to.be.revertedWith('Results are not open yet');
      await ctx.voting.openVotes(1, 1);
      expect((await ctx.voting.getOpeningStatus(1)).resultsOpen).to.equal(true);
      expect((await ctx.voting.getCandidate(1, 2)).voteCount).to.equal(2);

      const empty = await loadFixture(activeFixture);
      await empty.voting.connect(empty.owner).endElection(1);
      await empty.voting.releaseKey(1, empty.adminKey.secret);
      await empty.voting.releaseKey(1, empty.verifierKey.secret);
      await expect(empty.voting.openVotes(1, 100)).to.emit(empty.voting, 'ResultsOpened').withArgs(1, 0, 0);
      expect(await empty.voting.getWinner(1)).to.equal('');
    });

    it('does not count unknown candidates or a vote copied from another voter', async () => {
      const ctx = await loadFixture(activeFixture);
      const { voting, server, owner, voter, voter2 } = ctx;
      const stolen = await seal(voting, voter, 1);
      await castVote(ctx, voter, 3); // there are only 2 candidates
      await voting.connect(voter2).vote(1, ...stolen, ...(await signPermit(voting, server, voter2)));
      await voting.connect(owner).endElection(1);
      await voting.releaseKey(1, ctx.adminKey.secret);
      await voting.releaseKey(1, ctx.verifierKey.secret);
      await expect(voting.openVotes(1, 100)).to.emit(voting, 'ResultsOpened').withArgs(1, 2, 2);
      for (const candidate of await voting.getCandidates(1)) expect(candidate.voteCount).to.equal(0);
      expect(await voting.getWinner(1)).to.equal('');
    });

    it('names no winner in a tie, but a tie for second place does not matter', async () => {
      const count = async (choices) => {
        const ctx = await loadFixture(deployFixture);
        const { voting, owner, verifier, verifierKey, voter, voter2, stranger, start } = ctx;
        await voting.connect(owner).addCandidate(1, 'Chandra');
        await voting.assignRegistrationVerifier(1, verifier.address, verifierKey.publicKey);
        const voters = [voter, voter2, stranger, verifier];
        for (const v of voters) await voting.authorizeVoter(1, v.address);
        await time.increaseTo(start);
        await voting.connect(owner).startElection(1);
        for (const [i, choice] of choices.entries()) await castVote(ctx, voters[i], choice);
        await voting.connect(owner).endElection(1);
        await voting.releaseKey(1, ctx.adminKey.secret);
        await voting.releaseKey(1, verifierKey.secret);
        await voting.openVotes(1, 100);
        return voting.getWinner(1);
      };
      expect(await count([1, 2])).to.equal('');
      expect(await count([2, 3])).to.equal('');
      expect(await count([1, 2, 3])).to.equal('');
      expect(await count([1, 2, 3, 3])).to.equal('Chandra');
      expect(await count([1, 1, 2, 3])).to.equal('Asha');
    });

    it('opens 100 votes in one transaction', async () => {
      const ctx = await loadFixture(activeFixture);
      const { voting, server, owner } = ctx;
      for (let i = 0; i < 100; i++) {
        const voter = ethers.Wallet.createRandom().connect(ethers.provider);
        await server.sendTransaction({ to: voter.address, value: ethers.parseEther('0.01') });
        await voting.authorizeVoter(1, voter.address);
        await castVote(ctx, voter, 1 + (i % 2));
      }
      await voting.connect(owner).endElection(1);
      await voting.releaseKey(1, ctx.adminKey.secret);
      await voting.releaseKey(1, ctx.verifierKey.secret);
      const receipt = await (await voting.openVotes(1, 100)).wait();
      expect(receipt.gasUsed).to.be.lessThan(10_000_000n);
      expect((await voting.getCandidate(1, 1)).voteCount).to.equal(50);
      expect((await voting.getCandidate(1, 2)).voteCount).to.equal(50);
    });

    it('blocks votes after the election ends', async () => {
      const ctx = await loadFixture(activeFixture);
      await ctx.voting.connect(ctx.owner).endElection(1);
      await expect(castVote(ctx, ctx.voter2, 1)).to.be.revertedWith('Election not active');
    });
  });
});
