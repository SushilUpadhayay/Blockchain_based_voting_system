import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  CheckCircle, XCircle, AlertTriangle, Check, Search, CheckCheck,
  User, Mail, CreditCard, Building2, Calendar, MapPin, Ban,
  Users, UserCheck, UserX, ClipboardList, Clock, Send,
  Info, ChevronLeft, ChevronRight, ArrowUpDown, X,
  ShieldCheck, FileText, Fingerprint,
} from 'lucide-react';
import API from '../api/api';

/* ─────────────────────────────────────────────────────────────────
   HELPERS
───────────────────────────────────────────────────────────────── */
const fmt = (d) =>
  d ? new Date(d).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const TierBadge = ({ tier }) => {
  const map = {
    full_match:    { label: 'Full Match',    cls: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800', Icon: CheckCircle },
    partial_match: { label: 'Partial Match', cls: 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-800',     Icon: AlertTriangle },
    manual_review: { label: 'Manual Review', cls: 'bg-red-100 dark:bg-red-950 text-red-800 dark:text-red-200 border-red-300 dark:border-red-800',                 Icon: XCircle },
  };
  const cfg = map[tier];
  if (!cfg) return null;
  const { label, cls, Icon } = cfg;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${cls}`}>
      <Icon className="w-3 h-3" /> {label}
    </span>
  );
};

const StatusBadge = ({ status }) => {
  const map = {
    approved: { label: 'Approved', cls: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800', Icon: Check },
    rejected: { label: 'Rejected', cls: 'bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 border-red-300 dark:border-red-800',                         Icon: XCircle },
    blocked:  { label: 'Blocked',  cls: 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-400 dark:border-slate-700',               Icon: Ban },
    pending:  { label: 'Pending',  cls: 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800',               Icon: Clock },
  };
  const cfg = map[status] || map.pending;
  const { label, cls, Icon } = cfg;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${cls}`}>
      <Icon className="w-3 h-3" /> {label}
    </span>
  );
};

/* ─────────────────────────────────────────────────────────────────
   VOTER DETAILS MODAL
───────────────────────────────────────────────────────────────── */
const FIELD_META = [
  { key: 'citizenshipNumber', label: 'Citizenship No.', Icon: Fingerprint, strong: true },
  { key: 'fullName',          label: 'Full Name',       Icon: User,        strong: false },
  { key: 'employeeId',        label: 'Employee ID',     Icon: Building2,   strong: false },
  { key: 'dateOfBirth',       label: 'Date of Birth',   Icon: Calendar,    strong: false },
  { key: 'address',           label: 'Address',         Icon: MapPin,      strong: false },
];

const VoterDetailsModal = ({ voter, onClose, onApprove, onReject, onBlock, actionLoading }) => {
  if (!voter) return null;
  const details   = voter.matchDetails || {};
  const isApproved = voter.status === 'approved';
  const isRejected = voter.status === 'rejected';
  const isBlocked  = voter.status === 'blocked';
  const canAct     = !isApproved && !isRejected && !isBlocked;

  const matchScore = FIELD_META.reduce((acc, f) => {
    const info = details[f.key] || {};
    return acc + (info.matched ? 1 : 0);
  }, 0);
  const totalFields = FIELD_META.length;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 md:p-6" onClick={onClose}>
      <div
        className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl shadow-2xl border flex flex-col"
        style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between p-5 border-b rounded-t-2xl"
          style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow">
              <User className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-extrabold" style={{ color: 'var(--text-color)' }}>{voter.fullName}</h2>
              <p className="text-xs opacity-60 flex items-center gap-2" style={{ color: 'var(--text-color)' }}>
                <Mail className="w-3 h-3" /> {voter.email}
                &nbsp;·&nbsp;
                <Building2 className="w-3 h-3" /> {voter.employeeId || '—'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
            <X className="w-5 h-5 opacity-60" />
          </button>
        </div>

        <div className="p-5 space-y-5 flex-1">
          {/* Status + Tier Row */}
          <div className="flex flex-wrap gap-2 items-center">
            <TierBadge tier={voter.matchResult} />
            <StatusBadge status={voter.status} />
            {voter.failedAttemptCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 border-red-300 dark:border-red-800">
                ⚠ {voter.failedAttemptCount} Failed Attempt{voter.failedAttemptCount > 1 ? 's' : ''}
              </span>
            )}
            <span className="ml-auto text-xs opacity-50" style={{ color: 'var(--text-color)' }}>
              Field Match: {matchScore}/{totalFields}
            </span>
          </div>

          {/* Match Score Bar */}
          <div>
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  matchScore === totalFields ? 'bg-emerald-500'
                  : matchScore >= totalFields - 1 ? 'bg-amber-500'
                  : 'bg-red-500'
                }`}
                style={{ width: `${(matchScore / totalFields) * 100}%` }}
              />
            </div>
          </div>

          {/* Field-by-Field Comparison */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-widest opacity-50 mb-3" style={{ color: 'var(--text-color)' }}>
              Field Comparison
            </h3>
            <div className="space-y-2.5">
              {FIELD_META.map(({ key, label, Icon, strong }) => {
                const info      = details[key] || {};
                const isMatched = info.matched;
                return (
                  <div
                    key={key}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      isMatched
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50'
                        : 'bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="flex items-center gap-1.5 text-xs font-bold opacity-75" style={{ color: 'var(--text-color)' }}>
                        <Icon className="w-3.5 h-3.5" />
                        {label}
                        {strong && <span className="text-red-500 text-[10px]">(Strong)</span>}
                      </span>
                      {isMatched ? (
                        <span className="text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold flex items-center gap-1">
                          <Check className="w-3 h-3" /> MATCH
                        </span>
                      ) : (
                        <span className="text-red-600 dark:text-red-400 text-[10px] font-extrabold flex items-center gap-1">
                          <XCircle className="w-3 h-3" /> MISMATCH
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                      <div className="space-y-0.5">
                        <div className="text-[9px] uppercase tracking-widest opacity-40 font-bold" style={{ color: 'var(--text-color)' }}>Roster</div>
                        <div className="px-2 py-1 rounded-lg bg-white/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 truncate" style={{ color: 'var(--text-color)' }}>
                          {info.roster || <span className="opacity-40">—</span>}
                        </div>
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-[9px] uppercase tracking-widest opacity-40 font-bold" style={{ color: 'var(--text-color)' }}>Submitted</div>
                        <div className="px-2 py-1 rounded-lg bg-white/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 truncate" style={{ color: 'var(--text-color)' }}>
                          {info.submitted || <span className="opacity-40">—</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Rejection / Block Reason */}
          {(isRejected || isBlocked) && voter.rejectionReason && (
            <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50/40 dark:bg-red-950/20">
              <p className="text-xs font-bold text-red-700 dark:text-red-300 mb-1">
                {isBlocked ? 'Block Reason' : 'Rejection Reason'}
              </p>
              <p className="text-xs opacity-80 italic" style={{ color: 'var(--text-color)' }}>{voter.rejectionReason}</p>
            </div>
          )}

          {/* Wallet */}
          {voter.walletAddress && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-500 shrink-0" />
              <span className="text-[10px] font-mono opacity-70 break-all" style={{ color: 'var(--text-color)' }}>{voter.walletAddress}</span>
            </div>
          )}
        </div>

        {/* Modal Footer — Actions */}
        {canAct && (
          <div className="sticky bottom-0 z-10 flex items-center gap-2 p-5 pt-4 border-t rounded-b-2xl"
            style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }}>
            <button
              onClick={() => onApprove(voter)}
              disabled={actionLoading}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg transition-all disabled:opacity-50"
            >
              <Check className="w-4 h-4" /> Approve
            </button>
            <button
              onClick={() => onReject(voter)}
              disabled={actionLoading}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-extrabold bg-red-600 hover:bg-red-700 text-white shadow-lg transition-all disabled:opacity-50"
            >
              <XCircle className="w-4 h-4" /> Reject
            </button>
            <button
              onClick={() => onBlock(voter)}
              disabled={actionLoading}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-extrabold bg-slate-700 hover:bg-slate-800 text-white shadow-lg transition-all disabled:opacity-50"
            >
              <Ban className="w-4 h-4" /> Block
            </button>
          </div>
        )}
        {(isApproved || isRejected || isBlocked) && (
          <div className="px-5 py-4 border-t text-center" style={{ borderColor: 'var(--border-color)' }}>
            <StatusBadge status={voter.status} />
            <p className="text-[11px] opacity-50 mt-1" style={{ color: 'var(--text-color)' }}>This registration has already been actioned.</p>
          </div>
        )}
      </div>
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────
   REJECT / BLOCK / APPROVE WALLET MODALS
───────────────────────────────────────────────────────────────── */
const RejectModal = ({ modal, setModal, onConfirm, loading }) => {
  if (!modal.isOpen) return null;
  return (
    <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 space-y-4 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-red-100 dark:bg-red-950"><XCircle className="w-5 h-5 text-red-600" /></div>
          <div>
            <h3 className="text-base font-bold" style={{ color: 'var(--text-color)' }}>Reject Registration</h3>
            <p className="text-xs opacity-60" style={{ color: 'var(--text-color)' }}>{modal.voter?.fullName}</p>
          </div>
        </div>
        <textarea
          rows={3}
          value={modal.reason}
          onChange={(e) => setModal(m => ({ ...m, reason: e.target.value }))}
          placeholder="Provide a clear rejection reason…"
          className="w-full p-3 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-red-500"
          style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)', color: 'var(--text-color)' }}
        />
        <div className="flex justify-end gap-2">
          <button onClick={() => setModal({ isOpen: false, voter: null, reason: '' })}
            className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700" style={{ color: 'var(--text-color)' }}>
            Cancel
          </button>
          <button onClick={onConfirm} disabled={loading}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-red-600 text-white hover:bg-red-700 disabled:opacity-50">
            Confirm Rejection
          </button>
        </div>
      </div>
    </div>
  );
};

const BlockModal = ({ modal, setModal, onConfirm, loading }) => {
  if (!modal.isOpen) return null;
  return (
    <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl max-w-md w-full border border-slate-700 space-y-4 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-slate-800"><Ban className="w-5 h-5 text-white" /></div>
          <div>
            <h3 className="text-base font-bold" style={{ color: 'var(--text-color)' }}>Permanently Block Voter</h3>
            <p className="text-xs text-red-500 font-bold">This action cannot be undone.</p>
          </div>
        </div>
        <p className="text-xs opacity-70" style={{ color: 'var(--text-color)' }}>
          You are about to permanently block <strong>{modal.voter?.fullName}</strong> ({modal.voter?.email}).
        </p>
        <textarea
          rows={2}
          value={modal.reason}
          onChange={(e) => setModal(m => ({ ...m, reason: e.target.value }))}
          placeholder="Optional: reason for blocking…"
          className="w-full p-3 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-slate-600"
          style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)', color: 'var(--text-color)' }}
        />
        <div className="flex justify-end gap-2">
          <button onClick={() => setModal({ isOpen: false, voter: null, reason: '' })}
            className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700" style={{ color: 'var(--text-color)' }}>
            Cancel
          </button>
          <button onClick={onConfirm} disabled={loading}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-900 text-white disabled:opacity-50 flex items-center gap-2">
            <Ban className="w-3.5 h-3.5" /> Block Permanently
          </button>
        </div>
      </div>
    </div>
  );
};

const ApproveWalletModal = ({ modal, setModal, onConfirm, loading }) => {
  if (!modal.isOpen) return null;
  return (
    <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 space-y-4 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950"><Check className="w-5 h-5 text-emerald-600" /></div>
          <div>
            <h3 className="text-base font-bold" style={{ color: 'var(--text-color)' }}>Approve & Link Wallet</h3>
            <p className="text-xs opacity-60" style={{ color: 'var(--text-color)' }}>{modal.voter?.fullName}</p>
          </div>
        </div>
        <p className="text-xs opacity-70" style={{ color: 'var(--text-color)' }}>Enter the voter's MetaMask wallet address to authorize them on-chain.</p>
        <input
          type="text"
          placeholder="0x..."
          value={modal.walletAddress}
          onChange={(e) => setModal(m => ({ ...m, walletAddress: e.target.value }))}
          className="w-full p-3 rounded-xl border text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
          style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)', color: 'var(--text-color)' }}
        />
        <div className="flex justify-end gap-2">
          <button onClick={() => setModal({ isOpen: false, voter: null, walletAddress: '' })}
            className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700" style={{ color: 'var(--text-color)' }}>
            Cancel
          </button>
          <button onClick={() => onConfirm(modal.voter._id, modal.walletAddress)} disabled={loading || !modal.walletAddress}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50">
            Confirm On-Chain Approval
          </button>
        </div>
      </div>
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────
   STAT CARD
───────────────────────────────────────────────────────────────── */
const colorMap = {
  indigo:  { bg: 'bg-indigo-50 dark:bg-indigo-950/40',   border: 'border-indigo-200 dark:border-indigo-800',   icon: 'text-indigo-500',                          val: 'text-indigo-700 dark:text-indigo-200' },
  blue:    { bg: 'bg-blue-50 dark:bg-blue-950/40',       border: 'border-blue-200 dark:border-blue-800',       icon: 'text-blue-500',                            val: 'text-blue-700 dark:text-blue-200'     },
  amber:   { bg: 'bg-amber-50 dark:bg-amber-950/40',     border: 'border-amber-200 dark:border-amber-800',     icon: 'text-amber-500',                           val: 'text-amber-700 dark:text-amber-200'   },
  emerald: { bg: 'bg-emerald-50 dark:bg-emerald-950/40', border: 'border-emerald-200 dark:border-emerald-800', icon: 'text-emerald-500',                         val: 'text-emerald-700 dark:text-emerald-200'},
  red:     { bg: 'bg-red-50 dark:bg-red-950/40',         border: 'border-red-200 dark:border-red-800',         icon: 'text-red-500',                             val: 'text-red-700 dark:text-red-200'       },
  slate:   { bg: 'bg-slate-100 dark:bg-slate-800/50',    border: 'border-slate-200 dark:border-slate-700',     icon: 'text-slate-500 dark:text-slate-400',       val: 'text-slate-700 dark:text-slate-200'   },
};

const StatCard = ({ label, value, Icon, color }) => {
  const c = colorMap[color];
  return (
    <div className={`p-4 rounded-2xl border ${c.bg} ${c.border} flex flex-col items-center text-center gap-1.5 shadow-sm`}>
      <Icon className={`w-5 h-5 ${c.icon}`} />
      <span className={`text-2xl font-extrabold leading-none ${c.val}`}>{value}</span>
      <span className="text-[9px] font-bold uppercase tracking-wide opacity-55" style={{ color: 'var(--text-color)' }}>{label}</span>
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────
   MAIN COMPONENT
───────────────────────────────────────────────────────────────── */
const PAGE_SIZE = 50;

const V2RegistrationsTab = ({ electionId, onRefresh }) => {
  /* Section / tier state */
  const [activeSection,      setActiveSection]      = useState('review');      // 'review' | 'tracking'
  const [activeTier,         setActiveTier]          = useState('all');
  const [trackingSubsection, setTrackingSubsection]  = useState('submitted');  // 'submitted' | 'not_submitted'

  /* Data */
  const [voters,       setVoters]       = useState([]);
  const [trackingData, setTrackingData] = useState({ submitted: [], notSubmitted: [] });
  const [counts,       setCounts]       = useState({
    all: 0, full_match: 0, partial_match: 0, manual_review: 0, unsubmitted: 0,
    totalRoster: 0, submitted: 0, notSubmitted: 0, approved: 0, rejected: 0, blocked: 0,
  });

  /* UI state */
  const [loading,       setLoading]       = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [searchQuery,   setSearchQuery]   = useState('');
  const [trackingSearch,setTrackingSearch]= useState('');
  const [currentPage,   setCurrentPage]   = useState(1);

  /* Modals */
  const [detailsModal, setDetailsModal] = useState(null);  // voter object | null
  const [rejectModal,  setRejectModal]  = useState({ isOpen: false, voter: null, reason: '' });
  const [blockModal,   setBlockModal]   = useState({ isOpen: false, voter: null, reason: '' });
  const [approveModal, setApproveModal] = useState({ isOpen: false, voter: null, walletAddress: '' });

  /* ── Fetchers ── */
  const fetchRegistrations = useCallback(async () => {
    try {
      setLoading(true);
      const res = await API.get(`/admin/elections/${electionId}/registrations`, { params: { tier: activeTier } });
      if (res.data?.registrations) {
        setVoters(res.data.registrations);
        setCounts(prev => ({ ...prev, ...(res.data.counts || {}) }));
      } else if (Array.isArray(res.data)) {
        setVoters(res.data);
      }
      setCurrentPage(1);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load registrations');
    } finally {
      setLoading(false);
    }
  }, [electionId, activeTier]);

  const fetchTrackingData = useCallback(async () => {
    try {
      setLoading(true);
      const [subRes, unsubRes] = await Promise.all([
        API.get(`/admin/elections/${electionId}/registrations`, { params: { tier: 'all' } }),
        API.get(`/admin/elections/${electionId}/registrations`, { params: { tier: 'unsubmitted' } }),
      ]);
      setTrackingData({
        submitted:    subRes.data?.registrations  || [],
        notSubmitted: unsubRes.data?.registrations || [],
      });
      setCounts(prev => ({ ...prev, ...(subRes.data?.counts || {}) }));
    } catch (err) {
      console.error(err);
      toast.error('Failed to load tracking data');
    } finally {
      setLoading(false);
    }
  }, [electionId]);

  useEffect(() => { fetchRegistrations(); }, [fetchRegistrations]);
  useEffect(() => { if (activeSection === 'tracking') fetchTrackingData(); }, [activeSection, fetchTrackingData]);

  /* ── Actions ── */
  const handleApproveClick = (voter) => {
    setDetailsModal(null);
    if (!voter.walletAddress) {
      setApproveModal({ isOpen: true, voter, walletAddress: '' });
    } else {
      executeApprove(voter._id, voter.walletAddress);
    }
  };

  const executeApprove = async (voterId, walletAddress) => {
    try {
      setActionLoading(true);
      toast.loading('Authorizing on-chain…', { id: 'appr' });
      const res = await API.post(`/admin/elections/${electionId}/registrations/${voterId}/approve`, { walletAddress });
      toast.success(res.data.message || 'Voter approved!', { id: 'appr' });
      setApproveModal({ isOpen: false, voter: null, walletAddress: '' });
      fetchRegistrations();
      if (activeSection === 'tracking') fetchTrackingData();
      if (onRefresh) onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Approval failed', { id: 'appr' });
    } finally {
      setActionLoading(false);
    }
  };

  const executeReject = async () => {
    const { voter, reason } = rejectModal;
    if (!reason?.trim()) { toast.error('Rejection reason is required'); return; }
    try {
      setActionLoading(true);
      toast.loading('Rejecting…', { id: 'rej' });
      await API.post(`/admin/elections/${electionId}/registrations/${voter._id}/reject`, { reason: reason.trim() });
      toast.success('Voter registration rejected.', { id: 'rej' });
      setRejectModal({ isOpen: false, voter: null, reason: '' });
      fetchRegistrations();
      if (onRefresh) onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Rejection failed', { id: 'rej' });
    } finally {
      setActionLoading(false);
    }
  };

  const executeBlock = async () => {
    const { voter, reason } = blockModal;
    try {
      setActionLoading(true);
      toast.loading('Blocking…', { id: 'blk' });
      await API.post(`/admin/elections/${electionId}/registrations/${voter._id}/block`, {
        reason: reason?.trim() || 'Permanently blocked by verifier',
      });
      toast.success('Voter permanently blocked.', { id: 'blk' });
      setBlockModal({ isOpen: false, voter: null, reason: '' });
      fetchRegistrations();
      if (onRefresh) onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Block failed', { id: 'blk' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkApprove = async () => {
    if (activeTier !== 'full_match') { toast.error('Bulk approval only for Full Match tier.'); return; }
    try {
      setActionLoading(true);
      toast.loading('Bulk approving Full Matches…', { id: 'bulk' });
      const res = await API.post(`/admin/elections/${electionId}/registrations/bulk-approve`, { tier: 'full_match' });
      toast.success(res.data.message || 'Bulk approval done!', { id: 'bulk' });
      fetchRegistrations();
      if (onRefresh) onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Bulk approval failed', { id: 'bulk' });
    } finally {
      setActionLoading(false);
    }
  };

  /* ── Filtering + Pagination ── */
  const filterVoters = (list, q) => {
    if (!q.trim()) return list;
    const lq = q.toLowerCase();
    return list.filter(v =>
      (v.fullName || '').toLowerCase().includes(lq) ||
      (v.email || '').toLowerCase().includes(lq) ||
      (v.employeeId || '').toLowerCase().includes(lq) ||
      (v.citizenshipNumber || '').toLowerCase().includes(lq)
    );
  };

  const filteredReview    = filterVoters(voters, searchQuery);
  const totalPages        = Math.max(1, Math.ceil(filteredReview.length / PAGE_SIZE));
  const paginatedReview   = filteredReview.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const filteredTracking  = (list) => filterVoters(list, trackingSearch);

  /* reset page on search / tier change */
  useEffect(() => setCurrentPage(1), [searchQuery, activeTier]);

  /* ─────────── TIER TABS CONFIG ─────────── */
  const tierTabs = [
    { id: 'all',           label: 'All',           countKey: 'all',           color: 'indigo',  Icon: ClipboardList },
    { id: 'full_match',    label: 'Full Match',     countKey: 'full_match',    color: 'emerald', Icon: CheckCircle  },
    { id: 'partial_match', label: 'Partial Match',  countKey: 'partial_match', color: 'amber',   Icon: AlertTriangle },
    { id: 'manual_review', label: 'Manual Review',  countKey: 'manual_review', color: 'red',     Icon: XCircle      },
  ];

  const tierActiveColor = {
    all:           'bg-indigo-600',
    full_match:    'bg-emerald-600',
    partial_match: 'bg-amber-600',
    manual_review: 'bg-red-600',
  };

  /* ─────────── RENDER ─────────── */
  return (
    <div className="space-y-5">

      {/* ══ TOP: Section Toggle ══ */}
      <div className="flex gap-2 p-1 rounded-2xl border" style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }}>
        {[
          { id: 'review',   label: 'Registration Review',   Icon: FileText      },
          { id: 'tracking', label: 'Registration Tracking', Icon: ClipboardList },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            onClick={() => { setActiveSection(id); if (id === 'review') setActiveTier('all'); }}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition-all ${
              activeSection === id
                ? 'bg-indigo-600 text-white shadow-md'
                : 'opacity-60 hover:opacity-90'
            }`}
            style={activeSection !== id ? { color: 'var(--text-color)' } : {}}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {/* ══════════════════════════════════════════
          REGISTRATION REVIEW
      ══════════════════════════════════════════ */}
      {activeSection === 'review' && (
        <div className="space-y-4">

          {/* Tier Tabs + Bulk Approve */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {tierTabs.map(({ id, label, countKey, Icon }) => (
                <button
                  key={id}
                  onClick={() => setActiveTier(id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all whitespace-nowrap ${
                    activeTier === id
                      ? `${tierActiveColor[id]} text-white shadow-md`
                      : 'bg-slate-100 dark:bg-slate-800 opacity-65 hover:opacity-100'
                  }`}
                  style={activeTier !== id ? { color: 'var(--text-color)' } : {}}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                  <span className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold ${
                    activeTier === id ? 'bg-white/25 text-white' : 'bg-slate-200 dark:bg-slate-700'
                  }`} style={activeTier !== id ? { color: 'var(--text-color)' } : {}}>
                    {counts[countKey] ?? 0}
                  </span>
                </button>
              ))}
            </div>

            {activeTier === 'full_match' && (
              <button
                onClick={handleBulkApprove}
                disabled={actionLoading || loading || filteredReview.length === 0}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-[11px] font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg transition-all disabled:opacity-50 whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Bulk Approve All Full Matches
              </button>
            )}
          </div>

          {/* Search + Counter */}
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-40" />
              <input
                type="text"
                placeholder="Search name, email, employee ID, citizenship…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
                style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)', color: 'var(--text-color)' }}
              />
            </div>
            <span className="text-[11px] opacity-50 whitespace-nowrap" style={{ color: 'var(--text-color)' }}>
              {filteredReview.length} record{filteredReview.length !== 1 ? 's' : ''}
            </span>
          </div>

          {/* Table */}
          {loading ? (
            <div className="py-16 text-center opacity-50 text-sm" style={{ color: 'var(--text-color)' }}>
              Loading registrations…
            </div>
          ) : paginatedReview.length === 0 ? (
            <div className="py-16 text-center opacity-50 rounded-2xl border border-dashed" style={{ borderColor: 'var(--border-color)', color: 'var(--text-color)' }}>
              No records found.
            </div>
          ) : (
            <div className="rounded-2xl border overflow-hidden" style={{ borderColor: 'var(--border-color)' }}>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--border-color)' }}>
                      <th className="text-left px-4 py-3 font-bold uppercase tracking-wider opacity-50" style={{ color: 'var(--text-color)' }}>#</th>
                      <th className="text-left px-4 py-3 font-bold uppercase tracking-wider opacity-50" style={{ color: 'var(--text-color)' }}>Full Name</th>
                      <th className="text-left px-4 py-3 font-bold uppercase tracking-wider opacity-50" style={{ color: 'var(--text-color)' }}>Employee ID</th>
                      <th className="text-left px-4 py-3 font-bold uppercase tracking-wider opacity-50" style={{ color: 'var(--text-color)' }}>Match Tier</th>
                      <th className="text-left px-4 py-3 font-bold uppercase tracking-wider opacity-50" style={{ color: 'var(--text-color)' }}>Status</th>
                      <th className="text-left px-4 py-3 font-bold uppercase tracking-wider opacity-50" style={{ color: 'var(--text-color)' }}>Submitted</th>
                      <th className="px-4 py-3 text-center font-bold uppercase tracking-wider opacity-50" style={{ color: 'var(--text-color)' }}>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedReview.map((voter, idx) => {
                      const rowNum    = (currentPage - 1) * PAGE_SIZE + idx + 1;
                      const isActioned = ['approved', 'rejected', 'blocked'].includes(voter.status);
                      return (
                        <tr
                          key={voter._id}
                          className={`border-b transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/40 ${
                            voter.status === 'approved' ? 'bg-emerald-50/20 dark:bg-emerald-950/10' :
                            voter.status === 'rejected' ? 'bg-red-50/20 dark:bg-red-950/10' :
                            voter.status === 'blocked'  ? 'bg-slate-100/60 dark:bg-slate-800/30' : ''
                          }`}
                          style={{ borderColor: 'var(--border-color)' }}
                        >
                          <td className="px-4 py-3 font-mono opacity-40" style={{ color: 'var(--text-color)' }}>{rowNum}</td>
                          <td className="px-4 py-3">
                            <div className="font-semibold" style={{ color: 'var(--text-color)' }}>{voter.fullName}</div>
                            <div className="text-[10px] opacity-50" style={{ color: 'var(--text-color)' }}>{voter.email}</div>
                          </td>
                          <td className="px-4 py-3 font-mono opacity-75" style={{ color: 'var(--text-color)' }}>{voter.employeeId || '—'}</td>
                          <td className="px-4 py-3"><TierBadge tier={voter.matchResult} /></td>
                          <td className="px-4 py-3"><StatusBadge status={voter.status} /></td>
                          <td className="px-4 py-3 opacity-50 whitespace-nowrap" style={{ color: 'var(--text-color)' }}>{fmt(voter.updatedAt)}</td>
                          <td className="px-4 py-3 text-center">
                            <button
                              onClick={() => setDetailsModal(voter)}
                              title="View details"
                              className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-200 dark:hover:bg-indigo-900 border border-indigo-200 dark:border-indigo-800 transition-all font-extrabold text-xs"
                            >
                              <Info className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t" style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--sidebar-bg)' }}>
                  <span className="text-[11px] opacity-50" style={{ color: 'var(--text-color)' }}>
                    Page {currentPage} of {totalPages} · {filteredReview.length} records
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="w-7 h-7 rounded-lg flex items-center justify-center border disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      style={{ borderColor: 'var(--border-color)', color: 'var(--text-color)' }}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      let page = i + 1;
                      if (totalPages > 5) {
                        page = Math.min(
                          Math.max(currentPage - 2, 1) + i,
                          totalPages
                        );
                      }
                      return (
                        <button
                          key={page}
                          onClick={() => setCurrentPage(page)}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-bold border transition-colors ${
                            page === currentPage
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                          style={page !== currentPage ? { borderColor: 'var(--border-color)', color: 'var(--text-color)' } : {}}
                        >
                          {page}
                        </button>
                      );
                    })}
                    <button
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="w-7 h-7 rounded-lg flex items-center justify-center border disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      style={{ borderColor: 'var(--border-color)', color: 'var(--text-color)' }}
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════
          REGISTRATION TRACKING
      ══════════════════════════════════════════ */}
      {activeSection === 'tracking' && (
        <div className="space-y-5">

          {/* Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Total Roster',       value: counts.totalRoster ?? 0, Icon: Users,        color: 'indigo'  },
              { label: 'Submitted',          value: counts.submitted    ?? 0, Icon: ClipboardList, color: 'blue'   },
              { label: 'Not Yet Submitted',  value: counts.notSubmitted ?? 0, Icon: Clock,         color: 'amber'  },
              { label: 'Approved',           value: counts.approved     ?? 0, Icon: UserCheck,     color: 'emerald'},
              { label: 'Rejected',           value: counts.rejected     ?? 0, Icon: UserX,         color: 'red'    },
              { label: 'Blocked',            value: counts.blocked      ?? 0, Icon: Ban,           color: 'slate'  },
            ].map(p => <StatCard key={p.label} {...p} />)}
          </div>



          {/* Sub-tabs */}
          <div className="flex gap-2">
            {[
              { id: 'submitted',     label: 'Submitted',         count: counts.submitted ?? 0,    color: 'bg-blue-600',  Icon: ClipboardList },
              { id: 'not_submitted', label: 'Not Yet Submitted',  count: counts.notSubmitted ?? 0, color: 'bg-amber-600', Icon: Clock         },
            ].map(({ id, label, count, color, Icon }) => (
              <button
                key={id}
                onClick={() => setTrackingSubsection(id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[11px] font-bold transition-all ${
                  trackingSubsection === id ? `${color} text-white shadow` : 'bg-slate-100 dark:bg-slate-800 opacity-65 hover:opacity-100'
                }`}
                style={trackingSubsection !== id ? { color: 'var(--text-color)' } : {}}
              >
                <Icon className="w-3.5 h-3.5" /> {label}
                <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold ${
                  trackingSubsection === id ? 'bg-white/25' : 'bg-slate-200 dark:bg-slate-700'
                }`} style={trackingSubsection !== id ? { color: 'var(--text-color)' } : {}}>
                  {count}
                </span>
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-40" />
            <input
              type="text"
              placeholder="Filter by name, email, employee ID…"
              value={trackingSearch}
              onChange={(e) => setTrackingSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
              style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)', color: 'var(--text-color)' }}
            />
          </div>

          {/* SUBMITTED TABLE */}
          {trackingSubsection === 'submitted' && (
            loading ? (
              <div className="py-16 text-center opacity-50 text-sm" style={{ color: 'var(--text-color)' }}>Loading…</div>
            ) : filteredTracking(trackingData.submitted).length === 0 ? (
              <div className="py-16 text-center opacity-50 rounded-2xl border border-dashed" style={{ borderColor: 'var(--border-color)', color: 'var(--text-color)' }}>
                No submitted registrations.
              </div>
            ) : (
              <div className="rounded-2xl border overflow-hidden" style={{ borderColor: 'var(--border-color)' }}>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--border-color)' }}>
                        {['Full Name', 'Email', 'Employee ID', 'Match Tier', 'Status', 'Submitted'].map(h => (
                          <th key={h} className="text-left px-4 py-3 font-bold uppercase tracking-wider opacity-50" style={{ color: 'var(--text-color)' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTracking(trackingData.submitted).map((v) => (
                        <tr key={v._id} className="border-b hover:bg-slate-50 dark:hover:bg-slate-900/30 transition-colors" style={{ borderColor: 'var(--border-color)' }}>
                          <td className="px-4 py-3 font-semibold" style={{ color: 'var(--text-color)' }}>{v.fullName}</td>
                          <td className="px-4 py-3 opacity-65" style={{ color: 'var(--text-color)' }}>{v.email}</td>
                          <td className="px-4 py-3 font-mono opacity-65" style={{ color: 'var(--text-color)' }}>{v.employeeId || '—'}</td>
                          <td className="px-4 py-3"><TierBadge tier={v.matchResult} /></td>
                          <td className="px-4 py-3"><StatusBadge status={v.status} /></td>
                          <td className="px-4 py-3 opacity-50 whitespace-nowrap" style={{ color: 'var(--text-color)' }}>{fmt(v.updatedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          )}

          {/* NOT YET SUBMITTED TABLE */}
          {trackingSubsection === 'not_submitted' && (
            loading ? (
              <div className="py-16 text-center opacity-50 text-sm" style={{ color: 'var(--text-color)' }}>Loading…</div>
            ) : filteredTracking(trackingData.notSubmitted).length === 0 ? (
              <div className="py-16 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-emerald-300 dark:border-emerald-800 bg-emerald-50/30 dark:bg-emerald-950/10">
                <UserCheck className="w-10 h-10 text-emerald-500 opacity-60" />
                <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300">All roster voters have submitted a registration!</p>
              </div>
            ) : (
              <div className="rounded-2xl border overflow-hidden" style={{ borderColor: 'var(--border-color)' }}>
                <div className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                    {filteredTracking(trackingData.notSubmitted).length} roster voter{filteredTracking(trackingData.notSubmitted).length !== 1 ? 's have' : ' has'} not yet submitted a registration.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--border-color)' }}>
                        {['Full Name', 'Email', 'Employee ID', 'Invitation', 'Status'].map(h => (
                          <th key={h} className="text-left px-4 py-3 font-bold uppercase tracking-wider opacity-50" style={{ color: 'var(--text-color)' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTracking(trackingData.notSubmitted).map((v) => (
                        <tr key={v._id} className="border-b hover:bg-amber-50/30 dark:hover:bg-amber-950/10 transition-colors" style={{ borderColor: 'var(--border-color)' }}>
                          <td className="px-4 py-3 font-semibold" style={{ color: 'var(--text-color)' }}>{v.fullName}</td>
                          <td className="px-4 py-3 opacity-65" style={{ color: 'var(--text-color)' }}>{v.email}</td>
                          <td className="px-4 py-3 font-mono opacity-65" style={{ color: 'var(--text-color)' }}>{v.employeeId || '—'}</td>
                          <td className="px-4 py-3">
                            {v.invitationSent
                              ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"><Send className="w-3 h-3" /> Sent</span>
                              : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700">Not Sent</span>
                            }
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800">
                              <Clock className="w-3 h-3" /> Not Submitted
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          )}
        </div>
      )}

      {/* ══ VOTER DETAILS MODAL ══ */}
      {detailsModal && (
        <VoterDetailsModal
          voter={detailsModal}
          onClose={() => setDetailsModal(null)}
          onApprove={(v) => { setDetailsModal(null); handleApproveClick(v); }}
          onReject={(v)  => { setDetailsModal(null); setRejectModal({ isOpen: true, voter: v, reason: '' }); }}
          onBlock={(v)   => { setDetailsModal(null); setBlockModal({ isOpen: true, voter: v, reason: '' }); }}
          actionLoading={actionLoading}
        />
      )}

      {/* ══ ACTION MODALS ══ */}
      <RejectModal  modal={rejectModal}  setModal={setRejectModal}  onConfirm={executeReject}  loading={actionLoading} />
      <BlockModal   modal={blockModal}   setModal={setBlockModal}   onConfirm={executeBlock}   loading={actionLoading} />
      <ApproveWalletModal modal={approveModal} setModal={setApproveModal} onConfirm={executeApprove} loading={actionLoading} />
    </div>
  );
};

export default V2RegistrationsTab;
