import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ShieldCheck, Trophy, Award } from 'lucide-react';
import API from '../api/api';
import OpenResultsPanel from '../components/OpenResultsPanel';
import { KEY_ROLES } from '../utils/voteCrypto';
import V2RegistrationsTab from '../components/V2RegistrationsTab';

const VerifierDashboard = () => {
  const { electionId } = useParams();
  const navigate = useNavigate();
  const [election, setElection] = useState(null);

  useEffect(() => {
    fetchElectionDetails();
  }, [electionId]);

  const fetchElectionDetails = async () => {
    try {
      const res = await API.get(`/elections/${electionId}`);
      if (res.data) {
        setElection(res.data);
      }
    } catch (err) {
      console.error('Failed to fetch election details:', err);
    }
  };

  const isEnded = ['ended', 'closed'].includes(election?.status);

  return (
    <div className="min-h-screen transition-colors duration-300 pb-16" style={{ backgroundColor: 'var(--bg-color)' }}>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">

        {/* Dashboard Title Card */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-1">
              <ShieldCheck className="w-4 h-4" /> Registration Verifier Dashboard
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold" style={{ color: 'var(--text-color)' }}>
              {election?.title ? election.title : `Election #${electionId}`}
            </h1>
            <p className="text-sm opacity-70 mt-1" style={{ color: 'var(--text-color)' }}>
              Review voter registration applications matched against the official election roster.
            </p>
          </div>
        </div>

        {/* Election Ended Banner */}
        {isEnded && election.opening && !election.opening.resultsOpen && (
          <OpenResultsPanel
            electionId={electionId}
            opening={election.opening}
            role={KEY_ROLES.VERIFIER}
            onOpened={fetchElectionDetails}
          />
        )}
        {isEnded && election.opening?.resultsOpen && (
          <div className="mb-8 p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-amber-500 text-white rounded-xl shadow-sm">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-amber-900 dark:text-amber-200">
                  Election Concluded & Finalized
                </h3>
                <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                  Voting for this election has ended. The official results and candidate standings are finalized on-chain.
                </p>
              </div>
            </div>
            <button
              onClick={() => navigate(`/elections/${electionId}/results`)}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow transition-all whitespace-nowrap"
            >
              View Winner & Breakdown →
            </button>
          </div>
        )}

        {/* Voter Registration Review Interface */}
        <V2RegistrationsTab electionId={electionId} />
      </main>
    </div>
  );
};

export default VerifierDashboard;
