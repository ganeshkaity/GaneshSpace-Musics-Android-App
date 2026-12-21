"use client";

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  Eye,
  EyeOff,
  Loader2,
  Smartphone,
  Download,
  X,
} from 'lucide-react';
import { isProfileDetailsComplete, resolvePostAuthRoute, useAuth } from '../context/AuthContext';
import { evaluatePasswordRules } from '../lib/auth/authSettings';
import { usePwaInstall } from '../context/PwaInstallContext';
import BrandLogo from '../components/music/BrandLogo';
import AuthMethodsSkeleton from '../components/auth/AuthMethodsSkeleton';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const GENDER_OPTIONS = [
  'Man',
  'Woman',
  'Non-binary',
  'Something else',
  'Prefer not to say',
];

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

function SignupPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams?.get('redirect') || '/musics';
  const safeRedirectTarget =
    redirectParam.startsWith('/') &&
    !redirectParam.startsWith('//') &&
    redirectParam !== '/login' &&
    redirectParam !== '/signup'
      ? redirectParam
      : '/musics';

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
    signUpWithEmail,
    signInWithGoogle,
    signInWithFacebook,
    signInWithApple,
    createRecaptchaVerifier,
    sendPhoneOtp,
    updateUserProfile,
  } = useAuth();
  const { isInstalled, installReady } = usePwaInstall();

  // Steps: 'email' (Img 2) -> 'password' -> 'details' (Step 1 of 2, Img 3) -> 'terms' (Step 2 of 2, Img 4)
  // Plus 'phone' sub-mode when choosing Sign up with phone number
  const [step, setStep] = useState('email');
  const [socialSignupActive, setSocialSignupActive] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Step 1 of 2 fields (Image 3)
  const [displayName, setDisplayName] = useState('');
  const [dobYear, setDobYear] = useState('');
  const [dobMonth, setDobMonth] = useState('');
  const [dobDay, setDobDay] = useState('');
  const [gender, setGender] = useState('');
  const [showDobInfo, setShowDobInfo] = useState(false);

  // Step 2 of 2 fields (Image 4)
  const [marketingOptOut, setMarketingOptOut] = useState(false);
  const [shareData, setShareData] = useState(false);
  const [enable2FA, setEnable2FA] = useState(false);
  const [twoFactorOtp, setTwoFactorOtp] = useState('');
  const [twoFactorInfo, setTwoFactorInfo] = useState('');
  const [pendingSignupData, setPendingSignupData] = useState(null);

  // Phone OTP fields
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState(null);

  const [busy, setBusy] = useState(false);
  const [activeProvider, setActiveProvider] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    void refreshAuthSettings?.();
  }, [refreshAuthSettings]);

  useEffect(() => {
    if (step === 'phone' && authSettingsLoaded && authSettings?.methods?.phone !== true) {
      setStep('email');
      setConfirmationResult(null);
    }
  }, [step, authSettingsLoaded, authSettings?.methods?.phone]);

  useEffect(() => {
    if (authError) {
      setError(authError);
    }
  }, [authError]);

  useEffect(() => {
    if (authLoading || redirectPending || !currentUser || userProfile === null) return;

    const effectiveTarget = redirectTargetAfterAuth || safeRedirectTarget;
    let verified2FA = false;
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(`gs_2fa_verified_${currentUser.uid}`);
        const signInStamp = currentUser.metadata?.lastSignInTime || 'verified';
        verified2FA = Boolean(saved && (saved === signInStamp || saved === 'verified'));
      } catch {}
    }

    if (userProfile.twoFactorEnabled && !verified2FA) {
      router.replace(`/login?redirect=${encodeURIComponent(effectiveTarget)}`);
      return;
    }

    if (userProfile.onboardingCompleted) {
      router.replace(effectiveTarget);
      return;
    }
    if (isProfileDetailsComplete(userProfile)) {
      router.replace('/preferences');
      return;
    }
    // If OAuth / Phone / Email user still needs Step 1 of 2 & Step 2 of 2
    if (!socialSignupActive && (step === 'email' || step === 'password')) {
      setSocialSignupActive(true);
      setEmail(currentUser.email || userProfile.email || '');
      setDisplayName(currentUser.displayName || userProfile.displayName || '');
      setStep('details');
    }
  }, [authLoading, redirectPending, currentUser, userProfile, router, socialSignupActive, step, redirectTargetAfterAuth, safeRedirectTarget]);

  const passwordEvaluation = useMemo(
    () => evaluatePasswordRules(password, authSettings?.passwordRules),
    [password, authSettings?.passwordRules]
  );

  const handleEmailNext = (e) => {
    e.preventDefault();
    setError('');
    const clean = email.trim();
    if (!clean || !clean.includes('@')) {
      setError('This email is invalid. Make sure it is written like example@email.com');
      return;
    }
    setStep('password');
  };

  const handlePasswordNext = async (e) => {
    e.preventDefault();
    setError('');
    clearAuthError?.();
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setBusy(true);
    try {
      const { user, profile } = await authenticateWithEmail({
        email,
        password,
        validateNewPassword: true,
      });

      if (profile?.twoFactorEnabled) {
        router.replace(`/login?redirect=${encodeURIComponent(safeRedirectTarget)}`);
        return;
      }

      if (isProfileDetailsComplete(profile)) {
        router.replace(resolvePostAuthRoute(profile, safeRedirectTarget));
        return;
      }

      setSocialSignupActive(true);
      setEmail(user?.email || email.trim());
      setDisplayName((prev) => prev || user?.displayName || profile?.displayName || '');
      setStep('details');
    } catch (err) {
      setError(err?.message || 'Unable to verify credentials.');
    } finally {
      setBusy(false);
    }
  };

  const handleDetailsNext = (e) => {
    e.preventDefault();
    setError('');
    if (!displayName.trim()) {
      setError('Enter a name for your profile.');
      return;
    }
    const yearNum = Number(dobYear);
    const dayNum = Number(dobDay);
    if (!dobYear || yearNum < 1900 || yearNum > new Date().getFullYear() - 5) {
      setError('Please enter a valid 4-digit birth year.');
      return;
    }
    if (!dobMonth) {
      setError('Please select your birth month.');
      return;
    }
    if (!dobDay || dayNum < 1 || dayNum > 31) {
      setError('Please enter a valid day of birth (1–31).');
      return;
    }
    if (!gender) {
      setError('Select your gender.');
      return;
    }
    setStep('terms');
  };

  const completeAccountCreation = async ({ dob, twoFactorEnabled }) => {
    if (socialSignupActive && currentUser) {
      await updateUserProfile({
        email: email.trim() || currentUser.email || '',
        displayName: displayName.trim(),
        dob,
        gender,
        marketingOptOut,
        shareData,
        twoFactorEnabled: Boolean(twoFactorEnabled),
        profileCompleted: true,
      });
      if (twoFactorEnabled && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            `gs_2fa_verified_${currentUser.uid}`,
            currentUser.metadata?.lastSignInTime || 'verified'
          );
        } catch {}
      }
    } else {
      await signUpWithEmail({
        email,
        password,
        displayName,
        dob,
        gender,
        marketingOptOut,
        shareData,
        twoFactorEnabled: Boolean(twoFactorEnabled),
      });
    }
    router.replace('/preferences');
  };

  const requestSignup2FAOtp = async (targetEmail) => {
    const res = await fetch('/api/auth/otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'send',
        email: targetEmail,
        purpose: 'signup-2fa',
      }),
    });
    const data = await res.json();
    if (!res.ok || !data?.success) {
      throw new Error(data?.error || 'Could not send 8-digit verification code to your email.');
    }
    return data;
  };

  const handleFinalSignup = async (e) => {
    e.preventDefault();
    setError('');
    const dob = {
      year: dobYear.trim(),
      month: dobMonth,
      day: dobDay.trim(),
    };

    if (enable2FA) {
      const targetEmail = (email || currentUser?.email || '').trim();
      if (!targetEmail || !targetEmail.includes('@')) {
        setError('A valid email address is required to turn on 2FA verification.');
        return;
      }
      setBusy(true);
      try {
        await requestSignup2FAOtp(targetEmail);
        setPendingSignupData({ email: targetEmail, dob });
        setTwoFactorOtp('');
        setTwoFactorInfo(`We sent an 8-digit verification code to ${targetEmail}.`);
        setStep('2fa');
      } catch (err) {
        setError(err?.message || 'Could not send 8-digit OTP email.');
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      await completeAccountCreation({ dob, twoFactorEnabled: false });
    } catch (err) {
      setError(err?.message || 'Could not finish creating your account.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerify2FASignup = async (e) => {
    e.preventDefault();
    if (!pendingSignupData) return;
    setError('');
    const cleanOtp = twoFactorOtp.trim();
    if (!/^\d{8}$/.test(cleanOtp)) {
      setError('Please enter the 8-digit verification code sent to your email.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify',
          email: pendingSignupData.email,
          otp: cleanOtp,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Invalid or expired 8-digit code.');
      }
      await completeAccountCreation({
        dob: pendingSignupData.dob,
        twoFactorEnabled: true,
      });
    } catch (err) {
      setError(err?.message || 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSocialSignup = async (fn, providerName = 'google') => {
    setError('');
    clearAuthError?.();
    setActiveProvider(providerName);
    setBusy(true);
    let redirectTimeout = null;
    try {
      const res = await fn({ redirectTo: safeRedirectTarget });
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
        router.replace(`/login?redirect=${encodeURIComponent(safeRedirectTarget)}`);
        return;
      }
      if (isProfileDetailsComplete(profile)) {
        router.replace(resolvePostAuthRoute(profile, safeRedirectTarget));
        return;
      }
      setSocialSignupActive(true);
      setEmail(user?.email || '');
      setDisplayName(user?.displayName || '');
      setStep('details');
    } catch (err) {
      setError(err?.message || 'Social sign-up failed.');
    } finally {
      if (!redirectTimeout) {
        setBusy(false);
        setActiveProvider('');
      }
    }
  };

  const handleSendPhoneOtp = async (e) => {
    e.preventDefault();
    setError('');
    if (!phoneNumber.trim().startsWith('+')) {
      setError('Include country code with your phone number (e.g. +919876543210).');
      return;
    }
    setBusy(true);
    try {
      const verifier = createRecaptchaVerifier('signup-recaptcha-container');
      const res = await sendPhoneOtp(phoneNumber, verifier);
      setConfirmationResult(res);
    } catch (err) {
      setError(err?.message || 'Failed to send SMS verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPhoneOtp = async (e) => {
    e.preventDefault();
    if (!confirmationResult) return;
    setError('');
    setBusy(true);
    try {
      const cred = await confirmationResult.confirm(otpCode.trim());
      setSocialSignupActive(true);
      setEmail(cred?.user?.email || '');
      setStep('details');
    } catch (err) {
      setError(err?.message || 'Invalid verification code.');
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
    <div className="min-h-screen bg-[#121212] text-white flex flex-col justify-between px-4 py-8 sm:py-10">
      <div id="signup-recaptcha-container" />

      <div className="w-full max-w-[400px] mx-auto flex flex-col items-center">
        {/* Top Brand Icon */}
        <BrandLogo size={44} className="mb-5 shadow-md" />

        {/* ============================================================
            SCREEN 0: SIGN UP TO START LISTENING (Matches Image 2)
        ============================================================ */}
        {step === 'email' && (
          <div className="w-full max-w-[340px] flex flex-col items-center">
            <h1 className="text-[32px] sm:text-[40px] leading-[1.1] font-black tracking-tight text-center text-white mb-8">
              Sign up to
              <br />
              start listening
            </h1>

            {error && (
              <div className="w-full mb-4 p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleEmailNext} className="w-full space-y-4">
              <div>
                <label htmlFor="signup-email" className="block text-xs font-bold text-white mb-2">
                  Email address
                </label>
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@domain.com"
                  required
                  className="w-full px-3.5 py-3 rounded-[4px] bg-[#121212] border border-[#727272] hover:border-white focus:border-white focus:outline-none text-sm text-white placeholder-neutral-500 transition"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] active:scale-[0.99] text-black font-bold text-sm transition cursor-pointer"
              >
                Next
              </button>
            </form>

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
                  <div className="my-5 text-xs font-bold text-neutral-300">or</div>

                  <div className="w-full space-y-2.5">
                    {showPhone && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setError(
                            'Mobile number sign-up is currently not working or not available. Please continue with Email, Google, or Facebook.'
                          );
                        }}
                        className="w-full relative py-3 px-5 rounded-full border border-[#727272] hover:border-white text-sm font-bold text-white flex items-center justify-center transition cursor-pointer disabled:opacity-60"
                      >
                        <Smartphone size={18} className="absolute left-5 text-neutral-200" />
                        <span>Sign up with phone number</span>
                      </button>
                    )}

                    {showGoogle && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSocialSignup(signInWithGoogle, 'google')}
                        className="w-full relative py-3 px-5 rounded-full border border-[#727272] hover:border-white text-sm font-bold text-white flex items-center justify-center transition cursor-pointer disabled:opacity-60"
                      >
                        <span className="absolute left-5 flex items-center">
                          {busy && activeProvider === 'google' ? (
                            <Loader2 size={18} className="animate-spin text-white" />
                          ) : (
                            <GoogleIcon />
                          )}
                        </span>
                        <span>{busy && activeProvider === 'google' ? 'Authenticating...' : 'Sign up with Google'}</span>
                      </button>
                    )}

                    {showFacebook && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSocialSignup(signInWithFacebook, 'facebook')}
                        className="w-full relative py-3 px-5 rounded-full border border-[#727272] hover:border-white text-sm font-bold text-white flex items-center justify-center transition cursor-pointer disabled:opacity-60"
                      >
                        <span className="absolute left-5 flex items-center">
                          {busy && activeProvider === 'facebook' ? (
                            <Loader2 size={18} className="animate-spin text-white" />
                          ) : (
                            <FacebookIcon />
                          )}
                        </span>
                        <span>{busy && activeProvider === 'facebook' ? 'Authenticating...' : 'Sign up with Facebook'}</span>
                      </button>
                    )}

                    {showApple && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setError(
                            'Apple sign-up is currently not working or not available. Please continue with Email, Google, or Facebook.'
                          )
                        }
                        className="w-full relative py-3 px-5 rounded-full border border-[#727272] hover:border-white text-sm font-bold text-white flex items-center justify-center transition cursor-pointer disabled:opacity-60"
                      >
                        <span className="absolute left-5 flex items-center">
                          <AppleIcon />
                        </span>
                        <span>Sign up with Apple</span>
                      </button>
                    )}
                  </div>
                </>
              );
            })()}

            <div className="mt-10 text-center space-y-1.5">
              <p className="text-sm text-neutral-400">Already have an account?</p>
              <Link
                href="/login"
                className="inline-block text-sm font-bold text-white hover:text-[#1ed760] transition"
              >
                Log in
              </Link>
            </div>
          </div>
        )}

        {/* ============================================================
            PHONE SIGNUP FLOW
        ============================================================ */}
        {step === 'phone' && (
          <div className="w-full max-w-[340px] space-y-5">
            <button
              type="button"
              onClick={() => {
                setStep('email');
                setConfirmationResult(null);
                setError('');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-400 hover:text-white cursor-pointer"
            >
              <ChevronLeft size={16} />
              <span>Back</span>
            </button>

            <h2 className="text-2xl font-black tracking-tight">Sign up with phone</h2>

            {error && (
              <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {!confirmationResult ? (
              <form onSubmit={handleSendPhoneOtp} className="space-y-4">
                <div>
                  <label htmlFor="signup-phone" className="block text-xs font-bold text-white mb-2">
                    Phone number
                  </label>
                  <input
                    id="signup-phone"
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+91 98765 43210"
                    required
                    className="w-full px-3.5 py-3 rounded-[4px] bg-[#121212] border border-[#727272] hover:border-white focus:border-white focus:outline-none text-sm text-white placeholder-neutral-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3.5 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black font-bold text-sm transition cursor-pointer flex items-center justify-center gap-2"
                >
                  {busy && <Loader2 size={16} className="animate-spin" />}
                  <span>Send Code</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyPhoneOtp} className="space-y-4">
                <div>
                  <label htmlFor="signup-otp" className="block text-xs font-bold text-white mb-2">
                    Enter 6-digit SMS code
                  </label>
                  <input
                    id="signup-otp"
                    type="text"
                    inputMode="numeric"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    required
                    className="w-full px-3.5 py-3 rounded-[4px] bg-[#121212] border border-[#727272] hover:border-white focus:border-white focus:outline-none text-sm text-white text-center tracking-widest"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3.5 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black font-bold text-sm transition cursor-pointer flex items-center justify-center gap-2"
                >
                  {busy && <Loader2 size={16} className="animate-spin" />}
                  <span>Continue</span>
                </button>
              </form>
            )}
          </div>
        )}

        {/* ============================================================
            PASSWORD CREATION SUB-STEP (Email Sign Up)
        ============================================================ */}
        {step === 'password' && (
          <div className="w-full max-w-[360px] space-y-5">
            <div className="w-full h-0.5 bg-white/15 rounded-full overflow-hidden">
              <div className="h-full w-1/3 bg-[#1ed760] transition-all duration-300" />
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setStep('email');
                  setError('');
                }}
                className="p-1 -ml-1 text-neutral-300 hover:text-white cursor-pointer"
                aria-label="Go back"
              >
                <ChevronLeft size={22} />
              </button>
              <div>
                <p className="text-xs text-neutral-400">Create password</p>
                <h2 className="text-base font-bold text-white">Create a password</h2>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handlePasswordNext} className="space-y-5">
              <div>
                <label htmlFor="signup-password" className="block text-xs font-bold text-white mb-2">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full px-3.5 py-3 pr-10 rounded-[4px] bg-[#121212] border border-[#727272] hover:border-white focus:border-white focus:outline-none text-sm text-white transition"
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

              <div className="space-y-2 text-xs">
                <p className="font-bold text-white">Your password must contain at least</p>
                {passwordEvaluation.items.map((r) => (
                  <div key={r.key} className="flex items-center gap-2">
                    <span
                      className={`w-3.5 h-3.5 rounded-full flex items-center justify-center border transition-colors ${
                        r.ok
                          ? 'bg-[#1ed760] border-[#1ed760] text-black'
                          : 'bg-rose-500/15 border-rose-500 text-rose-400'
                      }`}
                    >
                      {r.ok ? <Check size={10} strokeWidth={3} /> : <X size={9} strokeWidth={3} />}
                    </span>
                    <span className={r.ok ? 'text-[#1ed760]' : 'text-rose-400'}>{r.label}</span>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3.5 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black font-bold text-sm transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {busy && <Loader2 size={16} className="animate-spin" />}
                <span>Next</span>
              </button>
            </form>
          </div>
        )}

        {/* ============================================================
            STEP 1 OF 2: FINISH CREATING YOUR ACCOUNT (Matches Image 3)
        ============================================================ */}
        {step === 'details' && (
          <div className="w-full max-w-[380px] space-y-5">
            <div className="w-full h-0.5 bg-white/15 rounded-full overflow-hidden">
              <div className="h-full w-1/2 bg-[#1ed760] transition-all duration-300" />
            </div>

            <div className="flex items-center gap-3">
              {!socialSignupActive && (
                <button
                  type="button"
                  onClick={() => {
                    setStep('password');
                    setError('');
                  }}
                  className="p-1 -ml-1 text-neutral-300 hover:text-white cursor-pointer"
                  aria-label="Go back"
                >
                  <ChevronLeft size={22} />
                </button>
              )}
              <div>
                <p className="text-xs text-neutral-400">Step 1 of 2</p>
                <h2 className="text-base font-bold text-white">Finish creating your account</h2>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleDetailsNext} className="space-y-4">
              <div>
                <label htmlFor="detail-email" className="block text-xs font-bold text-white mb-1.5">
                  Email address
                </label>
                <input
                  id="detail-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  readOnly={!socialSignupActive}
                  placeholder="name@domain.com"
                  className="w-full px-3.5 py-3 rounded-[4px] bg-[#121212] border border-[#727272] focus:border-white focus:outline-none text-sm text-white transition"
                />
              </div>

              <div>
                <label htmlFor="detail-name" className="block text-xs font-bold text-white mb-0.5">
                  Name
                </label>
                <p className="text-[11px] text-neutral-400 mb-2">
                  This name will appear on your profile
                </p>
                <input
                  id="detail-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  required
                  className="w-full px-3.5 py-3 rounded-[4px] bg-[#121212] border border-[#727272] hover:border-white focus:border-white focus:outline-none text-sm text-white transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-white mb-0.5">Date of birth</label>
                <p className="text-[11px] text-neutral-400 mb-2">
                  Why do we need your date of birth?{' '}
                  <button
                    type="button"
                    onClick={() => setShowDobInfo((v) => !v)}
                    className="underline hover:text-white cursor-pointer"
                  >
                    Learn more.
                  </button>
                </p>
                {showDobInfo && (
                  <p className="text-[11px] text-neutral-300 bg-white/[0.05] border border-white/10 rounded p-2.5 mb-2">
                    Your birth date helps us ensure age-appropriate content and tailor nostalgic &amp;
                    decade music mixes just for you.
                  </p>
                )}

                <div className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="yyyy"
                    value={dobYear}
                    onChange={(e) => setDobYear(e.target.value.replace(/\D/g, ''))}
                    className="col-span-3 px-3 py-3 rounded-[4px] bg-[#121212] border border-[#727272] hover:border-white focus:border-white focus:outline-none text-sm text-white placeholder-neutral-500"
                  />
                  <select
                    value={dobMonth}
                    onChange={(e) => setDobMonth(e.target.value)}
                    className="col-span-6 px-3 py-3 rounded-[4px] bg-[#121212] border border-[#727272] hover:border-white focus:border-white focus:outline-none text-sm text-white"
                  >
                    <option value="">Month</option>
                    {MONTHS.map((m) => (
                      <option key={m} value={m} className="bg-[#181818] text-white">
                        {m}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    placeholder="dd"
                    value={dobDay}
                    onChange={(e) => setDobDay(e.target.value.replace(/\D/g, ''))}
                    className="col-span-3 px-3 py-3 rounded-[4px] bg-[#121212] border border-[#727272] hover:border-white focus:border-white focus:outline-none text-sm text-white placeholder-neutral-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-white mb-0.5">Gender</label>
                <p className="text-[11px] text-neutral-400 mb-3 leading-snug">
                  We use your gender to help personalize our content recommendations for you.
                </p>
                <div className="flex flex-wrap gap-x-5 gap-y-2.5">
                  {GENDER_OPTIONS.map((opt) => {
                    const selected = gender === opt;
                    return (
                      <label
                        key={opt}
                        className="inline-flex items-center gap-2 text-xs font-semibold text-white cursor-pointer select-none"
                      >
                        <input
                          type="radio"
                          name="gender"
                          value={opt}
                          checked={selected}
                          onChange={() => setGender(opt)}
                          className="sr-only"
                        />
                        <span
                          className={`w-4 h-4 rounded-full border flex items-center justify-center transition ${
                            selected ? 'border-[#1ed760]' : 'border-neutral-500'
                          }`}
                        >
                          {selected && <span className="w-2 h-2 rounded-full bg-[#1ed760]" />}
                        </span>
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                className="w-full mt-2 py-3.5 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black font-bold text-sm transition cursor-pointer"
              >
                Next
              </button>
            </form>
          </div>
        )}

        {/* ============================================================
            STEP 2 OF 2: TERMS & CONDITIONS (Matches Image 4)
        ============================================================ */}
        {step === 'terms' && (
          <div className="w-full max-w-[380px] space-y-5">
            <div className="w-full h-0.5 bg-[#1ed760] rounded-full" />

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setStep('details');
                  setError('');
                }}
                className="p-1 -ml-1 text-neutral-300 hover:text-white cursor-pointer"
                aria-label="Go back"
              >
                <ChevronLeft size={22} />
              </button>
              <div>
                <p className="text-xs text-neutral-400">Step 2 of 2</p>
                <h2 className="text-base font-bold text-white">Terms &amp; Conditions</h2>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleFinalSignup} className="space-y-4">
              <label className="flex items-start gap-3.5 p-4 rounded-md bg-[#242424] hover:bg-[#2a2a2a] transition cursor-pointer">
                <input
                  type="checkbox"
                  checked={marketingOptOut}
                  onChange={(e) => setMarketingOptOut(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#1ed760] rounded cursor-pointer shrink-0"
                />
                <span className="text-xs font-semibold text-white leading-relaxed">
                  I would prefer not to receive marketing emails from GaneshSpace Music.
                </span>
              </label>

              <label className="flex items-start gap-3.5 p-4 rounded-md bg-[#242424] hover:bg-[#2a2a2a] transition cursor-pointer">
                <input
                  type="checkbox"
                  checked={shareData}
                  onChange={(e) => setShareData(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#1ed760] rounded cursor-pointer shrink-0"
                />
                <span className="text-xs font-semibold text-white leading-relaxed">
                  Share my registration data with GaneshSpace Music&apos;s content providers for
                  marketing purposes.
                </span>
              </label>

              <label className="flex items-start gap-3.5 p-4 rounded-md bg-[#1a2b20] hover:bg-[#1f3326] border border-[#1ed760]/30 transition cursor-pointer">
                <input
                  type="checkbox"
                  checked={enable2FA}
                  onChange={(e) => setEnable2FA(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#1ed760] rounded cursor-pointer shrink-0"
                />
                <span className="text-xs leading-relaxed">
                  <span className="block font-bold text-white">
                    Enable 2-Factor Authentication (2FA)
                  </span>
                  <span className="block text-[11px] text-neutral-300 mt-0.5">
                    Verify with an 8-digit OTP sent to your email during sign-up and every future login.
                  </span>
                </span>
              </label>

              <div className="space-y-3 text-xs text-neutral-200 leading-relaxed pt-1">
                <p className="font-semibold">GaneshSpace Music is a personalised service.</p>
                <p>
                  By clicking on sign-up, you agree to GaneshSpace Music&apos;s{' '}
                  <Link
                    href="/terms"
                    target="_blank"
                    className="text-[#1ed760] underline hover:text-[#1fdf64]"
                  >
                    Terms and Conditions of Use
                  </Link>
                  .
                </p>
                <p>
                  By clicking on sign-up, you confirm that you have read how we process your
                  personal data in our{' '}
                  <Link
                    href="/privacy-policy"
                    target="_blank"
                    className="text-[#1ed760] underline hover:text-[#1fdf64]"
                  >
                    Privacy Policy
                  </Link>
                  .
                </p>
                <p>We may occasionally send you service-based messages.</p>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full mt-2 py-3.5 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] active:scale-[0.99] text-black font-bold text-sm transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {busy && <Loader2 size={16} className="animate-spin" />}
                <span>{enable2FA ? 'Continue to 2FA Verification' : 'Sign up'}</span>
              </button>
            </form>
          </div>
        )}

        {/* ============================================================
            STEP 2B: 8-DIGIT 2FA EMAIL OTP VERIFICATION ON SIGNUP
        ============================================================ */}
        {step === '2fa' && (
          <div className="w-full max-w-[380px] space-y-5">
            <div className="w-full h-0.5 bg-[#1ed760] rounded-full" />

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setStep('terms');
                  setError('');
                  setTwoFactorInfo('');
                }}
                className="p-1 -ml-1 text-neutral-300 hover:text-white cursor-pointer"
                aria-label="Go back"
              >
                <ChevronLeft size={22} />
              </button>
              <div>
                <p className="text-xs text-neutral-400">2FA Security Check</p>
                <h2 className="text-base font-bold text-white">Verify your email with 8-digit OTP</h2>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {twoFactorInfo && (
              <div className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs">
                {twoFactorInfo}
              </div>
            )}

            <form onSubmit={handleVerify2FASignup} className="space-y-4">
              <div>
                <label htmlFor="signup-2fa-otp" className="block text-xs font-bold text-white mb-2">
                  8-digit verification code
                </label>
                <input
                  id="signup-2fa-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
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
                <span>Verify OTP &amp; Sign up</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  if (!pendingSignupData?.email) return;
                  setError('');
                  setBusy(true);
                  try {
                    await requestSignup2FAOtp(pendingSignupData.email);
                    setTwoFactorInfo(`A new 8-digit code was sent to ${pendingSignupData.email}.`);
                  } catch (err) {
                    setError(err?.message || 'Failed to resend OTP.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full text-center text-xs font-bold text-neutral-300 hover:text-white underline cursor-pointer"
              >
                Resend 8-digit code
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Bottom Legal Footnote (Matches Image 4) */}
      <footer className="mt-6 text-center text-[11px] text-neutral-400 max-w-xs mx-auto leading-relaxed">
        By continuing, GaneshSpace Music&apos;s{' '}
        <Link href="/privacy-policy" className="underline hover:text-white">
          Privacy Policy
        </Link>
        ,{' '}
        <Link href="/terms" className="underline hover:text-white">
          Terms of Service
        </Link>
        , and{' '}
        <Link href="/data-deletion" className="underline hover:text-white">
          Data Deletion Policy
        </Link>{' '}
        apply.
      </footer>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#121212] flex items-center justify-center">
          <Loader2 size={24} className="text-[#1ed760] animate-spin" />
        </div>
      }
    >
      <SignupPageContent />
    </Suspense>
  );
}
