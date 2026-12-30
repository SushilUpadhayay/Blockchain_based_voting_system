import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  User,
  Mail,
  Phone,
  Building2,
  KeyRound,
  Wallet,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { BrowserProvider, Contract } from 'ethers';
import API from '../api/api';
import { useAuth } from '../context/AuthContext';
import { CONTRACT_ABI, CONTRACT_ADDRESS } from '../utils/constants';
import { getErrorMessage } from '../utils/errorMessage';
import { KEY_ROLES, newElectionCode, requestElectionKey } from '../utils/voteCrypto';

const STEPS = {
  ELECTION: 1,
  IDENTITY: 2,
  WALLET: 3,
  OTP_VERIFY: 4,
};

const toLocalISOString = (d) => {
  if (!d || isNaN(d.getTime())) return '';
  const tzOffset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tzOffset).toISOString().slice(0, 16);
};

const toUTCISOString = (localDateTimeStr) => {
  if (!localDateTimeStr) return null;
  const d = new Date(localDateTimeStr);
  return isNaN(d.getTime()) ? null : d.toISOString();
};

const CreateElection = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [step, setStep] = useState(STEPS.ELECTION);
  const [submitting, setSubmitting] = useState(false);

  // Step 1: Election Details
  const [electionDetails, setElectionDetails] = useState({
    organizationName: '',
    title: '',
    description: '',
    registrationStartDate: '',
    registrationEndDate: '',
    votingStartDate: '',
    votingEndDate: '',
  });

  // Step 2: Election Administrator Identity
  const [identity, setIdentity] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [identityErrors, setIdentityErrors] = useState({});
  const [identityTouched, setIdentityTouched] = useState({});

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const phoneRegex = /^\d{10}$/;

  const validateIdentity = (data) => {
    const errs = {};
    if (!data.name.trim()) {
      errs.name = 'Full name is required.';
    }
    if (!data.email.trim()) {
      errs.email = 'Email address is required.';
    } else if (!emailRegex.test(data.email.trim())) {
      errs.email = 'Please enter a valid email address.';
    }
    if (!data.phone.trim()) {
      errs.phone = 'Phone number is required.';
    } else if (!phoneRegex.test(data.phone.trim())) {
      errs.phone = 'Phone number must contain exactly 10 digits.';
    }
    if (!data.password) {
      errs.password = 'Password is required.';
    } else if (data.password.length < 8) {
      errs.password = 'Password must be at least 8 characters long.';
    }
    if (data.confirmPassword !== data.password) {
      errs.confirmPassword = 'Passwords do not match. Please check your password confirmation.';
    }
    return errs;
  };

  // Step 3: Wallet Connect & Signature
  const [wallet, setWallet] = useState({
    walletAddress: '',
    signature: '',
    message: '',
  });

  // Step 4: OTP
  const [otp, setOtp] = useState('');

  // Step Handlers

  const handleStep1Next = (e) => {
    e.preventDefault();
    if (!electionDetails.organizationName.trim()) {
      return toast.error('Organization name is required.');
    }
    if (!electionDetails.title.trim()) {
      return toast.error('Election title is required.');
    }
    if (!electionDetails.description.trim()) {
      return toast.error('Election description is required.');
    }
    if (
      !electionDetails.registrationStartDate ||
      !electionDetails.registrationEndDate ||
      !electionDetails.votingStartDate ||
      !electionDetails.votingEndDate
    ) {
      return toast.error('Registration and election start/end dates are required.');
    }

    const registrationStart = new Date(electionDetails.registrationStartDate);
    const registrationEnd = new Date(electionDetails.registrationEndDate);
    const votingStart = new Date(electionDetails.votingStartDate);
    const votingEnd = new Date(electionDetails.votingEndDate);
    const nowBuffer = new Date(Date.now() - 5 * 60 * 1000);

    if (registrationStart < nowBuffer) {
      return toast.error('Registration start date cannot be in the past.');
    }
    if (registrationEnd.getTime() - registrationStart.getTime() < 30 * 60 * 1000) {
      return toast.error('Registration period must be at least 30 minutes long.');
    }
    if (votingStart <= registrationEnd) {
      return toast.error('Election start date must be strictly after registration end date.');
    }
    if (votingEnd.getTime() - votingStart.getTime() < 30 * 60 * 1000) {
      return toast.error('Election period must be at least 30 minutes long.');
    }

    setStep(STEPS.IDENTITY);
  };

  const handleStep2Next = (e) => {
    e.preventDefault();
    const errs = validateIdentity(identity);
    setIdentityErrors(errs);
    setIdentityTouched({
      name: true,
      email: true,
      phone: true,
      password: true,
      confirmPassword: true,
    });

    if (Object.keys(errs).length > 0) {
      const firstError = Object.values(errs)[0];
      toast.error(firstError);
      return;
    }
    setStep(STEPS.WALLET);
  };

  const handleConnectAndSignWallet = async () => {
    if (!window.ethereum) {
      return toast.error('MetaMask extension is required. Please install MetaMask to proceed.');
    }

    setSubmitting(true);
    try {
      toast.loading('Connecting MetaMask...', { id: 'wallet-step' });
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
      const address = accounts[0];

      // Fetch nonce challenge
      const nonceRes = await API.get(`/auth/nonce?walletAddress=${address}`);
      const { message } = nonceRes.data;

      toast.loading('Please sign the verification challenge in MetaMask...', { id: 'wallet-step' });
      const sig = await window.ethereum.request({
        method: 'personal_sign',
        params: [message, address],
      });

      setWallet({
        walletAddress: address,
        signature: sig,
        message,
      });

      toast.loading('Sending OTP to your email...', { id: 'wallet-step' });

      // Fire the backend init call — only advance to OTP step AFTER it succeeds
      // so the OTP input never appears before the email is actually sent.
      await handleInitRegistration(address, sig, message);

      toast.success('OTP sent! Check your inbox.', { id: 'wallet-step' });
      setStep(STEPS.OTP_VERIFY);
    } catch (err) {
      console.error('Wallet connect / registration init error:', err);
      toast.error(getErrorMessage(err, 'Wallet signature failed.'), { id: 'wallet-step' });
      setStep(STEPS.WALLET);
    } finally {
      setSubmitting(false);
    }
  };

  const handleInitRegistration = async (wAddress, sig, msg) => {
    const payload = {
      name: identity.name.trim(),
      email: identity.email.trim().toLowerCase(),
      phone: identity.phone.trim(),
      organizationName: electionDetails.organizationName.trim(),
      password: identity.password,
      walletAddress: wAddress || wallet.walletAddress,
      signature: sig || wallet.signature,
      message: msg || wallet.message,
      electionDetails: {
        title: electionDetails.title.trim(),
        description: electionDetails.description.trim(),
        registrationPeriod: {
          startDate: toUTCISOString(electionDetails.registrationStartDate),
          endDate: toUTCISOString(electionDetails.registrationEndDate),
        },
        votingPeriod: {
          startDate: toUTCISOString(electionDetails.votingStartDate),
          endDate: toUTCISOString(electionDetails.votingEndDate),
        },
      },
    };

    await API.post('/auth/register-superadmin-init', payload);
    // Caller is responsible for success feedback and step advancement.
  };

  const nowMin = toLocalISOString(new Date());
  const regEndMin = electionDetails.registrationStartDate
    ? toLocalISOString(new Date(new Date(electionDetails.registrationStartDate).getTime() + 30 * 60 * 1000))
    : nowMin;
  const votingStartMin = electionDetails.registrationEndDate
    ? toLocalISOString(new Date(new Date(electionDetails.registrationEndDate).getTime() + 60 * 1000))
    : nowMin;
  const votingEndMin = electionDetails.votingStartDate
    ? toLocalISOString(new Date(new Date(electionDetails.votingStartDate).getTime() + 30 * 60 * 1000))
    : nowMin;

  const deployElectionFromConnectedWallet = async () => {
    if (!window.ethereum) {
      throw new Error('MetaMask extension is required to create the election.');
    }
    if (!wallet.walletAddress) {
      throw new Error('Please connect and verify your wallet before creating the election.');
    }

    const provider = new BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    const signerAddress = await signer.getAddress();

    if (signerAddress.toLowerCase() !== wallet.walletAddress.toLowerCase()) {
      throw new Error('Connected MetaMask account changed. Please reconnect the verified administrator wallet.');
    }

    const code = await provider.getCode(CONTRACT_ADDRESS);
    if (code === '0x') {
      throw new Error(`No Voting contract found at ${CONTRACT_ADDRESS}. Deploy the contract before creating an election.`);
    }

    const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
    const title = electionDetails.title.trim();

    // Only the public half of the key goes to the contract
    toast.loading('Sign in MetaMask to protect the votes...', { id: 'create-election-chain' });
    const electionCode = newElectionCode();
    const { publicKey } = await requestElectionKey(window.ethereum, signerAddress, electionCode, KEY_ROLES.ADMIN);

    toast.loading('Confirm election creation in MetaMask...', { id: 'create-election-chain' });
    const toUnixSeconds = (value) => Math.floor(new Date(value).getTime() / 1000);
    const tx = await contract.createElection(
      title,
      toUnixSeconds(electionDetails.votingStartDate),
      toUnixSeconds(electionDetails.votingEndDate),
      electionCode,
      publicKey
    );

    toast.loading('Creating election on blockchain...', { id: 'create-election-chain' });
    const receipt = await tx.wait();

    let electionId = null;
    for (const log of receipt.logs || []) {
      try {
        const parsed = contract.interface.parseLog(log);
        if (parsed?.name === 'ElectionCreated') {
          electionId = Number(parsed.args.electionId);
          break;
        }
      } catch {
        // Ignore logs from other contracts/events in the same receipt.
      }
    }

    if (!electionId) {
      const count = await contract.getElectionCount();
      electionId = Number(count);
    }

    if (!Number.isInteger(electionId) || electionId < 1) {
      throw new Error('Election was created, but the electionId could not be determined from the transaction.');
    }

    toast.success('Election created on-chain.', { id: 'create-election-chain' });
    return {
      electionId,
      txHash: receipt.hash || receipt.transactionHash || tx.hash,
      superAdminWallet: signerAddress,
    };
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!otp.trim()) return toast.error('Please enter the 6-digit OTP code.');

    setSubmitting(true);
    try {
      const email = identity.email.trim().toLowerCase();

      toast.loading('Verifying OTP...', { id: 'create-election-save' });
      await API.post('/auth/verify-superadmin-otp', {
        email,
        otp: otp.trim(),
      });
      toast.success('OTP verified.', { id: 'create-election-save' });

      const onChainElection = await deployElectionFromConnectedWallet();

      toast.loading('Saving election metadata...', { id: 'create-election-save' });
      const res = await API.post('/auth/verify-superadmin-otp', {
        email,
        otp: otp.trim(),
        electionId: onChainElection.electionId,
        txHash: onChainElection.txHash,
        superAdminWallet: onChainElection.superAdminWallet,
      });

      const { token, electionId, ...userData } = res.data;
      login(token, userData); // Store session in AuthContext

      toast.success('Account created and election saved.', { id: 'create-election-save' });
      navigate(`/elections/${electionId}/setup`);
    } catch (err) {
      console.error('OTP verify error:', err);
      toast.error(getErrorMessage(err, 'Election creation failed.'));
      toast.dismiss('create-election-chain');
      toast.dismiss('create-election-save');
    } finally {
      setSubmitting(false);
    }
  };

  // Step Indicators

  const StepDot = ({ num, label, active, done }) => (
    <div className="flex items-center gap-2">
      <div
        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
          done
            ? 'bg-emerald-500 text-white'
            : active
            ? 'bg-indigo-600 text-white ring-4 ring-indigo-100 dark:ring-indigo-900/50'
            : 'bg-gray-200 dark:bg-gray-800 text-gray-400'
        }`}
      >
        {done ? <CheckCircle2 className="w-4 h-4" /> : num}
      </div>
      <span className={`text-xs font-bold hidden sm:inline ${active ? 'text-indigo-600 dark:text-indigo-400' : 'opacity-50'}`} style={{ color: active ? undefined : 'var(--text-color)' }}>
        {label}
      </span>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col transition-colors duration-300" style={{ backgroundColor: 'var(--bg-color)' }}>
      <main className="flex-1 max-w-3xl w-full mx-auto p-6 lg:p-8">

        {/* Multi-step Header & Stepper */}
        <div className="mb-8">
          <h1 className="text-3xl font-extrabold mb-2" style={{ color: 'var(--text-color)' }}>
            Election Administrator Onboarding Wizard
          </h1>
          <p className="text-sm opacity-70 mb-6" style={{ color: 'var(--text-color)' }}>
            Set up your election details, verify your identity & wallet, and create it on the blockchain.
          </p>

          <div className="flex items-center justify-between gap-2 p-4 rounded-2xl border" style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }}>
            <StepDot num={1} label="Election" active={step === STEPS.ELECTION} done={step > STEPS.ELECTION} />
            <div className="h-0.5 flex-1 bg-gray-200 dark:bg-gray-700" />
            <StepDot num={2} label="Identity" active={step === STEPS.IDENTITY} done={step > STEPS.IDENTITY} />
            <div className="h-0.5 flex-1 bg-gray-200 dark:bg-gray-700" />
            <StepDot num={3} label="Wallet" active={step === STEPS.WALLET} done={step > STEPS.WALLET} />
            <div className="h-0.5 flex-1 bg-gray-200 dark:bg-gray-700" />
            <StepDot num={4} label="OTP" active={step === STEPS.OTP_VERIFY} done={step > STEPS.OTP_VERIFY} />
          </div>
        </div>

        {/* Main Wizard Form Container */}
        <div className="rounded-2xl border p-8 shadow-xl" style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }}>

          {/* STEP 1: Election Details */}
          {step === STEPS.ELECTION && (
            <form onSubmit={handleStep1Next} className="space-y-6">
              <h2 className="text-xl font-bold pb-2 border-b" style={{ color: 'var(--text-color)', borderColor: 'var(--border-color)' }}>
                Step 1 — Election Configuration
              </h2>

              <div>
                <label className="block text-sm font-bold mb-1.5" style={{ color: 'var(--text-color)' }}>
                  Organization Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text" required value={electionDetails.organizationName}
                  onChange={(e) => setElectionDetails({ ...electionDetails, organizationName: e.target.value })}
                  placeholder="e.g. Kathmandu University / Central Student Union"
                  className="w-full px-4 py-3 rounded-xl border text-sm outline-none"
                  style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-sm font-bold mb-1.5" style={{ color: 'var(--text-color)' }}>
                  Election Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text" required value={electionDetails.title}
                  onChange={(e) => setElectionDetails({ ...electionDetails, title: e.target.value })}
                  placeholder="e.g. 2026 General Assembly Election"
                  className="w-full px-4 py-3 rounded-xl border text-sm outline-none"
                  style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
                />
              </div>

              <div>
                <label className="block text-sm font-bold mb-1.5" style={{ color: 'var(--text-color)' }}>
                  Description / Guidelines <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3} required value={electionDetails.description}
                  onChange={(e) => setElectionDetails({ ...electionDetails, description: e.target.value })}
                  placeholder="Describe the scope, eligibility criteria, and rules..."
                  className="w-full px-4 py-3 rounded-xl border text-sm outline-none resize-none"
                  style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-color)' }}>
                    Registration Start Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="datetime-local" required min={nowMin} value={electionDetails.registrationStartDate}
                    onChange={(e) => setElectionDetails({ ...electionDetails, registrationStartDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-color)' }}>
                    Registration End Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="datetime-local" required min={regEndMin} value={electionDetails.registrationEndDate}
                    onChange={(e) => setElectionDetails({ ...electionDetails, registrationEndDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-color)' }}>
                    Election Start Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="datetime-local" required min={votingStartMin} value={electionDetails.votingStartDate}
                    onChange={(e) => setElectionDetails({ ...electionDetails, votingStartDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-color)' }}>
                    Election End Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="datetime-local" required min={votingEndMin} value={electionDetails.votingEndDate}
                    onChange={(e) => setElectionDetails({ ...electionDetails, votingEndDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
                  />
                </div>
              </div>

              <div className="flex justify-end pt-4 border-t" style={{ borderColor: 'var(--border-color)' }}>
                <button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-8 py-3 rounded-xl text-sm transition-all shadow-lg"
                >
                  Continue to Step 2 →
                </button>
              </div>
            </form>
          )}

          {/* STEP 2: Election Administrator Identity */}
          {step === STEPS.IDENTITY && (
            <form onSubmit={handleStep2Next} className="space-y-5">
              <h2 className="text-xl font-bold pb-2 border-b" style={{ color: 'var(--text-color)', borderColor: 'var(--border-color)' }}>
                Step 2 — Election Administrator Credentials
              </h2>

              <div>
                <label className="block text-sm font-bold mb-1.5" style={{ color: 'var(--text-color)' }}>
                  <User className="w-4 h-4 inline mr-1 text-indigo-500" /> Full Name *
                </label>
                <input
                  type="text" required value={identity.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setIdentity({ ...identity, name: val });
                    if (identityTouched.name || identityErrors.name) {
                      if (!val.trim()) {
                        setIdentityErrors((prev) => ({ ...prev, name: 'Full name is required.' }));
                      } else {
                        setIdentityErrors((prev) => { const n = { ...prev }; delete n.name; return n; });
                      }
                    }
                  }}
                  onBlur={() => {
                    setIdentityTouched((prev) => ({ ...prev, name: true }));
                    if (!identity.name.trim()) setIdentityErrors((prev) => ({ ...prev, name: 'Full name is required.' }));
                  }}
                  placeholder="e.g. Alice Smith" className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                  style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: identityErrors.name ? '#ef4444' : 'var(--border-color)' }}
                  autoFocus
                />
                {identityErrors.name && (
                  <p className="text-xs text-red-500 font-semibold mt-1 flex items-center gap-1">{identityErrors.name}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-bold mb-1.5" style={{ color: 'var(--text-color)' }}>
                  <Mail className="w-4 h-4 inline mr-1 text-indigo-500" /> Email Address *
                </label>
                <input
                  type="email" required value={identity.email}
                  onChange={(e) => {
                    const val = e.target.value;
                    setIdentity({ ...identity, email: val });
                    if (identityTouched.email || identityErrors.email) {
                      if (!val.trim()) {
                        setIdentityErrors((prev) => ({ ...prev, email: 'Email address is required.' }));
                      } else if (!emailRegex.test(val.trim())) {
                        setIdentityErrors((prev) => ({ ...prev, email: 'Please enter a valid email address.' }));
                      } else {
                        setIdentityErrors((prev) => { const n = { ...prev }; delete n.email; return n; });
                      }
                    }
                  }}
                  onBlur={() => {
                    setIdentityTouched((prev) => ({ ...prev, email: true }));
                    if (!identity.email.trim()) {
                      setIdentityErrors((prev) => ({ ...prev, email: 'Email address is required.' }));
                    } else if (!emailRegex.test(identity.email.trim())) {
                      setIdentityErrors((prev) => ({ ...prev, email: 'Please enter a valid email address.' }));
                    }
                  }}
                  placeholder="alice@organization.org" className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                  style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: identityErrors.email ? '#ef4444' : 'var(--border-color)' }}
                />
                {identityErrors.email && (
                  <p className="text-xs text-red-500 font-semibold mt-1 flex items-center gap-1">{identityErrors.email}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-bold mb-1.5" style={{ color: 'var(--text-color)' }}>
                  <Phone className="w-4 h-4 inline mr-1 text-indigo-500" /> Phone *
                </label>
                <input
                  type="text" inputMode="numeric" maxLength={10} required value={identity.phone}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '');
                    setIdentity({ ...identity, phone: digits });
                    if (identityTouched.phone || identityErrors.phone) {
                      if (!digits) {
                        setIdentityErrors((prev) => ({ ...prev, phone: 'Phone number is required.' }));
                      } else if (digits.length !== 10) {
                        setIdentityErrors((prev) => ({ ...prev, phone: 'Phone number must contain exactly 10 digits.' }));
                      } else {
                        setIdentityErrors((prev) => { const n = { ...prev }; delete n.phone; return n; });
                      }
                    }
                  }}
                  onBlur={() => {
                    setIdentityTouched((prev) => ({ ...prev, phone: true }));
                    if (!identity.phone) {
                      setIdentityErrors((prev) => ({ ...prev, phone: 'Phone number is required.' }));
                    } else if (identity.phone.length !== 10) {
                      setIdentityErrors((prev) => ({ ...prev, phone: 'Phone number must contain exactly 10 digits.' }));
                    }
                  }}
                  placeholder="9841234567" className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                  style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: identityErrors.phone ? '#ef4444' : 'var(--border-color)' }}
                />
                {identityErrors.phone && (
                  <p className="text-xs text-red-500 font-semibold mt-1 flex items-center gap-1">{identityErrors.phone}</p>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-sm font-bold mb-1.5" style={{ color: 'var(--text-color)' }}>
                    <KeyRound className="w-4 h-4 inline mr-1 text-indigo-500" /> Password *
                  </label>
                  <input
                    type="password" required minLength={8} value={identity.password}
                    onChange={(e) => {
                      const val = e.target.value;
                      setIdentity({ ...identity, password: val });
                      if (identityTouched.password || identityErrors.password) {
                        if (!val) {
                          setIdentityErrors((prev) => ({ ...prev, password: 'Password is required.' }));
                        } else if (val.length < 8) {
                          setIdentityErrors((prev) => ({ ...prev, password: 'Password must be at least 8 characters long.' }));
                        } else {
                          setIdentityErrors((prev) => { const n = { ...prev }; delete n.password; return n; });
                        }
                      }
                    }}
                    onBlur={() => {
                      setIdentityTouched((prev) => ({ ...prev, password: true }));
                      if (!identity.password) {
                        setIdentityErrors((prev) => ({ ...prev, password: 'Password is required.' }));
                      } else if (identity.password.length < 8) {
                        setIdentityErrors((prev) => ({ ...prev, password: 'Password must be at least 8 characters long.' }));
                      }
                    }}
                    placeholder="At least 8 characters" className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                    style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: identityErrors.password ? '#ef4444' : 'var(--border-color)' }}
                  />
                  {identityErrors.password && (
                    <p className="text-xs text-red-500 font-semibold mt-1 flex items-center gap-1">{identityErrors.password}</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-bold mb-1.5" style={{ color: 'var(--text-color)' }}>
                    <KeyRound className="w-4 h-4 inline mr-1 text-indigo-500" /> Confirm Password *
                  </label>
                  <input
                    type="password" required value={identity.confirmPassword}
                    onChange={(e) => {
                      const val = e.target.value;
                      setIdentity({ ...identity, confirmPassword: val });
                      if (identityTouched.confirmPassword || identityErrors.confirmPassword) {
                        if (val !== identity.password) {
                          setIdentityErrors((prev) => ({ ...prev, confirmPassword: 'Passwords do not match.' }));
                        } else {
                          setIdentityErrors((prev) => { const n = { ...prev }; delete n.confirmPassword; return n; });
                        }
                      }
                    }}
                    onBlur={() => {
                      setIdentityTouched((prev) => ({ ...prev, confirmPassword: true }));
                      if (identity.confirmPassword !== identity.password) {
                        setIdentityErrors((prev) => ({ ...prev, confirmPassword: 'Passwords do not match.' }));
                      }
                    }}
                    placeholder="Re-enter password" className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                    style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: identityErrors.confirmPassword ? '#ef4444' : 'var(--border-color)' }}
                  />
                  {identityErrors.confirmPassword && (
                    <p className="text-xs text-red-500 font-semibold mt-1 flex items-center gap-1">{identityErrors.confirmPassword}</p>
                  )}
                </div>
              </div>

              <div className="flex justify-between items-center pt-4 border-t" style={{ borderColor: 'var(--border-color)' }}>
                <button
                  type="button" onClick={() => setStep(STEPS.ELECTION)}
                  className="px-5 py-2.5 rounded-xl border text-sm font-medium opacity-70 hover:opacity-100"
                  style={{ color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
                >
                  ← Back to Step 1
                </button>

                <button
                  type="submit"
                  disabled={Object.keys(identityErrors).length > 0}
                  className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold px-8 py-3 rounded-xl text-sm transition-all shadow-lg"
                >
                  Continue to Step 3 (Wallet) →
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: Connect Wallet & Sign */}
          {step === STEPS.WALLET && (
            <div className="space-y-6 text-center py-4">
              <div className="w-16 h-16 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mx-auto">
                <Wallet className="w-8 h-8" />
              </div>

              <h2 className="text-xl font-bold" style={{ color: 'var(--text-color)' }}>
                Step 3 — Connect MetaMask Wallet
              </h2>

              <p className="text-sm opacity-70 max-w-md mx-auto" style={{ color: 'var(--text-color)' }}>
                Connect your Web3 wallet and sign the verification challenge. This wallet address will become the on-chain Election Administrator for <strong>{electionDetails.title}</strong>.
              </p>

              {submitting ? (
                <div className="p-4 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-xl text-xs text-indigo-700 dark:text-indigo-300">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                  Sending registration OTP to <strong>{identity.email}</strong>...
                </div>
              ) : (
                <button
                  onClick={handleConnectAndSignWallet}
                  disabled={submitting}
                  className="w-full max-w-sm mx-auto bg-orange-500 hover:bg-orange-600 text-white font-bold py-3.5 rounded-xl text-sm transition-all shadow-lg flex items-center justify-center gap-2"
                >
                  <Wallet className="w-4 h-4" /> Connect MetaMask & Sign Challenge
                </button>
              )}

              <div className="flex justify-start">
                <button
                  type="button" onClick={() => setStep(STEPS.IDENTITY)}
                  className="px-4 py-2 rounded-xl border text-xs font-medium opacity-70 hover:opacity-100"
                  style={{ color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
                >
                  ← Back to Step 2
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: Verify OTP */}
          {step === STEPS.OTP_VERIFY && (
            <form onSubmit={handleVerifyOtp} className="space-y-6 text-center py-2">
              <h2 className="text-xl font-bold" style={{ color: 'var(--text-color)' }}>
                Step 4 — Verify Email OTP
              </h2>
              <p className="text-sm opacity-70 max-w-md mx-auto" style={{ color: 'var(--text-color)' }}>
                A 6-digit OTP code has been sent to <strong>{identity.email}</strong>. Enter it below to create your election from your connected MetaMask wallet.
              </p>

              <input
                type="text" inputMode="numeric" required maxLength={6} value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="••••••"
                className="w-full max-w-xs mx-auto px-4 py-3 rounded-xl border text-center text-2xl font-mono tracking-widest outline-none"
                style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
                autoFocus
              />

              <button
                type="submit" disabled={submitting || otp.length !== 6}
                className="w-full max-w-xs mx-auto bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold py-3 rounded-xl text-sm transition-all shadow-lg flex items-center justify-center gap-2"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                {submitting ? 'Deploying to Blockchain...' : 'Verify & Deploy Election'}
              </button>
            </form>
          )}

        </div>
      </main>
    </div>
  );
};

export default CreateElection;
