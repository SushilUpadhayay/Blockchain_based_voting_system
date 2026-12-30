import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import API from '../api/api';
import DateTimePicker from '../components/DateTimePicker';
import { ShieldCheck, CheckCircle2, AlertTriangle, Key, Wallet, RefreshCw, FileText } from 'lucide-react';

const Register = () => {
  const { token } = useParams();
  const [electionInfo, setElectionInfo] = useState(null);
  const [tokenValidating, setTokenValidating] = useState(true);
  const [tokenError, setTokenError] = useState(null);
  const [notOpenYet, setNotOpenYet] = useState(false);

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    dateOfBirth: '',
    gender: '',
    address: '',
    citizenshipNumber: '',
    employeeId: '',
    walletAddress: '',
  });

  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Validate token on mount
  useEffect(() => {
    if (!token) {
      setTokenError('Invitation token missing.');
      setTokenValidating(false);
      return;
    }

    API.get(`/register/${token}`)
      .then((res) => {
        if (res.data.valid) {
          setElectionInfo(res.data);
        } else {
          setTokenError('Invalid or expired invitation link.');
        }
      })
      .catch((err) => {
        setNotOpenYet(Boolean(err.response?.data?.notOpenYet));
        setTokenError(err.response?.data?.message || 'Invalid or expired invitation link.');
      })
      .finally(() => setTokenValidating(false));
  }, [token]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleConnectWallet = async () => {
    try {
      if (!window.ethereum) {
        toast.error('Please install MetaMask to proceed with registration.');
        return null;
      }
      const accounts = await window.ethereum.request({
        method: 'eth_requestAccounts',
      });
      const address = accounts[0];
      setFormData((prev) => ({ ...prev, walletAddress: address }));
      toast.success('Wallet connected!');
      return address;
    } catch (error) {
      console.error('Wallet connection failed:', error);
      toast.error('Failed to connect wallet.');
      return null;
    }
  };

  const getWalletSignature = async (address) => {
    try {
      toast.loading('Fetching cryptographic challenge...', { id: 'signing' });
      const response = await API.get(`/auth/nonce?walletAddress=${address}`);
      const { message } = response.data;

      toast.loading('Please sign the verification challenge in MetaMask...', { id: 'signing' });
      const signature = await window.ethereum.request({
        method: 'personal_sign',
        params: [message, address],
      });

      toast.success('Identity verified cryptographically!', { id: 'signing' });
      return { signature, message };
    } catch (error) {
      console.error('Signature collection failed:', error);
      toast.error(error.response?.data?.message || 'Cryptographic verification cancelled.', { id: 'signing' });
      return null;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (
      !formData.fullName.trim() ||
      !formData.email.trim() ||
      !formData.dateOfBirth ||
      !formData.gender ||
      !formData.address.trim() ||
      !formData.citizenshipNumber.trim() ||
      !formData.employeeId.trim()
    ) {
      toast.error('All fields (Full name, email, date of birth, gender, address, citizenship number, and employee ID) are required.');
      return;
    }

    setLoading(true);

    let address = formData.walletAddress;
    if (!address) {
      address = await handleConnectWallet();
      if (!address) {
        setLoading(false);
        return;
      }
    }

    const sigData = await getWalletSignature(address);
    if (!sigData) {
      setLoading(false);
      return;
    }
    const { signature, message } = sigData;

    try {
      await API.post(`/register/${token}`, {
        fullName: formData.fullName.trim(),
        email: formData.email.trim().toLowerCase(),
        dateOfBirth: formData.dateOfBirth,
        gender: formData.gender,
        address: formData.address.trim(),
        citizenshipNumber: formData.citizenshipNumber.trim(),
        employeeId: formData.employeeId.trim(),
        walletAddress: address,
        signature,
        message,
      });

      setSubmitted(true);
      toast.success('Registration application submitted successfully!');
    } catch (error) {
      console.error('Register Submission Error:', error.response?.data || error.message);
      toast.error(error.response?.data?.message || 'Registration submission failed.');
    } finally {
      setLoading(false);
    }
  };

  if (tokenValidating) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ backgroundColor: 'var(--bg-color)' }}>
        <div className="flex items-center gap-3 text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-2xl px-6 py-4 shadow-lg">
          <div className="w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <span className="font-bold text-sm">Validating invitation link…</span>
        </div>
      </div>
    );
  }

  if (tokenError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ backgroundColor: 'var(--bg-color)' }}>
        <div className="max-w-md w-full p-8 rounded-2xl shadow-xl border text-center" style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }}>
          <div className="w-12 h-12 bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 rounded-full flex items-center justify-center mx-auto mb-4 font-bold">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-extrabold mb-2" style={{ color: 'var(--text-color)' }}>
            {notOpenYet ? 'Registration Is Not Open Yet' : 'Invitation Error'}
          </h2>
          <p className="text-sm opacity-80 leading-relaxed mb-6" style={{ color: 'var(--text-color)' }}>
            {tokenError}
          </p>
          <Link
            to="/"
            className="inline-flex items-center justify-center px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all shadow-md"
          >
            Return to Home
          </Link>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ backgroundColor: 'var(--bg-color)' }}>
        <div className="max-w-lg w-full p-8 rounded-2xl shadow-xl border text-center" style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }}>
          <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h2 className="text-2xl font-extrabold mb-2" style={{ color: 'var(--text-color)' }}>Application Submitted!</h2>
          <p className="text-sm opacity-80 leading-relaxed mb-6" style={{ color: 'var(--text-color)' }}>
            Your registration details and cryptographic wallet proof have been recorded. A Registration Verifier will review your application against the election roster.
          </p>
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 text-xs text-left mb-6 space-y-2">
            <div className="flex justify-between">
              <span className="opacity-60">Election:</span>
              <span className="font-bold">{electionInfo?.electionTitle || `Election #${electionInfo?.electionId}`}</span>
            </div>
            <div className="flex justify-between">
              <span className="opacity-60">Status:</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">Pending Verifier Review</span>
            </div>
            <div className="flex justify-between">
              <span className="opacity-60">Wallet:</span>
              <span className="font-mono text-[10px] truncate max-w-[200px]">{formData.walletAddress}</span>
            </div>
          </div>
          <p className="text-xs opacity-60 mb-6" style={{ color: 'var(--text-color)' }}>
            Once approved by the verifier, your wallet will be authorized on the Ethereum blockchain and you will receive an email notification.
          </p>
          <Link
            to="/login"
            className="inline-flex items-center justify-center w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl transition-all shadow-lg"
          >
            Go to Voter Login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{ backgroundColor: 'var(--bg-color)' }}>
      <div className="max-w-xl w-full p-8 rounded-2xl shadow-xl border" style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }}>
        {/* Election Invitation Banner */}
        <div className="mb-6 p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-500 mb-0.5">Official Voter Invitation</div>
            <div className="font-extrabold text-base text-indigo-900 dark:text-indigo-200">{electionInfo?.electionTitle}</div>
            <div className="text-xs text-indigo-700 dark:text-indigo-400 mt-0.5">
              Election #{electionInfo?.electionId}
            </div>
          </div>
          <ShieldCheck className="w-8 h-8 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
        </div>

        <h2 className="text-2xl font-extrabold mb-1" style={{ color: 'var(--text-color)' }}>Register for Election</h2>
        <p className="text-xs opacity-70 mb-6" style={{ color: 'var(--text-color)' }}>
          Please enter your details exactly as recorded on the official voter roster.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-color)' }}>Full Name *</label>
              <input
                type="text"
                name="fullName"
                required
                value={formData.fullName}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 text-xs rounded-xl outline-none border transition-all"
                style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
                placeholder="Full Name"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-color)' }}>Email Address *</label>
              <input
                type="email"
                name="email"
                required
                value={formData.email}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 text-xs rounded-xl outline-none border transition-all"
                style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
                placeholder="voter@example.com"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-color)' }}>Date of Birth *</label>
              <DateTimePicker
                dateOnly label="Date of Birth" value={formData.dateOfBirth}
                onChange={(value) => setFormData((prev) => ({ ...prev, dateOfBirth: value }))}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-color)' }}>Gender *</label>
              <select
                name="gender"
                required
                value={formData.gender}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 text-xs rounded-xl outline-none border transition-all"
                style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
              >
                <option value="">Select gender</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-color)' }}>Address *</label>
            <input
              type="text"
              name="address"
              required
              value={formData.address}
              onChange={handleChange}
              className="w-full px-3.5 py-2.5 text-xs rounded-xl outline-none border transition-all"
              style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
              placeholder="Address"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-color)' }}>Citizenship Number *</label>
              <input
                type="text"
                name="citizenshipNumber"
                required
                value={formData.citizenshipNumber}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 text-xs rounded-xl outline-none border transition-all font-mono"
                style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
                placeholder="Citizenship No."
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-color)' }}>Employee / Voter ID *</label>
              <input
                type="text"
                name="employeeId"
                required
                value={formData.employeeId}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 text-xs rounded-xl outline-none border transition-all font-mono"
                style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
                placeholder="Employee ID"
              />
            </div>
          </div>

          {/* Web3 Wallet Section */}
          <div className="pt-2">
            <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-color)' }}>Web3 Wallet Address *</label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={formData.walletAddress || 'Not connected'}
                className="flex-1 px-3.5 py-2.5 text-xs rounded-xl outline-none border font-mono opacity-80"
                style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
              />
              <button
                type="button"
                onClick={handleConnectWallet}
                className="px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shadow-sm"
              >
                <Wallet className="w-3.5 h-3.5" />
                {formData.walletAddress ? 'Change Wallet' : 'Connect Wallet'}
              </button>
            </div>
            <p className="text-[11px] mt-1.5 opacity-70" style={{ color: 'var(--text-color)' }}>
              Tip: use a new MetaMask account only for voting. After the results are opened, anyone can see which wallet address voted for whom.
            </p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-6 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold py-3.5 rounded-xl transition-all shadow-lg flex justify-center items-center gap-2 text-sm disabled:opacity-50"
          >
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Submitting Application…
              </>
            ) : (
              <>
                <Key className="w-4 h-4" />
                Sign & Submit Registration
              </>
            )}
          </button>
        </form>

        <p className="mt-6 text-center text-xs opacity-60" style={{ color: 'var(--text-color)' }}>
          Already registered? <Link to="/login" className="text-indigo-600 font-bold hover:underline">Log in here</Link>
        </p>
      </div>
    </div>
  );
};

export default Register;
