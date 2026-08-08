import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import ThemeToggle from './components/ThemeToggle';
import LogoutButton from './components/LogoutButton';

// Pages
import Register from './pages/Register';
import Login from './pages/Login';
import VerifyOtp from './pages/VerifyOtp';
import StatusDashboard from './pages/Dashboard';
import AdminDashboard from './pages/AdminDashboard';
import ElectionSetup from './pages/ElectionSetup';
import Home from './pages/Home';
import ElectionPortal from './pages/ElectionPortal';
import CreateElection from './pages/CreateElection';
import VerifierDashboard from './pages/VerifierDashboard';
import VerifierRegister from './pages/VerifierRegister';
import ElectionResults from './pages/ElectionResults';
import VotingPage from './pages/Voting';

// Route Guards
import ProtectedRoute from './components/ProtectedRoute';
import { ROUTES } from './constants';

const NoTokenRegisterInfo = () => (
  <div className="min-h-screen flex items-center justify-center p-6 transition-colors duration-300" style={{ backgroundColor: 'var(--bg-color)' }}>
    <div className="max-w-md w-full p-8 rounded-2xl shadow-xl border text-center" style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }}>
      <div className="w-12 h-12 bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 rounded-full flex items-center justify-center mx-auto mb-4 font-bold text-xl">
        ✉️
      </div>
      <h2 className="text-xl font-extrabold mb-2" style={{ color: 'var(--text-color)' }}>Invitation Required</h2>
      <p className="text-sm opacity-80 leading-relaxed mb-6" style={{ color: 'var(--text-color)' }}>
        This link requires an invitation token. Please check your email for your unique voter registration link sent by the election administrator.
      </p>
      <a
        href="/"
        className="inline-flex items-center justify-center px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all shadow-md"
      >
        Return to Home
      </a>
    </div>
  </div>
);

function AppContent() {
  return (
    <div className="flex flex-col min-h-screen transition-colors duration-300" style={{ backgroundColor: 'var(--bg-color)' }}>
      <div className="flex-1 relative">
        {/* Persistent Floating Controls (Theme Toggle & Logout) */}
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 bg-white/10 dark:bg-black/10 backdrop-blur-lg p-2 rounded-2xl border border-white/20 dark:border-white/10 shadow-2xl">
          <ThemeToggle />
          <LogoutButton />
        </div>

        <Routes>
          {/* ── Public Routes ── */}
          <Route path={ROUTES.HOME} element={<Home />} />
          <Route path={ROUTES.LOGIN} element={<Login />} />
          
          {/* Tokenized Voter Registration */}
          <Route path="/register/:token" element={<Register />} />
          <Route path="/register" element={<NoTokenRegisterInfo />} />

          <Route path={ROUTES.VERIFY_OTP} element={<VerifyOtp />} />

          {/* Election Portal: Public listing */}
          <Route path="/elections" element={<ElectionPortal />} />
          {/* Create Election: Public — anyone can create an election */}
          <Route path="/elections/create" element={<CreateElection />} />
          <Route path="/elections/results/:electionId" element={<ElectionResults />} />

          {/* ── Protected Routes (JWT required) ── */}
          <Route
            path={ROUTES.DASHBOARD}
            element={
              <ProtectedRoute>
                <StatusDashboard />
              </ProtectedRoute>
            }
          />

          {/* Election-scoped Voting Ballot (registered voters for that election) */}
          <Route
            path="/elections/:electionId/voting"
            element={
              <ProtectedRoute registeredOnly>
                <VotingPage />
              </ProtectedRoute>
            }
          />

          {/* Election Administrator Setup Checklist (per election) — superadmin only */}
          <Route
            path="/elections/:electionId/setup"
            element={
              <ProtectedRoute adminOnly>
                <ElectionSetup />
              </ProtectedRoute>
            }
          />

          {/* Election Administrator Dashboard (per election) — superadmin only */}
          <Route
            path="/elections/:electionId/admin"
            element={
              <ProtectedRoute adminOnly>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          {/* Registration Verifier Dashboard (per election) — verifier or superadmin only */}
          <Route
            path="/elections/:electionId/verifier"
            element={
              <ProtectedRoute verifierOnly>
                <VerifierDashboard />
              </ProtectedRoute>
            }
          />

          {/* Election Results (public) */}
          <Route
            path="/elections/:electionId/results"
            element={<ElectionResults />}
          />

          {/* Verifier self-registration (public invite link) */}
          <Route path="/verifier/register" element={<VerifierRegister />} />

          {/* Catch-all */}
          <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
        </Routes>
      </div>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Toaster position="top-right" />
      <AppContent />
    </BrowserRouter>
  );
}

export default App;
