import React, { useState } from 'react';
import { Shield, Lock, Mail, ArrowRight, AlertTriangle, Eye, EyeOff, Sparkles, CheckCircle2 } from 'lucide-react';
import { useUser } from '../context/UserContext';
import CyberLogo from '../components/CyberLogo';

export default function LoginPage() {
  const { login } = useUser();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (!email || !password) {
      setErrorMessage('Please enter both email and password.');
      return;
    }

    setIsLoading(true);

    try {
      const result = await login(email, password);
      if (!result.success) {
        setErrorMessage(result.error || 'Authentication failed. Please verify credentials.');
      }
    } catch (err) {
      setErrorMessage('Network error connecting to authentication server.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#07050d] text-slate-100 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background radial glow effect */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[600px] bg-purple-600/10 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-10 left-10 w-96 h-96 bg-violet-600/10 rounded-full blur-[120px] pointer-events-none" />

      {/* Main Login Card */}
      <div className="w-full max-w-md relative z-10">
        
        {/* Brand Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-3xl bg-[#151220] border border-purple-500/40 shadow-[0_0_30px_rgba(139,92,246,0.35)] mb-4">
            <CyberLogo className="w-9 h-9" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white flex items-center justify-center">
            NEURO<span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-violet-500">LOCK</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1 font-medium">
            AI-Powered Cybersecurity Platform
          </p>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 mt-2.5 rounded-full bg-purple-500/10 border border-purple-500/30 text-[11px] text-purple-300 font-medium">
            <Shield className="w-3 h-3 text-purple-400" />
            <span>Authenticated SOC Portal</span>
          </div>
        </div>

        {/* Card Body */}
        <div className="bg-[#151220]/95 backdrop-blur-2xl border border-purple-500/30 rounded-3xl p-6 sm:p-8 shadow-2xl relative">
          
          <h2 className="text-base font-bold text-white mb-1">Sign in to Threat Radar</h2>
          <p className="text-xs text-slate-400 mb-6">
            Enter your authorized operator credentials to access monitoring & telemetry
          </p>

          {/* Error Alert */}
          {errorMessage && (
            <div className="mb-5 p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 flex items-start gap-2.5 text-xs text-rose-300 animate-fadeIn">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Work Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@enterprise.in"
                  required
                  autoComplete="email"
                  className="w-full h-11 pl-10 pr-4 bg-[#100d1c] border border-[#231d38] rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500/60 focus:ring-1 focus:ring-purple-500/40 transition-all shadow-inner"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                  autoComplete="current-password"
                  className="w-full h-11 pl-10 pr-10 bg-[#100d1c] border border-[#231d38] rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500/60 focus:ring-1 focus:ring-purple-500/40 transition-all shadow-inner"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors p-1"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-11 mt-2 rounded-xl bg-gradient-to-r from-purple-600 to-violet-600 text-white font-bold text-xs hover:from-purple-500 hover:to-violet-500 shadow-[0_0_20px_rgba(139,92,246,0.35)] hover:shadow-[0_0_25px_rgba(139,92,246,0.5)] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer active:scale-[0.98]"
            >
              {isLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Verifying Credentials...</span>
                </>
              ) : (
                <>
                  <span>Sign In to Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Quick Demo Helper Hint */}
          <div className="mt-6 pt-5 border-t border-[#231d38] text-[11px] text-slate-400">
            <div className="flex items-center gap-1.5 text-purple-300 font-semibold mb-1.5">
              <Sparkles className="w-3.5 h-3.5 text-yellow-300" />
              <span>Initial Account Provisioning</span>
            </div>
            <p className="leading-relaxed text-slate-400 text-[11px]">
              Provision your initial Owner account using the secure one-time CLI utility:
            </p>
            <div className="mt-2 p-2 rounded-lg bg-[#0b0914] border border-white/5 font-mono text-[10px] text-purple-300 overflow-x-auto">
              node backend/scripts/createOwner.js --email="owner@enterprise.in" --password="Password123!"
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="text-center mt-6 text-xs text-slate-500">
          NeuroLock Threat Radar • Role-Enforced SOC Architecture
        </div>

      </div>
    </div>
  );
}
