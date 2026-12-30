import React, { useEffect, useState } from 'react';
import API from '../api/api';
import { useParams, useNavigate } from 'react-router-dom';
import { useVoting } from '../context/VotingContext';
import CandidateCard from './CandidateCard';
import {
  Wallet, RefreshCw, AlertTriangle, ServerCrash,
  Trophy, UserCheck, UserRound, Building2, Mail, Phone, ShieldCheck, HelpCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ROUTES } from '../constants';
import { getAssetUrl } from '../utils/assetUrl';

const getPhoneHref = (phone) => `tel:${String(phone || '').replace(/[^\d+]/g, '')}`;

const AdminContactPanel = ({ contacts }) => {
  const adminContacts = Array.isArray(contacts) ? contacts : [];
  if (adminContacts.length === 0) return null;

  return (
    <div
      className="p-5 rounded-2xl border text-left shadow-sm transition-all"
      style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }}
    >
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-black/5 dark:border-white/10">
        <UserCheck className="w-4 h-4 text-purple-600" />
        <h3 className="text-xs font-bold uppercase tracking-wider opacity-70" style={{ color: 'var(--text-color)' }}>
          Election Administrator Contact
        </h3>
      </div>

      <div className="space-y-4">
        {adminContacts.map((admin, index) => (
          <div
            key={admin._id || admin.email || index}
            className={`flex items-start gap-3 ${index > 0 ? 'pt-3 border-t border-black/5 dark:border-white/10' : ''}`}
          >
            <div className="w-9 h-9 rounded-full bg-purple-100 dark:bg-purple-950 flex items-center justify-center flex-shrink-0">
              <UserRound className="w-4 h-4 text-purple-700 dark:text-purple-300" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-sm truncate" style={{ color: 'var(--text-color)' }}>
                {admin.name || 'Election Administrator'}
              </p>
              {admin.organizationName && (
                <p className="text-xs opacity-75 font-medium flex items-center gap-1 mt-0.5" style={{ color: 'var(--text-color)' }}>
                  <Building2 className="w-3.5 h-3.5 text-purple-500 flex-shrink-0" /> {admin.organizationName}
                </p>
              )}
              <div className="mt-2 space-y-1 text-xs">
                {admin.email && (
                  <a
                    href={`mailto:${admin.email}`}
                    className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                  >
                    <Mail className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="break-all">{admin.email}</span>
                  </a>
                )}
                {admin.phone ? (
                  <a
                    href={getPhoneHref(admin.phone)}
                    className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                  >
                    <Phone className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>{admin.phone}</span>
                  </a>
                ) : (
                  <div className="flex items-center gap-2 opacity-50" style={{ color: 'var(--text-color)' }}>
                    <Phone className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>Phone not provided</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const VerifierContactPanel = ({ contacts }) => {
  const verifierContacts = Array.isArray(contacts) ? contacts : [];
  if (verifierContacts.length === 0) return null;

  return (
    <div
      className="p-5 rounded-2xl border text-left shadow-sm transition-all"
      style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }}
    >
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-black/5 dark:border-white/10">
        <ShieldCheck className="w-4 h-4 text-indigo-600" />
        <h3 className="text-xs font-bold uppercase tracking-wider opacity-70" style={{ color: 'var(--text-color)' }}>
          Registration Verifier Contact
        </h3>
      </div>

      <div className="space-y-4">
        {verifierContacts.map((verifier, index) => (
          <div
            key={verifier._id || verifier.email || index}
            className={`flex items-start gap-3 ${index > 0 ? 'pt-3 border-t border-black/5 dark:border-white/10' : ''}`}
          >
            <div className="w-9 h-9 rounded-full bg-indigo-100 dark:bg-indigo-950 flex items-center justify-center flex-shrink-0">
              <UserRound className="w-4 h-4 text-indigo-700 dark:text-indigo-300" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-sm truncate" style={{ color: 'var(--text-color)' }}>
                {verifier.name || 'Registration Verifier'}
              </p>
              <div className="mt-2 space-y-1 text-xs">
                {verifier.email && (
                  <a
                    href={`mailto:${verifier.email}`}
                    className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                  >
                    <Mail className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="break-all">{verifier.email}</span>
                  </a>
                )}
                {verifier.phone ? (
                  <a
                    href={getPhoneHref(verifier.phone)}
                    className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                  >
                    <Phone className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>{verifier.phone}</span>
                  </a>
                ) : (
                  <div className="flex items-center gap-2 opacity-50" style={{ color: 'var(--text-color)' }}>
                    <Phone className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>Phone not provided</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const VotingDashboard = () => {
  const { electionId: routeElectionId } = useParams();
  const electionId = Number(routeElectionId || 1);
  const navigate = useNavigate();

  const {
    currentAccount,
    connectWallet,
    candidates,
    electionStatus,
    loadInitialData,
    isLoading,
    networkOk,
    networkError,
    contractFound,
    REQUIRED_CHAIN_ID,
    RPC_URL,
    winner,
    resultsOpen,
    vote,
  } = useVoting();
  const { user } = useAuth();

  // Election metadata (title, description)
  const [electionInfo, setElectionInfo] = useState(null);
  useEffect(() => {
    API.get(`/elections/${electionId}`)
      .then(res => setElectionInfo(res.data))
      .catch(() => setElectionInfo(null));
  }, [electionId]);

  // Reload election-specific data when electionId or wallet changes
  useEffect(() => {
    if (currentAccount) {
      loadInitialData(currentAccount, electionId);
    }
  }, [currentAccount, electionId]);

  // Derive organization name from admin contacts on the user session
  const orgName = (() => {
    const contacts = user?.adminContacts;
    if (Array.isArray(contacts) && contacts.length > 0) return contacts[0].organizationName || null;
    return null;
  })();

  const electionEnded = electionStatus.started && !electionStatus.active;
  const totalVotes = candidates.reduce((sum, c) => sum + Number(c.voteCount), 0);
  const sortedCandidates = [...candidates].sort((a, b) => Number(b.voteCount) - Number(a.voteCount));

  return (
    <div className="min-h-screen flex flex-col transition-colors duration-300" style={{ backgroundColor: 'var(--bg-color)' }}>

      {/* Network Error Banner */}
      {currentAccount && !networkOk && (
        <div className="bg-red-600 text-white px-6 py-3 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 mt-0.5 flex-shrink-0" />
          <div className="text-sm">
            <span className="font-semibold">Wrong Network — </span>
            {networkError}
            <div className="mt-1 font-mono text-red-100 text-xs">
              MetaMask → Settings → Networks → Add Network →
              RPC: <strong>{RPC_URL}</strong> | Chain ID: <strong>{REQUIRED_CHAIN_ID}</strong>
            </div>
          </div>
        </div>
      )}

      {/* Contract Not Found Banner */}
      {currentAccount && networkOk && !contractFound && (
        <div className="bg-orange-500 text-white px-6 py-3 flex items-start gap-3">
          <ServerCrash className="w-5 h-5 mt-0.5 flex-shrink-0" />
          <div className="text-sm">
            <span className="font-semibold">Contract Not Deployed — </span>
            No contract found at the configured address. Run:
            <code className="ml-2 bg-orange-700 px-2 py-0.5 rounded text-xs">
               npx hardhat run scripts/deploy.js --network localhost
            </code>
          </div>
        </div>
      )}

      {/* Main */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 lg:p-8">

        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
          <div>
            <h1 className="text-3xl font-bold mb-1" style={{ color: 'var(--text-color)' }}>
              {electionInfo?.title || `Election #${electionId}`}
            </h1>
            {orgName && (
              <p className="text-sm font-semibold opacity-80 flex items-center gap-1.5 mb-0.5" style={{ color: 'var(--text-color)' }}>
                <Building2 className="w-4 h-4 text-indigo-500" />
                {orgName}
              </p>
            )}
            <p className="opacity-60 text-sm" style={{ color: 'var(--text-color)' }}>
              Your vote is encrypted and can't be changed. Nobody can see your choice until the results are opened.
              After that, it can be linked to your wallet address, so it is not anonymous.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`px-4 py-2 rounded-lg text-sm font-bold border flex items-center gap-2
                ${!electionStatus.started
                  ? 'bg-gray-100 text-gray-600 border-gray-200'
                  : electionStatus.active
                    ? 'bg-green-50 text-green-700 border-green-200'
                    : 'bg-red-50 text-red-700 border-red-200'}`}
            >
              <div
                className={`w-2 h-2 rounded-full ${!electionStatus.started ? 'bg-gray-400' : electionStatus.active ? 'bg-green-600 animate-pulse' : 'bg-red-600'}`}
              />
              {!electionStatus.started
                ? 'ELECTION NOT STARTED'
                : electionStatus.active
                  ? 'VOTING LIVE'
                  : 'ELECTION CLOSED'}
            </div>

            <button
              onClick={() => loadInitialData(currentAccount, electionId)}
              disabled={isLoading}
              title="Refresh Results"
              className="p-2 opacity-70 hover:opacity-100 rounded-lg transition-colors border shadow-sm"
              style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
            >
              <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Voting & Results Content */}
        {!currentAccount ? (
          <div
            className="flex flex-col items-center justify-center p-12 rounded-2xl border border-dashed transition-colors"
            style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }}
          >
            <Wallet className="w-12 h-12 mb-4 opacity-50" style={{ color: 'var(--text-color)' }} />
            <h3 className="text-lg font-semibold mb-2" style={{ color: 'var(--text-color)' }}>Wallet Required</h3>
            <p className="text-center max-w-md mb-6 opacity-70" style={{ color: 'var(--text-color)' }}>
              Connect your MetaMask wallet to view candidates and cast your vote.
            </p>
            <button
              onClick={connectWallet}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-medium transition-colors"
            >
              Connect MetaMask
            </button>
          </div>

        ) : electionEnded && !resultsOpen ? (
          <div
            className="text-center p-12 rounded-2xl border transition-colors"
            style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)', color: 'var(--text-color)' }}
          >
            <h2 className="text-xl font-bold mb-2">Voting has ended</h2>
            <p className="opacity-70">The results will be shown after the administrator and the verifier open them.</p>
          </div>

        ) : electionEnded ? (
          /* ELECTION RESULTS VIEW */
          <div className="space-y-6">
            {/* Results Header */}
            <div className="bg-gradient-to-br from-indigo-600 to-purple-700 rounded-2xl p-8 text-white shadow-xl flex items-center justify-between">
              <div>
                <h2 className="text-3xl font-bold mb-2">Election Results</h2>
                <p className="opacity-90">The election has concluded. Here are the final results.</p>
                <p className="text-indigo-200 text-sm mt-1">Total votes cast: <strong className="text-white">{totalVotes}</strong></p>
              </div>
              <Trophy className="w-16 h-16 opacity-40 hidden sm:block" />
            </div>

            {winner === '' && (
              <div
                className="rounded-2xl border p-6 mb-8 text-center font-bold"
                style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)', color: 'var(--text-color)' }}
              >
                {totalVotes === 0
                  ? 'No valid votes were cast, so there is no winner.'
                  : 'There is no winner because of a tie. The organization will decide what happens next.'}
              </div>
            )}

            {/* Winner Banner */}
            {winner && (
              <div className="bg-yellow-50 border-2 border-yellow-300 p-6 rounded-2xl flex items-center gap-5 shadow-md">
                <div className="bg-yellow-400 p-4 rounded-full shadow-inner">
                  <Trophy className="w-8 h-8 text-yellow-900" />
                </div>
                <div>
                  <p className="text-xs font-bold text-yellow-700 uppercase tracking-widest mb-1">🎉 Winner</p>
                  <p className="text-3xl font-extrabold text-yellow-900">{winner}</p>
                </div>
              </div>
            )}

            {/* Ranked Results List */}
            <div className="rounded-2xl border shadow-sm overflow-hidden" style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }}>
              <div className="p-5 border-b font-bold text-sm uppercase tracking-widest opacity-60" style={{ borderColor: 'var(--border-color)', color: 'var(--text-color)' }}>
                Candidate Rankings
              </div>
              <div className="p-6 space-y-4">
                {sortedCandidates.map((c) => {
                  // Candidates with the same number of votes share the same rank
                  const index = sortedCandidates.findIndex((other) => Number(other.voteCount) === Number(c.voteCount));
                  const pct = totalVotes > 0 ? (Number(c.voteCount) / totalVotes) * 100 : 0;
                  const isTop = Boolean(winner) && index === 0;
                  const barColors = ['bg-yellow-400', 'bg-slate-400', 'bg-orange-400', 'bg-blue-400', 'bg-purple-400'];
                  const rankColors = ['text-yellow-500', 'text-gray-400', 'text-orange-400'];
                  return (
                    <div
                      key={c.id}
                      className={`p-4 rounded-xl transition-all ${isTop ? 'border-2 border-yellow-200 bg-yellow-50/60' : ''}`}
                      style={isTop ? {} : { backgroundColor: 'var(--bg-color)' }}
                    >
                      <div className="flex items-center gap-3 mb-2">
                        <span className={`text-xl font-black min-w-[2rem] ${rankColors[index] ?? 'text-gray-300'}`}>
                          #{index + 1}
                        </span>
                        {c.photoPath ? (
                          <img
                            src={getAssetUrl(c.photoPath)}
                            alt={c.name}
                            className="w-10 h-10 rounded-full object-cover border border-gray-200"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center text-xs font-bold text-gray-600">
                            {c.name.charAt(0)}
                          </div>
                        )}
                        <div className="flex-1">
                          <div className="font-semibold text-base flex items-center gap-2" style={{ color: 'var(--text-color)' }}>
                            {c.name}
                            {isTop && <Trophy className="w-4 h-4 text-yellow-500" />}
                          </div>
                          <div className="text-xs text-blue-600 font-medium">
                            {c.party || 'Independent'}
                          </div>
                        </div>
                        <span className="font-bold text-lg" style={{ color: 'var(--text-color)' }}>{c.voteCount}</span>
                        <span className="text-sm font-semibold w-12 text-right opacity-60" style={{ color: 'var(--text-color)' }}>
                          {Math.round(pct)}%
                        </span>
                      </div>
                      <div className="w-full h-3 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--border-color)' }}>
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${barColors[index] ?? 'bg-blue-400'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                {sortedCandidates.length === 0 && (
                  <p className="text-center py-8 opacity-50" style={{ color: 'var(--text-color)' }}>No candidates in this election.</p>
                )}
              </div>
            </div>
          </div>

        ) : candidates.length === 0 ? (
          <div
            className="text-center p-12 rounded-2xl border transition-colors"
            style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }}
          >
            <p className="opacity-70" style={{ color: 'var(--text-color)' }}>No candidates found for this election.</p>
          </div>

        ) : (
          /* LIVE VOTING GRID */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {candidates.map((candidate) => (
              <CandidateCard
                key={candidate.id}
                candidate={candidate}
                onVote={() => vote(electionId, candidate.id)}
              />
            ))}
          </div>
        )}

        {/* Responsible Personnel Contacts Footer */}
        <div className="mt-14 pt-8 border-t space-y-6" style={{ borderColor: 'var(--border-color)' }}>
          <div className="text-center sm:text-left">
            <h2 className="text-base font-extrabold flex items-center justify-center sm:justify-start gap-2" style={{ color: 'var(--text-color)' }}>
              <HelpCircle className="w-5 h-5 text-indigo-600" /> Need Help or Support?
            </h2>
            <p className="text-xs opacity-75 mt-0.5" style={{ color: 'var(--text-color)' }}>
              Contact the responsible election personnel below if you experience issues with your registration or voting.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <AdminContactPanel contacts={user?.adminContacts} />
            <VerifierContactPanel contacts={user?.verifierContacts} />
          </div>
        </div>
      </main>
    </div>
  );
};

export default VotingDashboard;

