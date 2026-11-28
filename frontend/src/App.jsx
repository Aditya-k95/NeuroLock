import React from 'react';
import { UserProvider, useUser } from './context/UserContext';
import { LanguageProvider } from './context/LanguageContext';
import Dashboard from './pages/Dashboard';
import LoginPage from './pages/LoginPage';
import CyberLogo from './components/CyberLogo';

function AppContent() {
  const { isAuthenticated, isLoading } = useUser();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#07050d] flex items-center justify-center p-4">
        <div className="text-center">
          <div className="relative inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#151220] border border-purple-500/40 shadow-[0_0_25px_rgba(139,92,246,0.35)] mb-3 animate-pulse">
            <CyberLogo className="w-8 h-8" />
          </div>
          <h2 className="text-sm font-bold text-white tracking-wider flex items-center justify-center gap-1">
            NEURO<span className="text-purple-400">LOCK</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">Verifying authenticated session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <div className="min-h-screen bg-[#07050d]">
      <Dashboard />
    </div>
  );
}

export default function App() {
  return (
    <UserProvider>
      <LanguageProvider>
        <AppContent />
      </LanguageProvider>
    </UserProvider>
  );
}
