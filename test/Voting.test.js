const { expect } = require('chai');
const { ethers } = require('hardhat');
const { loadFixture, time } = require('@nomicfoundation/hardhat-network-helpers');

const DAY = 24 * 60 * 60;

describe('Voting', () => {
  // `server` deploys the contract, like the backend key. `owner` is a different wallet.
  async function deployFixture() {
    const [server, owner, verifier, voter, voter2, stranger] = await ethers.getSigners();
    const voting = await (await ethers.getContractFactory('Voting')).deploy();
    const start = (await time.latest()) + DAY;
    const end = start + DAY;
    await voting.connect(owner).createElection('Board election', start, end);
    await voting.connect(owner).addCandidate(1, 'Asha');
    await voting.connect(owner).addCandidate(1, 'Bikash');
    return { voting, server, owner, verifier, voter, voter2, stranger, start, end };
  }

  async function activeFixture() {
    const ctx = await deployFixture();
    await ctx.voting.authorizeVoter(1, ctx.voter.address);
    await ctx.voting.authorizeVoter(1, ctx.voter2.address);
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

  describe('creating an election', () => {
    it('stores the voting period and the creator', async () => {
      const { voting, owner, start, end } = await loadFixture(deployFixture);
      const election = await voting.elections(1);
      expect(election.superAdmin).to.equal(owner.address);
      expect(election.votingStart).to.equal(start);
      expect(election.votingEnd).to.equal(end);
    });

    it('rejects an empty title and invalid periods', async () => {
      const { voting, start, end } = await loadFixture(deployFixture);
      await expect(voting.createElection('', start, end)).to.be.revertedWith('Empty title');
      await expect(voting.createElection('X', end, start)).to.be.revertedWith('Invalid voting period');
      await expect(voting.createElection('X', 1, 2)).to.be.revertedWith('Voting period already over');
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
      const { voting, server, owner, verifier, voter, voter2, stranger } = await loadFixture(deployFixture);
      await voting.connect(server).assignRegistrationVerifier(1, verifier.address);
      await voting.connect(server).authorizeVoter(1, voter.address);
      await voting.connect(owner).authorizeVoter(1, voter2.address);
      await voting.connect(verifier).authorizeVoter(1, stranger.address);
      expect(await voting.registeredVoters(1, voter.address)).to.equal(true);
    });

    it('is refused for strangers and removed verifiers', async () => {
      const { voting, server, owner, verifier, voter, stranger } = await loadFixture(deployFixture);
      const message = 'Only super admin or registration verifier allowed';
      await expect(voting.connect(stranger).authorizeVoter(1, voter.address)).to.be.revertedWith(message);
      await expect(voting.connect(stranger).assignRegistrationVerifier(1, stranger.address)).to.be.revertedWith(
        'Only election super admin allowed'
      );
      await voting.connect(server).assignRegistrationVerifier(1, verifier.address);
      await voting.connect(owner).removeRegistrationVerifier(1, verifier.address);
      await expect(voting.connect(verifier).authorizeVoter(1, voter.address)).to.be.revertedWith(message);
    });

    it('can be revoked, and a revoked voter cannot vote', async () => {
      const { voting, server, owner, voter, stranger, start } = await loadFixture(deployFixture);
      await voting.authorizeVoter(1, voter.address);
      await expect(voting.connect(stranger).revokeVoter(1, voter.address)).to.be.reverted;
      await expect(voting.revokeVoter(1, voter.address)).to.emit(voting, 'VoterRevoked').withArgs(1, voter.address);
      await expect(voting.revokeVoter(1, voter.address)).to.be.revertedWith('Not registered');
      await time.increaseTo(start);
      await voting.connect(owner).startElection(1);
      await expect(voting.connect(voter).vote(1, 1, ...(await signPermit(voting, server, voter)))).to.be.revertedWith(
        'Not registered'
      );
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
      await expect(voting.connect(voter).vote(1, 1, ...(await signPermit(voting, server, voter)))).to.be.revertedWith(
        'Voting period is over'
      );
    });
  });

  describe('voting', () => {
    it('counts a vote with a valid permit, once', async () => {
      const { voting, server, voter } = await loadFixture(activeFixture);
      const permit = await signPermit(voting, server, voter);
      await expect(voting.connect(voter).vote(1, 2, ...permit)).to.emit(voting, 'VoteCast');
      expect((await voting.getCandidate(1, 2)).voteCount).to.equal(1);
      await expect(voting.connect(voter).vote(1, 2, ...permit)).to.be.revertedWith('Already voted');
    });

    it('rejects a missing, forged, borrowed, altered or expired permit', async () => {
      const { voting, server, owner, voter, voter2 } = await loadFixture(activeFixture);
      const bad = 'Invalid voting permit';
      const later = (await time.latest()) + 600;
      const good = await signPermit(voting, server, voter);
      const cast = (...permit) => voting.connect(voter).vote(1, 1, ...permit);

      await expect(cast(later, '0x')).to.be.revertedWith(bad);
      await expect(cast(later, '0x' + '00'.repeat(65))).to.be.revertedWith(bad);
      await expect(cast(...(await signPermit(voting, owner, voter)))).to.be.revertedWith(bad);
      await expect(cast(...(await signPermit(voting, server, voter2)))).to.be.revertedWith(bad);
      await expect(cast(...(await signPermit(voting, server, voter, { electionId: 2 })))).to.be.revertedWith(bad);
      await expect(cast(good[0] + 1, good[1])).to.be.revertedWith(bad);

      await time.increaseTo(good[0] + 1);
      await expect(cast(...good)).to.be.revertedWith('Voting permit expired');
    });

    it('rejects unregistered wallets and unknown candidates', async () => {
      const { voting, server, voter, stranger } = await loadFixture(activeFixture);
      await expect(
        voting.connect(stranger).vote(1, 1, ...(await signPermit(voting, server, stranger)))
      ).to.be.revertedWith('Not registered');
      await expect(voting.connect(voter).vote(1, 3, ...(await signPermit(voting, server, voter)))).to.be.revertedWith(
        'Invalid candidate'
      );
    });

    it('ends with the correct winner and no further votes', async () => {
      const { voting, server, owner, voter, voter2 } = await loadFixture(activeFixture);
      await voting.connect(voter).vote(1, 2, ...(await signPermit(voting, server, voter)));
      await voting.connect(owner).endElection(1);
      expect(await voting.getWinner(1)).to.equal('Bikash');
      await expect(voting.connect(voter2).vote(1, 1, ...(await signPermit(voting, server, voter2)))).to.be.revertedWith(
        'Election not active'
      );
    });
  });
});
