import React, { useState } from 'react';
import { LogIn, Mail, UserCheck, X } from 'lucide-react';
import {
  auth,
  createUserWithEmailAndPassword,
  googleProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from '../lib/firebase';
import { BrandLogo } from './BrandLogo';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onGuestNameSubmit: (name: string) => void;
  currentUsername: string;
  isGuest: boolean;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  onGuestNameSubmit,
  currentUsername,
  isGuest,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [guestName, setGuestName] = useState(currentUsername);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleGoogle = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) {
      setError('Enter a valid email and at least 6 characters for password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim() });
        }
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication error.';
      if (msg.includes('operation-not-allowed')) {
        setError('Email/Password sign-in is disabled in Firebase Console; please use Google Sign-In or Guest Mode.');
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#14171f] border border-white/15 p-6 text-[#f4f1ea] flex flex-col gap-4 relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 text-slate-400 hover:text-white cursor-pointer"
          aria-label="Close sign in dialog"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex flex-col items-center text-center gap-2 pt-1">
          <BrandLogo variant="main" size={38} />
          <h2 className="font-display text-2xl font-semibold mt-1">Welcome to SB Chess</h2>
          <p className="text-xs text-slate-400">
            Sync your saved games, cloud ratings, and tournament entries across devices.
          </p>
        </div>

        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300">
            {error}
          </div>
        )}

        {!isGuest && auth.currentUser ? (
          <div className="flex flex-col gap-3 p-4 rounded-xl bg-white/5 border border-white/10 text-xs">
            <p className="text-slate-300">
              Signed in as <strong className="text-white">{auth.currentUser.email || auth.currentUser.displayName}</strong>
            </p>
            <button
              type="button"
              onClick={async () => {
                await signOut(auth);
                onClose();
              }}
              className="py-2 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white font-semibold cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="w-full py-2.5 rounded-xl bg-[#d4af37] text-slate-950 font-semibold text-sm hover:bg-[#e5c158] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <LogIn className="w-4 h-4" />
              Continue with Google
            </button>

            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <div className="h-px flex-1 bg-white/10" />
              <span>OR EMAIL ACCOUNT</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            <form onSubmit={handleEmailAuth} className="flex flex-col gap-2.5">
              {mode === 'register' && (
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Player Username"
                  className="px-3 py-2 rounded-lg bg-[#0d1016] border border-white/10 text-xs"
                />
              )}
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="px-3 py-2 rounded-lg bg-[#0d1016] border border-white/10 text-xs"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 chars)"
                className="px-3 py-2 rounded-lg bg-[#0d1016] border border-white/10 text-xs"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
                {mode === 'login' ? 'Sign In with Email' : 'Create Account'}
              </button>
              <button
                type="button"
                onClick={() => setMode((m) => (m === 'login' ? 'register' : 'login'))}
                className="text-[11px] text-amber-400 hover:underline cursor-pointer"
              >
                {mode === 'login' ? 'Need an account? Register here' : 'Already have an account? Sign in'}
              </button>
            </form>

            <div className="pt-3 border-t border-white/10 flex flex-col gap-2">
              <span className="text-[11px] text-slate-400">Or continue locally as Guest:</span>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Guest display name"
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#0d1016] border border-white/10 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    onGuestNameSubmit(guestName.trim() || 'Club Player');
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                  Use Guest
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
