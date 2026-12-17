import React, { useEffect, useState } from 'react';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { apiFetch, setInMemoryToken } from '../lib/api.ts';
import { signInWithGoogle } from '../lib/firebase.ts';
import type { AuthUser } from '../types/platform.ts';

interface AuthPortalProps {
  onAuthenticated: (user: AuthUser) => void;
  onNavigateHome: () => void;
}

export function AuthPortal({ onAuthenticated, onNavigateHome }: AuthPortalProps) {
  const [hasClaimedAdmin, setHasClaimedAdmin] = useState<boolean | null>(null);
  const [mode, setMode] = useState<'login' | 'claim'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiFetch<{ hasClaimedAdmin: boolean; envPasscodeConfigured: boolean }>('/api/auth/status')
      .then((res) => {
        setHasClaimedAdmin(res.hasClaimedAdmin);
        if (!res.hasClaimedAdmin) {
          setMode('claim');
        }
      })
      .catch(() => setHasClaimedAdmin(true));
  }, []);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'claim' ? '/api/auth/bootstrap' : '/api/auth/login';
      const payload =
        mode === 'claim'
          ? { name: name.trim() || 'PR CREATIONS Admin', email, password }
          : { email, password };
      const res = await apiFetch<{ token: string; user: AuthUser }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setInMemoryToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
      setInMemoryToken(null);
      const res = await apiFetch<{ user: AuthUser }>('/api/auth/firebase', { method: 'POST' });
      onAuthenticated(res.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (msg.includes('auth/unauthorized-domain')) {
        setError(
          'This deployed domain is not yet added to Firebase Authorized Domains. Please sign in with your Email & Password above.',
        );
      } else if (msg.includes('auth/popup-blocked') || msg.includes('auth/popup-closed-by-user')) {
        setError(
          'Google sign-in popup was blocked or closed. Allow popups or sign in directly with Email & Password above.',
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0F] text-white flex flex-col justify-between px-4 py-8">
      <div className="max-w-md w-full mx-auto">
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-2 text-sm text-[#A1A1AA] hover:text-white mb-8"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to PR CREATIONS Directory
        </button>

        <div className="bg-[#15151C] border border-white/10 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[#B7FF3C]">
              <ShieldCheck className="w-4 h-4" />
              <span>PR CREATIONS Multi-Gym Platform</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              {mode === 'claim' ? 'Initialize Agency Admin' : 'Staff & Agency Sign In'}
            </h1>
            <p className="text-sm text-[#A1A1AA]">
              {mode === 'claim'
                ? 'Set up the master PR CREATIONS Super Admin account and provision Aesthetics Gym Purnea.'
                : 'Sign in with your PR CREATIONS, Gym Owner, or Trainer credentials.'}
            </p>
          </div>

          {hasClaimedAdmin === false && (
            <div className="flex gap-1 p-1 bg-[#0B0B0F] rounded-lg border border-white/10">
              <button
                type="button"
                onClick={() => setMode('claim')}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
                  mode === 'claim' ? 'bg-[#B7FF3C] text-[#0B0B0F]' : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                First-Run Admin Claim
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
                  mode === 'login' ? 'bg-[#B7FF3C] text-[#0B0B0F]' : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                Existing Account
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-300"
            >
              {error}
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            {mode === 'claim' && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Admin Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Piyush · PR CREATIONS"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white focus:outline-none focus:border-[#B7FF3C]"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@prcreations.in"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white focus:outline-none focus:border-[#B7FF3C]"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                {mode === 'claim' ? 'Create Master Password (min 6 chars)' : 'Password'}
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white focus:outline-none focus:border-[#B7FF3C]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#B7FF3C] hover:bg-[#c5ff61] text-[#0B0B0F] font-semibold text-sm transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              {loading
                ? 'Authenticating...'
                : mode === 'claim'
                  ? 'Claim Admin & Launch Platform'
                  : 'Sign In to Dashboard'}
            </button>
          </form>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-white/10" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="px-2 bg-[#15151C] text-[#A1A1AA]">or</span>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#1C1C25] border border-white/10 hover:border-white/25 text-white text-sm font-medium transition-colors"
          >
            Continue with Google
          </button>
        </div>
      </div>

      <footer className="text-center text-xs text-[#A1A1AA] mt-8">
        PR CREATIONS · Role-Based Multi-Tenant Gym Operations Platform
      </footer>
    </div>
  );
}
