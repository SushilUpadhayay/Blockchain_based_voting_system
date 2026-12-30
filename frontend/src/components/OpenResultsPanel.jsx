import React, { useState } from 'react';
import { CheckCircle2, Clock, LockKeyhole } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useVoting } from '../context/VotingContext';
import { KEY_ROLES } from '../utils/voteCrypto';

/** Shown after voting has ended, until the administrator and the verifier have both signed. */
const OpenResultsPanel = ({ electionId, opening, role, onOpened }) => {
  const { user } = useAuth();
  const { openResults } = useVoting();
  const [busy, setBusy] = useState(false);

  const { adminReleased, verifierReleased, keyHolder } = opening;
  const isAdmin = role === KEY_ROLES.ADMIN;
  const holdsKey = isAdmin || user?.walletAddress?.toLowerCase() === keyHolder;
  const signed = isAdmin ? adminReleased : verifierReleased;
  // Both have signed but the count was interrupted, for example by a server restart
  const canFinish = adminReleased && verifierReleased;

  const handleClick = async () => {
    setBusy(true);
    try {
      await openResults(electionId, role);
    } catch {
      // already shown as a message
    } finally {
      await onOpened();
      setBusy(false);
    }
  };

  const Step = ({ label, done }) => (
    <span className={`inline-flex items-center gap-1.5 font-bold ${done ? 'text-emerald-600' : 'text-amber-600'}`}>
      {done ? <CheckCircle2 className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
      {label}: {done ? 'signed' : 'not signed yet'}
    </span>
  );

  return (
    <div className="mb-8 rounded-2xl bg-amber-500/10 border border-amber-500/30 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <div className="p-3 bg-amber-500 text-white rounded-xl shadow-sm">
          <LockKeyhole className="w-6 h-6" />
        </div>
        <div>
          <h3 className="text-base font-extrabold text-amber-900 dark:text-amber-200">Voting has ended. The votes are still locked.</h3>
          <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
            The administrator and the verifier must both sign to open the results.
            {!holdsKey && ` The signature must come from the verifier with wallet ${keyHolder}.`}
          </p>
          <div className="flex flex-wrap gap-4 text-xs mt-2">
            <Step label="Administrator" done={adminReleased} />
            <Step label="Verifier" done={verifierReleased} />
          </div>
        </div>
      </div>
      {(canFinish || (holdsKey && !signed)) && (
        <button
          onClick={handleClick}
          disabled={busy}
          className="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-amber-500 hover:bg-amber-600 text-white shadow-lg transition-all whitespace-nowrap disabled:opacity-50"
        >
          {busy ? 'Opening…' : 'Open Results'}
        </button>
      )}
    </div>
  );
};

export default OpenResultsPanel;
