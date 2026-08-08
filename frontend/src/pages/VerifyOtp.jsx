import React, { useState } from 'react';
import { useNavigate, useLocation, Navigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import API from '../api/api';
import { useAuth } from '../context/AuthContext';
import { ROUTES, USER_STATUS } from '../constants';

const VerifyOtp = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, user, isAuthenticated } = useAuth();

  // Retrieve email and wallet signature details passed from Login page
  const email = location.state?.email || '';
  const signature = location.state?.signature || null;
  const message = location.state?.message || null;
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);

  // If user is already logged in and verified, prevent access to this page
  if (isAuthenticated && user?.isVerified && !email) {
    if (user.role === 'admin') {
      const firstAdminRole = user.adminRoles?.[0];
      const targetElectionId = firstAdminRole?.electionId || 1;
      const targetPath = firstAdminRole?.role === 'verifier'
        ? `/elections/${targetElectionId}/verifier`
        : `/elections/${targetElectionId}/admin`;
      return <Navigate to={targetPath} replace />;
    }
    return <Navigate to={ROUTES.DASHBOARD} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email) {
      toast.error('Missing email. Please login again.');
      navigate(ROUTES.LOGIN);
      return;
    }

    setLoading(true);
    try {
      const response = await API.post('/auth/verify-otp', { 
        email, 
        otp,
        signature,
        message
      });
      const { token, ...userData } = response.data;

      if (!token) {
        toast.error('Verification failed, no token received.');
        return;
      }

      login(token, userData);
      toast.success('Successfully logged in!');

      // Route based strictly on role and document status:
      // 1. Admin -> /admin
      // 2. Blocked -> alert & login
      // 3. User with incomplete upload -> /upload
      // 4. All other authenticated voters -> /dashboard (Status Dashboard)
      if (userData.role === 'admin') {
        const firstAdminRole = userData.adminRoles?.[0];
        const targetElectionId = firstAdminRole?.electionId || userData.electionId || 1;
        if (firstAdminRole?.role === 'verifier') {
          navigate(`/elections/${targetElectionId}/verifier`);
        } else {
          navigate(`/elections/${targetElectionId}/admin`);
        }
      } else if (userData.status === USER_STATUS.BLOCKED) {
        toast.error('Your account has been permanently blocked.');
        navigate(ROUTES.LOGIN);
      } else if (userData.electionSchedule?.status === 'ended' && userData.electionId) {
        navigate(`/elections/${userData.electionId}/results`);
      } else if (userData.status === USER_STATUS.PENDING && userData.documentPath === 'pending_upload') {
        navigate(ROUTES.UPLOAD);
      } else {
        navigate(ROUTES.DASHBOARD);
      }
    } catch (error) {
      console.error('OTP Error:', error);
      toast.error(error.response?.data?.message || 'Invalid OTP.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 transition-colors duration-300" style={{ backgroundColor: 'var(--bg-color)' }}>
      <div className="max-w-md w-full p-8 rounded-xl shadow-md border transition-colors duration-300" style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }}>
        <h2 className="text-2xl font-bold mb-6 text-center" style={{ color: 'var(--text-color)' }}>Verify OTP</h2>
        <p className="mb-6 text-center text-sm opacity-70" style={{ color: 'var(--text-color)' }}>
          Please enter the One-Time Password sent to <strong>{email || 'your email'}</strong>
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-color)' }}>Enter OTP</label>
            <input
              type="text"
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              className="w-full text-center tracking-[0.5em] text-xl font-mono px-4 py-3 rounded-lg outline-none transition-colors border"
              style={{ backgroundColor: 'var(--bg-color)', color: 'var(--text-color)', borderColor: 'var(--border-color)' }}
              placeholder="••••••"
              maxLength={6}
              autoFocus
            />
          </div>

          <button
            type="submit"
            disabled={loading || otp.length !== 6}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium py-2.5 rounded-lg transition-colors flex justify-center items-center mt-6"
          >
            {loading ? <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : 'Verify & Login'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default VerifyOtp;
