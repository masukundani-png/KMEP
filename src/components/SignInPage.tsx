import React, { useState } from 'react';

interface SignInPageProps {
  initialMode?: 'signin' | 'signup';
  onSignIn: (email: string, password: string) => void;
  onSignUp: (displayName: string, email: string, password: string) => void;
  onResetPassword: (email: string) => void;
  onTryDemo: () => void;
  liveMode?: boolean;
  onBack: () => void;
  signingIn: boolean;
  authError: string | null;
  authNotice: string | null;
}

const labelCls = 'block text-[11px] font-mono uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400 mb-2';
const inputCls =
  'w-full px-4 py-3 text-sm rounded-lg border border-slate-300 dark:border-slate-800 bg-white dark:bg-[#07090D] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/60';

export function SignInPage({
  initialMode = 'signin',
  onSignIn,
  onSignUp,
  onResetPassword,
  onTryDemo,
  liveMode = false,
  onBack,
  signingIn,
  authError,
  authNotice,
}: SignInPageProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'signin') onSignIn(email, password);
    else onSignUp(displayName, email, password);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#F5F7FA] dark:bg-[#03050A] text-slate-900 dark:text-slate-100 bg-architectural-grid">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1014] p-10 shadow-2xl shadow-cyan-500/5">
        <div className="flex items-center gap-4 mb-8">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-sky-400 to-violet-500 flex items-center justify-center text-slate-950 font-bold text-lg">
            K
          </div>
          <div>
            <div className="text-xl font-semibold tracking-[0.3em]">KME</div>
            <div className="text-[11px] font-mono uppercase tracking-[0.15em] text-cyan-600 dark:text-cyan-400">
              {mode === 'signin' ? 'Sign in to your workspace' : 'Create your account'}
            </div>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-5">
          {authError && (
            <div role="alert" className="p-3 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
              {authError}
            </div>
          )}
          {authNotice && (
            <div role="status" className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-sm text-emerald-700 dark:text-emerald-300">
              {authNotice}
            </div>
          )}

          {mode === 'signup' && (
            <div>
              <label htmlFor="su-name" className={labelCls}>Full name</label>
              <input id="su-name" type="text" required maxLength={80} autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className={inputCls} />
            </div>
          )}
          <div>
            <label htmlFor="su-email" className={labelCls}>Email</label>
            <input id="su-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="su-pass" className={labelCls}>Password</label>
            <input id="su-pass" type="password" required minLength={6} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
          </div>

          <button
            type="submit"
            disabled={signingIn}
            className="w-full py-3.5 rounded-lg bg-gradient-to-r from-cyan-600 to-violet-600 text-white text-sm font-semibold hover:brightness-110 disabled:opacity-60 transition cursor-pointer"
          >
            {signingIn ? 'Please wait...' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        {!liveMode && (
        <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
          KME demo account (works in every KME app): <span className="font-mono">owner@kme.app</span> /{' '}
          <span className="font-mono">demo1234</span>
        </p>
        )}

        <div className="mt-6 flex flex-col items-center gap-2 text-xs font-mono">
          {mode === 'signin' && (
            <button type="button" onClick={() => onResetPassword(email)} className="text-slate-500 dark:text-slate-400 underline cursor-pointer">
              Forgot password?
            </button>
          )}
          {!liveMode && <button type="button" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')} className="text-slate-500 dark:text-slate-400 underline cursor-pointer">
            {mode === 'signin' ? 'Need an account? Create one' : 'Already have an account? Sign in'}
          </button>}
          {!liveMode && <button type="button" onClick={onTryDemo} className="text-slate-500 dark:text-slate-400 underline cursor-pointer">
            Try the demo (no sign-in)
          </button>}
          <button type="button" onClick={onBack} className="text-slate-400 dark:text-slate-500 hover:underline cursor-pointer">
            ← Back to home
          </button>
        </div>
      </div>
    </div>
  );
}
