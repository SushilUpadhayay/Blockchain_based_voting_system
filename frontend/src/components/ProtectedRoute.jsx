import React from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ROUTES, USER_STATUS } from '../constants';

/**
 * ProtectedRoute — wraps routes that require authentication.
 *
 * Props:
 *   uploadOnly     — if true, restricts access to pending upload step
 *   registeredOnly — if true, restricts access to fully registered users
 *   adminOnly      — if true, restricts access to election superadmin role
 *   verifierOnly   — if true, restricts access to election verifier or superadmin role
 */
const ProtectedRoute = ({
  children,
  uploadOnly = false,
  registeredOnly = false,
  adminOnly = false,
  verifierOnly = false,
}) => {
  const { user, isAuthenticated, loading } = useAuth();
  const { electionId } = useParams();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: 'var(--bg-color)' }}>
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  // Must have a valid JWT token
  if (!isAuthenticated || !user) {
    return <Navigate to={ROUTES.LOGIN} replace />;
  }

  // Must be OTP verified
  if (!user.isVerified) {
    return <Navigate to={ROUTES.VERIFY_OTP} replace />;
  }

  // Admin-only guard: only a superadmin for THIS election can access
  if (adminOnly) {
    const routeElectionId = electionId ? Number(electionId) : null;
    const isSuperAdmin =
      user.role === 'admin' &&
      (user.adminRoles || []).some(
        (r) => Number(r.electionId) === routeElectionId && r.role === 'superadmin'
      );
    if (!isSuperAdmin) {
      return <Navigate to={ROUTES.LOGIN} replace />;
    }
  }

  // Verifier-only guard: superadmin or verifier for THIS election can access
  if (verifierOnly) {
    const routeElectionId = electionId ? Number(electionId) : null;
    const hasVerifierAccess =
      user.role === 'admin' &&
      (user.adminRoles || []).some(
        (r) =>
          Number(r.electionId) === routeElectionId &&
          (r.role === 'verifier' || r.role === 'superadmin')
      );
    if (!hasVerifierAccess) {
      return <Navigate to={ROUTES.LOGIN} replace />;
    }
  }

  // Upload route guard — only pending users should be here.
  if (uploadOnly && !((user.elections || []).some((entry) => entry.status === USER_STATUS.PENDING) || user.status === USER_STATUS.PENDING)) {
    return <Navigate to={ROUTES.DASHBOARD} replace />;
  }

  // Registered route guard - only fully registered users can access (e.g. /voting)
  if (registeredOnly) {
    const routeElectionId = electionId ? Number(electionId) : null;
    const isRegisteredForElection = routeElectionId
      ? (user.elections || []).some(
        (entry) => Number(entry.electionId) === routeElectionId && entry.status === USER_STATUS.REGISTERED
      )
      : user.status === USER_STATUS.REGISTERED;

    if (!isRegisteredForElection) {
      return <Navigate to={ROUTES.DASHBOARD} replace />;
    }
  }

  return children;
};

export default ProtectedRoute;

