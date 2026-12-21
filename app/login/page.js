"use client";

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Smartphone,
  AlertCircle,
  CheckCircle2,
  Download,
} from 'lucide-react';
import { resolvePostAuthRoute, useAuth } from '../context/AuthContext';
import { usePwaInstall } from '../context/PwaInstallContext';
import BrandLogo from '../components/music/BrandLogo';
import AuthMethodsSkeleton from '../components/auth/AuthMethodsSkeleton';

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
      />
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.8c-.2-.8-.4-1.8-.4-2.8s.2-2 .4-2.8L1.6 6.4C.6 8.1 0 10 0 12s.6 3.9 1.6 5.6l3.7-2.8z"
      />
      <path
        fill="#34A853"
        d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 20.4 7.4 23 12 23z"
      />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#1877F2" />
      <path
        fill="#FFFFFF"
        d="M15.4 12.6l.5-3h-2.9V7.7c0-.8.4-1.6 1.7-1.6H16V3.5s-1.2-.2-2.3-.2c-2.4 0-3.9 1.4-3.9 4v2.3H7.2v3h2.6v7.3c.5.1 1.1.1 1.6.1s1.1 0 1.6-.1v-7.3h2.4z"
      />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white" aria-hidden="true">
      <path d="M16.37 12.84c-.02-2.16 1.77-3.2 1.85-3.25-1.01-1.48-2.58-1.68-3.14-1.7-1.32-.14-2.6.79-3.28.79-.68 0-1.72-.77-2.83-.75-1.45.02-2.8.85-3.55 2.15-1.52 2.64-.39 6.54 1.09 8.68.72 1.05 1.59 2.22 2.72 2.18 1.1-.04 1.51-.71 2.84-.71 1.32 0 1.7.71 2.85.69 1.18-.02 1.92-1.06 2.64-2.11.83-1.22 1.17-2.41 1.19-2.47-.03-.01-2.31-.89-2.38-3.5zm-2.18-6.43c.6-.73 1-1.74.89-2.75-.86.03-1.91.57-2.53 1.3-.55.64-1.04 1.67-.91 2.66.96.08 1.95-.49 2.55-1.21z" />
    </svg>
  );
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTarget = searchParams?.get('redirect') || '/musics';

  const {
    currentUser,
    userProfile,
    loading: authLoading,
    redirectPending,
    redirectTargetAfterAuth,
    authError,
    authSettings,
    authSettingsLoaded,
    refreshAuthSettings,
    clearAuthError,
    authenticateWithEmail,
    signInWithGoogle,
    signInWithFacebook,
    signInWithApple,
    createRecaptchaVerifier,
    sendPhoneOtp,
    sendPasswordReset,
    logout,
  } = useAuth();
  const { isInstalled, installReady } = usePwaInstall();

  const [mode, setMode] = useState('email'); // 'email' | 'password' | 'phone' | 'forgot' | '2fa'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState(null);
  const [twoFactorOtp, setTwoFactorOtp] = useState('');
  const [twoFactorEmail, setTwoFactorEmail] = useState('');
  const [otpAutoSentForUid, setOtpAutoSentForUid] = useState('');

  const [busy, setBusy] = useState(false);
  const [activeProvider, setActiveProvider] = useState('');
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    void refreshAuthSettings?.();
  }, [refreshAuthSettings]);

  useEffect(() => {
    if (mode === 'phone' && authSettingsLoaded && authSettings?.methods?.phone !== true) {
      setMode('email');
      setConfirmationResult(null);
    }
  }, [mode, authSettingsLoaded, authSettings?.methods?.phone]);

  useEffect(() => {
    if (authError) {
      setError(authError);
    }
  }, [authError]);

  const requestLogin2FAOtp = async (targetEmail) => {
    const res = await fetch('/api/auth/otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'send',
        email: targetEmail,
        purpose: 'login-2fa',
      }),
    });
    const data = await res.json();
    if (!res.ok || !data?.success) {
      throw new Error(data?.error || 'Could not send 8-digit 2FA verification email.');
    }
    setInfoMsg(`An 8-digit 2FA verification code has been sent to ${targetEmail}.`);
    return data;
  };

  useEffect(() => {
    if (authLoading || redirectPending || !currentUser || userProfile === null) return;
    let verified2FA = false;
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(`gs_2fa_verified_${currentUser.uid}`);
        const signInStamp = currentUser.metadata?.lastSignInTime || 'verified';
        verified2FA = Boolean(saved && (saved === signInStamp || saved === 'verified'));
      } catch {}
    }

    if (userProfile.twoFactorEnabled && !verified2FA) {
      const targetEmail = (userProfile.email || currentUser.email || email || '').trim();
      setTwoFactorEmail(targetEmail);
      setMode('2fa');
      if (otpAutoSentForUid !== currentUser.uid && targetEmail) {
        setOtpAutoSentForUid(currentUser.uid);
        requestLogin2FAOtp(targetEmail).catch((err) => {
          setError(err?.message || 'Unable to send 2FA verification email.');
        });
      }
      return;
    }

    router.replace(resolvePostAuthRoute(userProfile, redirectTargetAfterAuth || redirectTarget));
  }, [authLoading, redirectPending, currentUser, userProfile, router, redirectTarget, redirectTargetAfterAuth, email, otpAutoSentForUid]);

  const handleEmailContinue = (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    setMode('password');
  };

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    clearAuthError?.();
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setBusy(true);
    try {
      const { user, profile } = await authenticateWithEmail({ email, password });
      if (profile?.twoFactorEnabled) {
        const targetEmail = (profile.email || user.email || email).trim();
        setOtpAutoSentForUid(user.uid);
        setTwoFactorEmail(targetEmail);
        setTwoFactorOtp('');
        setMode('2fa');
        await requestLogin2FAOtp(targetEmail);
        return;
      }
      router.replace(resolvePostAuthRoute(profile, redirectTarget));
    } catch (err) {
      setError(err?.message || 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSocialLogin = async (fn, providerName = 'google') => {
    setError('');
    setInfoMsg('');
    clearAuthError?.();
    setActiveProvider(providerName);
    setBusy(true);
    let redirectTimeout = null;
    try {
      const res = await fn({ redirectTo: redirectTarget });
      if (!res || res.ignoredDuplicate) return;
      if (res.redirecting) {
        redirectTimeout = setTimeout(() => {
          setBusy(false);
          setActiveProvider('');
          setError('Authentication redirect timed out. Please try again.');
        }, 15000);
        return;
      }
      const { user, profile } = res;
      if (profile?.twoFactorEnabled) {
        const targetEmail = (profile.email || user.email || '').trim();
        setOtpAutoSentForUid(user.uid);
        setTwoFactorEmail(targetEmail);
        setTwoFactorOtp('');
        setMode('2fa');
        if (targetEmail) {
          await requestLogin2FAOtp(targetEmail);
        }
        return;
      }
      router.replace(resolvePostAuthRoute(profile, redirectTarget));
    } catch (err) {
      setError(err?.message || 'Could not sign in with selected provider.');
    } finally {
      if (!redirectTimeout) {
        setBusy(false);
        setActiveProvider('');
      }
    }
  };

  const handleVerify2FALogin = async (e) => {
    e.preventDefault();
    setError('');
    const cleanOtp = twoFactorOtp.trim();
    if (!/^\d{8}$/.test(cleanOtp)) {
      setError('Enter the 8-digit verification code from your email.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify',
          email: twoFactorEmail,
          otp: cleanOtp,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Invalid or expired 8-digit code.');
      }
      if (currentUser?.uid && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            `gs_2fa_verified_${currentUser.uid}`,
            currentUser.metadata?.lastSignInTime || 'verified'
          );
        } catch {}
      }
      router.replace(resolvePostAuthRoute(userProfile, redirectTarget));
    } catch (err) {
      setError(err?.message || '2FA verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    if (!phoneNumber.trim().startsWith('+')) {
      setError('Include country code with your phone number (e.g. +919876543210).');
      return;
    }
    setBusy(true);
    try {
      const verifier = createRecaptchaVerifier('login-recaptcha-container');
      const result = await sendPhoneOtp(phoneNumber, verifier);
      setConfirmationResult(result);
      setInfoMsg('Verification code sent via SMS.');
    } catch (err) {
      setError(err?.message || 'Unable to send SMS code.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!confirmationResult) return;
    setError('');
    setBusy(true);
    try {
      await confirmationResult.confirm(otpCode.trim());
    } catch (err) {
      setError(err?.message || 'Invalid verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter your account email address first.');
      return;
    }
    setError('');
    setInfoMsg('');
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setInfoMsg(`Password reset email sent to ${email.trim()}. Check your inbox.`);
    } catch (err) {
      setError(err?.message || 'Could not send reset email.');
    } finally {
      setBusy(false);
    }
  };

  if (redirectPending) {
    return (
      <div className="min-h-screen bg-[#121212] flex flex-col items-center justify-center gap-3 text-white">
        <Loader2 size={26} className="text-[#1ed760] animate-spin" />
        <p className="text-xs font-medium text-neutral-300">Completing sign-in...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#121212] text-white flex flex-col justify-between px-4 py-8 sm:py-12">
      <div id="login-recaptcha-container" />

      <div className="w-full max-w-[360px] mx-auto flex flex-col items-center">
        {/* Brand Icon */}
        <BrandLogo size={44} className="mb-5 shadow-md" />

        {/* Title */}
        <h1 className="text-[32px] sm:text-[38px] leading-tight font-black tracking-tight text-center text-white mb-7">
          Welcome back
        </h1>

        {error && (
          <div className="w-full mb-4 p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {infoMsg && (
          <div className="w-full mb-4 p-3 rounded-lg bg-[#1ed760]/15 border border-[#1ed760]/40 text-[#1ed760] text-xs flex items-start gap-2">
            <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
            <span>{infoMsg}</span>
          </div>
        )}

        {mode === 'email' && (
          <form onSubmit={handleEmailContinue} className="w-full space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-bold text-white mb-2">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder=""
                required
                className="w-full px-3.5 py-3 rounded-[4px] bg-[#121212] border border-[#727272] hover:border-white focus:border-white focus:outline-none text-sm text-white placeholder-neutral-400 transition"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3.5 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] active:scale-[0.99] text-black font-bold text-sm transition cursor-pointer disabled:opacity-60"
            >
              Continue
            </button>

            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setInfoMsg('');
                  setMode('forgot');
                }}
                className="text-xs font-bold text-neutral-300 hover:text-[#1ed760] underline cursor-pointer transition"
              >
                Forgot your password?
              </button>
            </div>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgotPassword} className="w-full space-y-4">
            <button
              type="button"
              onClick={() => {
                setMode('email');
                setError('');
                setInfoMsg('');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-400 hover:text-white cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Back to login</span>
            </button>

            <div>
              <label htmlFor="forgot-email" className="block text-xs font-bold text-white mb-2">
                Enter your email to reset password
              </label>
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@domain.com"
                required
                className="w-full px-3.5 py-3 rounded-[4px] bg-[#121212] border border-[#727272] hover:border-white focus:border-white focus:outline-none text-sm text-white placeholder-neutral-500 transition"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3.5 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black font-bold text-sm transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {busy && <Loader2 size={16} className="animate-spin" />}
              <span>Send Reset Link</span>
            </button>
          </form>
        )}

        {mode === 'password' && (
          <form onSubmit={handleEmailLogin} className="w-full space-y-4">
            <div className="flex items-center justify-between px-3 py-2.5 rounded-[4px] bg-white/[0.04] border border-white/10 text-xs">
              <span className="truncate text-neutral-200">{email}</span>
              <button
                type="button"
                onClick={() => {
                  setMode('email');
                  setPassword('');
                  setError('');
                }}
                className="text-[#1ed760] font-bold hover:underline shrink-0 ml-2 cursor-pointer"
              >
                Change
              </button>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-bold text-white mb-2">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  className="w-full px-3.5 py-3 pr-10 rounded-[4px] bg-[#121212] border border-[#727272] hover:border-white focus:border-white focus:outline-none text-sm text-white placeholder-neutral-500 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3.5 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] active:scale-[0.99] text-black font-bold text-sm transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {busy && <Loader2 size={16} className="animate-spin" />}
              <span>Log in</span>
            </button>

            <div className="text-center">
              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={busy}
                className="text-xs font-bold text-neutral-300 hover:text-white underline cursor-pointer"
              >
                Forgot your password?
              </button>
            </div>
          </form>
        )}

        {mode === '2fa' && (
          <form onSubmit={handleVerify2FALogin} className="w-full space-y-4">
            <div className="text-xs text-neutral-300 leading-relaxed">
              Two-factor authentication is enabled for{' '}
              <span className="font-bold text-white">{twoFactorEmail || 'your account'}</span>. Enter
              the 8-digit code sent to your email.
            </div>

            <div>
              <label htmlFor="login-2fa-otp" className="block text-xs font-bold text-white mb-2">
                8-digit verification code
              </label>
              <input
                id="login-2fa-otp"
                type="text"
                inputMode="numeric"
                maxLength={8}
                autoFocus
                value={twoFactorOtp}
                onChange={(e) => setTwoFactorOtp(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="12345678"
                required
                className="w-full px-3.5 py-3 rounded-[4px] bg-[#121212] border border-[#727272] focus:border-white focus:outline-none text-lg font-mono tracking-[0.25em] text-center text-white"
              />
            </div>

            <button
              type="submit"
              disabled={busy || twoFactorOtp.length !== 8}
              className="w-full py-3.5 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black font-bold text-sm transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {busy && <Loader2 size={16} className="animate-spin" />}
              <span>Verify &amp; Log in</span>
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                disabled={busy || !twoFactorEmail}
                onClick={() => {
                  setError('');
                  setBusy(true);
                  requestLogin2FAOtp(twoFactorEmail)
                    .catch((err) => setError(err?.message || 'Failed to resend OTP.'))
                    .finally(() => setBusy(false));
                }}
                className="font-bold text-neutral-300 hover:text-white underline cursor-pointer"
              >
                Resend 8-digit code
              </button>

              <button
                type="button"
                onClick={async () => {
                  await logout();
                  setOtpAutoSentForUid('');
                  setTwoFactorOtp('');
                  setInfoMsg('');
                  setError('');
                  setMode('email');
                }}
                className="font-bold text-neutral-400 hover:text-white cursor-pointer"
              >
                Use different account
              </button>
            </div>
          </form>
        )}

        {mode === 'phone' && (
          <div className="w-full space-y-4">
            <button
              type="button"
              onClick={() => {
                setMode('email');
                setConfirmationResult(null);
                setError('');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-400 hover:text-white cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Back to email login</span>
            </button>

            {!confirmationResult ? (
              <form onSubmit={handleSendOtp} className="space-y-4">
                <div>
                  <label htmlFor="login-phone" className="block text-xs font-bold text-white mb-2">
                    Phone number
                  </label>
                  <input
                    id="login-phone"
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+91 98765 43210"
                    required
                    className="w-full px-3.5 py-3 rounded-[4px] bg-[#121212] border border-[#727272] hover:border-white focus:border-white focus:outline-none text-sm text-white placeholder-neutral-500 transition"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3.5 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black font-bold text-sm transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {busy && <Loader2 size={16} className="animate-spin" />}
                  <span>Send verification code</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <label htmlFor="login-otp" className="block text-xs font-bold text-white mb-2">
                    Enter 6-digit SMS code
                  </label>
                  <input
                    id="login-otp"
                    type="text"
                    inputMode="numeric"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    required
                    className="w-full px-3.5 py-3 rounded-[4px] bg-[#121212] border border-[#727272] hover:border-white focus:border-white focus:outline-none text-sm text-white tracking-widest text-center placeholder-neutral-500 transition"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3.5 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black font-bold text-sm transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {busy && <Loader2 size={16} className="animate-spin" />}
                  <span>Verify &amp; Log in</span>
                </button>
              </form>
            )}
          </div>
        )}

        {(() => {
          if (!authSettingsLoaded) {
            return <AuthMethodsSkeleton count={2} />;
          }
          const m = authSettings?.methods || {};
          const showPhone = m.phone === true;
          const showGoogle = m.google === true;
          const showFacebook = m.facebook === true;
          const showApple = m.apple === true;
          const hasOptionalMethods = showPhone || showGoogle || showFacebook || showApple;
          if (!hasOptionalMethods) return null;

          return (
            <>
              {/* Divider */}
              <div className="my-5 text-xs font-bold text-neutral-300">or</div>

              {/* Social Auth Buttons (Spotify stacked pill layout) */}
              <div className="w-full space-y-2.5">
                {showPhone && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setInfoMsg('');
                      setError(
                        'Mobile number sign-in is currently not working or not available. Please continue with Email, Google, or Facebook.'
                      );
                    }}
                    className="w-full relative py-3 px-5 rounded-full border border-[#727272] hover:border-white text-sm font-bold text-white flex items-center justify-center transition cursor-pointer disabled:opacity-60"
                  >
                    <Smartphone size={18} className="absolute left-5 text-neutral-200" />
                    <span>Continue with phone number</span>
                  </button>
                )}

                {showGoogle && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSocialLogin(signInWithGoogle, 'google')}
                    className="w-full relative py-3 px-5 rounded-full border border-[#727272] hover:border-white text-sm font-bold text-white flex items-center justify-center transition cursor-pointer disabled:opacity-60"
                  >
                    <span className="absolute left-5 flex items-center">
                      {busy && activeProvider === 'google' ? (
                        <Loader2 size={18} className="animate-spin text-white" />
                      ) : (
                        <GoogleIcon />
                      )}
                    </span>
                    <span>{busy && activeProvider === 'google' ? 'Authenticating...' : 'Continue with Google'}</span>
                  </button>
                )}

                {showFacebook && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSocialLogin(signInWithFacebook, 'facebook')}
                    className="w-full relative py-3 px-5 rounded-full border border-[#727272] hover:border-white text-sm font-bold text-white flex items-center justify-center transition cursor-pointer disabled:opacity-60"
                  >
                    <span className="absolute left-5 flex items-center">
                      {busy && activeProvider === 'facebook' ? (
                        <Loader2 size={18} className="animate-spin text-white" />
                      ) : (
                        <FacebookIcon />
                      )}
                    </span>
                    <span>{busy && activeProvider === 'facebook' ? 'Authenticating...' : 'Continue with Facebook'}</span>
                  </button>
                )}

                {showApple && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setInfoMsg('');
                      setError(
                        'Apple sign-in is currently not working or not available. Please continue with Email, Google, or Facebook.'
                      );
                    }}
                    className="w-full relative py-3 px-5 rounded-full border border-[#727272] hover:border-white text-sm font-bold text-white flex items-center justify-center transition cursor-pointer disabled:opacity-60"
                  >
                    <span className="absolute left-5 flex items-center">
                      <AppleIcon />
                    </span>
                    <span>Continue with Apple</span>
                  </button>
                )}
              </div>
            </>
          );
        })()}

        {/* Footer Switch */}
        <div className="mt-10 text-center space-y-1.5">
          <p className="text-sm text-neutral-400">Don&apos;t have an account?</p>
          <Link
            href="/signup"
            className="inline-block text-sm font-bold text-white hover:text-[#1ed760] transition"
          >
            Sign up
          </Link>
        </div>

      </div>

      <footer className="mt-10 text-center text-[11px] text-neutral-500">
        GaneshSpace Music &bull; Personalized streaming experience
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#121212] flex items-center justify-center">
          <Loader2 size={24} className="text-[#1ed760] animate-spin" />
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
