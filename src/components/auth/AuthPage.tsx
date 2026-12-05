import React, { useEffect, useId, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
} from 'lucide-react';
import { supabase } from '../../services/supabase';
import { useAppStore } from '../../store/useAppStore';
import { CadenceLogo } from '../common/CadenceLogo';

type AuthMode = 'signin' | 'signup' | 'forgot' | 'recovery';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AuthPage: React.FC = () => {
  const {
    isCloudEnabled,
    passwordRecoveryMode,
    clearPasswordRecovery,
    setActiveNav,
    pushToast,
  } = useAppStore();

  const [mode, setMode] = useState<AuthMode>(passwordRecoveryMode ? 'recovery' : 'signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isBusy = busy || oauthBusy;

  const emailId = useId();
  const passwordId = useId();
  const confirmPasswordId = useId();

  useEffect(() => {
    if (passwordRecoveryMode) {
      setMode('recovery');
      setErrorMsg(null);
      setSuccessMsg('Enter a new password for your account.');
    }
  }, [passwordRecoveryMode]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listenerPromise = Browser.addListener('browserFinished', () => {
      setOauthBusy(false);
    });
    return () => {
      void listenerPromise.then((handle) => handle.remove());
    };
  }, []);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg(null);
    setSuccessMsg(null);
    setPassword('');
    setConfirmPassword('');
  };

  const validate = (): string | null => {
    if (!isCloudEnabled || !supabase) {
      return 'Cloud authentication is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.';
    }

    if (mode !== 'recovery') {
      const trimmed = email.trim();
      if (!trimmed) return 'Please enter your email address.';
      if (!EMAIL_REGEX.test(trimmed)) return 'Please enter a valid email address.';
    }

    if (mode === 'forgot') return null;

    if (!password) return 'Please enter your password.';
    if ((mode === 'signup' || mode === 'recovery') && password.length < 6) {
      return 'Password must be at least 6 characters long.';
    }
    if ((mode === 'signup' || mode === 'recovery') && password !== confirmPassword) {
      return 'Passwords do not match.';
    }

    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const validationError = validate();
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    if (!supabase) return;

    const trimmedEmail = email.trim();
    setBusy(true);

    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        pushToast('Signed in successfully');
        setActiveNav({ kind: 'today' });
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/#/login`,
          },
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (data.session) {
          pushToast('Account created! Welcome to Cadence.');
          setActiveNav({ kind: 'today' });
        } else {
          setSuccessMsg(
            `Account created for ${trimmedEmail}. Please check your email inbox to confirm your account before signing in.`
          );
          setPassword('');
          setConfirmPassword('');
        }
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
          redirectTo: `${window.location.origin}/#/login`,
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        setSuccessMsg(
          `Password reset link sent to ${trimmedEmail}. Please check your inbox and spam folder.`
        );
      } else if (mode === 'recovery') {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        clearPasswordRecovery();
        pushToast('Password updated successfully');
        setActiveNav({ kind: 'today' });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!isCloudEnabled || !supabase) {
      setErrorMsg(
        'Cloud authentication is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.'
      );
      return;
    }

    setOauthBusy(true);
    try {
      if (Capacitor.isNativePlatform()) {
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: 'com.cadence.app://login-callback',
            skipBrowserRedirect: true,
          },
        });
        if (error) {
          setErrorMsg(error.message);
          setOauthBusy(false);
          return;
        }
        if (data?.url) {
          await Browser.open({ url: data.url });
        } else {
          setErrorMsg('Unable to start Google sign-in: missing OAuth URL.');
          setOauthBusy(false);
        }
      } else {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: window.location.origin,
          },
        });
        if (error) {
          setErrorMsg(error.message);
          setOauthBusy(false);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to start Google sign-in.');
      setOauthBusy(false);
    }
  };

  const heading =
    mode === 'signin'
      ? 'Welcome back'
      : mode === 'signup'
      ? 'Create your account'
      : mode === 'forgot'
      ? 'Reset your password'
      : 'Set a new password';

  const subtitle =
    mode === 'signin'
      ? 'Sign in to access your synced tasks, habits, and AI planner.'
      : mode === 'signup'
      ? 'Start syncing your workspace across devices with Supabase.'
      : mode === 'forgot'
      ? 'Enter your email and we will send you a password reset link.'
      : 'Choose a strong password of at least 6 characters.';

  return (
    <div className="bg-pattern-mesh flex min-h-screen w-full flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 py-8 text-[var(--text-primary)]">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <CadenceLogo
            size="lg"
            layout="stacked"
            subtitle="Free-forever AI Productivity & Personal Planner"
          />
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-float)] space-y-5">
          {(mode === 'signin' || mode === 'signup') && (
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-elevated)] p-1 text-xs font-semibold"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                disabled={isBusy}
                onClick={() => switchMode('signin')}
                className={`rounded-lg py-2 transition ${
                  mode === 'signin'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                disabled={isBusy}
                onClick={() => switchMode('signup')}
                className={`rounded-lg py-2 transition ${
                  mode === 'signup'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Sign Up
              </button>
            </div>
          )}

          <div>
            <h1 className="text-lg font-bold text-[var(--text-primary)]">{heading}</h1>
            <p className="mt-1 text-xs text-[var(--text-muted)]">{subtitle}</p>
          </div>

          {!isCloudEnabled && (
            <div
              role="status"
              className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300 space-y-2"
            >
              <p className="font-medium text-amber-600 dark:text-amber-300">
                Supabase environment variables are not set. The app is running in local IndexedDB mode.
              </p>
              <button
                type="button"
                onClick={() => setActiveNav({ kind: 'today' })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-elevated)] px-3 py-1.5 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Local Workspace
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4 text-xs">
            {mode !== 'recovery' && (
              <div className="space-y-1.5">
                <label htmlFor={emailId} className="block font-medium text-[var(--text-secondary)]">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    id={emailId}
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {mode !== 'forgot' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor={passwordId} className="font-medium text-[var(--text-secondary)]">
                    {mode === 'recovery' ? 'New password' : 'Password'}
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    id={passwordId}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder={mode === 'signin' ? 'Enter your password' : 'At least 6 characters'}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-9 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {(mode === 'signup' || mode === 'recovery') && (
              <div className="space-y-1.5">
                <label htmlFor={confirmPasswordId} className="block font-medium text-[var(--text-secondary)]">
                  Confirm password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    id={confirmPasswordId}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Re-enter your password"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isBusy || !isCloudEnabled}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'signin' && (busy ? 'Signing in...' : 'Sign In')}
              {mode === 'signup' && (busy ? 'Creating account...' : 'Create Account')}
              {mode === 'forgot' && (busy ? 'Sending reset link...' : 'Send Reset Link')}
              {mode === 'recovery' && (busy ? 'Updating password...' : 'Update Password')}
            </button>
          </form>

          {(mode === 'signin' || mode === 'signup') && (
            <>
              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-[var(--border-subtle)]" />
                <span className="mx-3 shrink-0 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  or
                </span>
                <div className="flex-grow border-t border-[var(--border-subtle)]" />
              </div>

              <button
                type="button"
                disabled={isBusy || !isCloudEnabled}
                onClick={() => void handleGoogleSignIn()}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {oauthBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                )}
                <span>{oauthBusy ? 'Redirecting to Google...' : 'Continue with Google'}</span>
              </button>
            </>
          )}

          {(mode === 'forgot' || mode === 'recovery') && (
            <div className="border-t border-[var(--border-subtle)] pt-3 text-center">
              <button
                type="button"
                onClick={() => {
                  clearPasswordRecovery();
                  switchMode('signin');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Sign In
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
