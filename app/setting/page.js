"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  BatteryCharging,
  Bell,
  CheckCircle2,
  Copy,
  KeyRound,
  Link2,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Unlink,
} from 'lucide-react';
import AuthGuard from '../components/auth/AuthGuard';
import MusicNavbar from '../components/music/MusicNavbar';
import { useAuth } from '../context/AuthContext';
import {
  getOrCreateDeviceId,
  getPushConsentState,
  getStoredFcmToken,
  registerDeviceForPush,
  setPushConsentState,
} from '../lib/notifications/fcmClient';
import {
  openBackgroundActivityModal,
  useTwaEnvironment,
} from '../components/common/BackgroundActivityModal';
import { isCapacitorAndroid } from '../lib/native/capacitorApiShim';
import { NativeMusicPlayer } from '../lib/native/nativeMusicPlayer';

export default function AccountSettingsPage() {
  const router = useRouter();
  const {
    currentUser,
    userProfile,
    updateUserProfile,
    linkGoogleAccount,
    linkEmailPassword,
    unlinkProvider,
    sendVerificationEmail,
    reloadCurrentUser,
    changeUserPassword,
    sendPasswordReset,
    changeUserEmail,
    deleteUserAccount,
  } = useAuth();

  const [banner, setBanner] = useState({ type: '', text: '' });
  const [busyKey, setBusyKey] = useState('');
  const { isTwa, isBatteryRestricted, appBatteryStatus } = useTwaEnvironment();

  // Add Email/Password state (for Google/Phone users)
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [linkEmailInput, setLinkEmailInput] = useState('');
  const [linkNewPassword, setLinkNewPassword] = useState('');
  const [linkConfirmPassword, setLinkConfirmPassword] = useState('');

  // 2FA OTP toggle flow
  const [twoFactorStep, setTwoFactorStep] = useState('idle'); // 'idle' | 'verify-enable' | 'verify-disable'
  const [twoFactorOtp, setTwoFactorOtp] = useState('');

  // Change password state
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmNewPwd, setConfirmNewPwd] = useState('');

  // Change email state
  const [emailChangePwd, setEmailChangePwd] = useState('');
  const [nextEmail, setNextEmail] = useState('');

  // Delete account state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePwd, setDeletePwd] = useState('');

  // Push Notifications & Device Management state
  const [browserPermission, setBrowserPermission] = useState('default');
  const [pushConsentStatus, setPushConsentStatus] = useState('unset');
  const [currentDeviceId, setCurrentDeviceId] = useState('');
  const [currentFcmToken, setCurrentFcmToken] = useState('');
  const [registeredDevices, setRegisteredDevices] = useState([]);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [pushNotice, setPushNotice] = useState({ type: '', text: '' });
  const [schedulerInfo, setSchedulerInfo] = useState(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const loadNotificationDevices = useCallback(async () => {
    if (!currentUser?.uid) return;
    setLoadingDevices(true);
    try {
      const res = await fetch(
        `/api/notifications/devices?uid=${encodeURIComponent(currentUser.uid)}`
      );
      const data = await res.json();
      if (data?.success) {
        if (Array.isArray(data.devices)) setRegisteredDevices(data.devices);
        if (data.scheduler) setSchedulerInfo(data.scheduler);
      }
    } catch {
      // Ignore fetch failure silently
    } finally {
      setLoadingDevices(false);
    }
  }, [currentUser?.uid]);

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 10000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setCurrentDeviceId(getOrCreateDeviceId());
    setCurrentFcmToken(getStoredFcmToken());
    if (isCapacitorAndroid()) {
      NativeMusicPlayer.getNotificationPermissionStatus()
        .then((res) => {
          setBrowserPermission(res?.status || 'prompt');
        })
        .catch(() => {
          setBrowserPermission('prompt');
        });
    } else if ('Notification' in window) {
      setBrowserPermission(Notification.permission);
    } else {
      setBrowserPermission('unsupported');
    }
    const consent = getPushConsentState();
    setPushConsentStatus(consent?.status || 'unset');
    loadNotificationDevices();
  }, [loadNotificationDevices]);

  const providerIds = useMemo(() => {
    const fromAuth = (currentUser?.providerData || []).map((p) => p.providerId);
    const fromProfile = Array.isArray(userProfile?.linkedProviders) ? userProfile.linkedProviders : [];
    return Array.from(new Set([...fromAuth, ...fromProfile]));
  }, [currentUser, userProfile]);

  const hasGoogle = providerIds.includes('google.com');
  const hasPassword = providerIds.includes('password');
  const hasPhone = providerIds.includes('phone');
  const canUnlink = providerIds.length > 1;

  const accountEmail = (currentUser?.email || userProfile?.email || '').trim();
  const isEmailVerified = Boolean(currentUser?.emailVerified);
  const is2FAEnabled = Boolean(userProfile?.twoFactorEnabled);

  const showSuccess = (text) => setBanner({ type: 'success', text });
  const showError = (text) => setBanner({ type: 'error', text });

  const handleLinkGoogle = async () => {
    setBanner({ type: '', text: '' });
    setBusyKey('link-google');
    try {
      const linkRes = await linkGoogleAccount();
      if (linkRes?.redirecting) return;
      showSuccess('Google account linked. You can now sign in with either method.');
    } catch (err) {
      showError(err?.message || 'Could not link Google account.');
    } finally {
      setBusyKey('');
    }
  };

  const handleUnlink = async (providerId, label) => {
    setBanner({ type: '', text: '' });
    setBusyKey(`unlink-${providerId}`);
    try {
      await unlinkProvider(providerId);
      showSuccess(`${label} has been unlinked from your account.`);
    } catch (err) {
      showError(err?.message || `Could not unlink ${label}.`);
    } finally {
      setBusyKey('');
    }
  };

  const handleAddPasswordSubmit = async (e) => {
    e.preventDefault();
    setBanner({ type: '', text: '' });
    const targetEmail = (linkEmailInput || accountEmail).trim();
    if (!targetEmail || !targetEmail.includes('@')) {
      showError('Please enter a valid email address.');
      return;
    }
    if (linkNewPassword.length < 8) {
      showError('Password must be at least 8 characters.');
      return;
    }
    if (linkNewPassword !== linkConfirmPassword) {
      showError('Passwords do not match.');
      return;
    }
    setBusyKey('add-password');
    try {
      await linkEmailPassword(targetEmail, linkNewPassword);
      setShowAddPassword(false);
      setLinkNewPassword('');
      setLinkConfirmPassword('');
      showSuccess('Email & password login linked successfully.');
    } catch (err) {
      showError(err?.message || 'Could not add email & password login.');
    } finally {
      setBusyKey('');
    }
  };

  const handleSendVerifyEmail = async () => {
    setBanner({ type: '', text: '' });
    if (!accountEmail) {
      showError('No email address is attached to this account yet.');
      return;
    }
    setBusyKey('verify-email');
    try {
      const res = await sendVerificationEmail();
      if (res?.alreadyVerified) {
        await reloadCurrentUser();
        showSuccess('Your email address is already verified.');
      } else {
        showSuccess(`Verification link sent to ${accountEmail}. Open your inbox and then click Refresh.`);
      }
    } catch (err) {
      showError(err?.message || 'Could not send verification email.');
    } finally {
      setBusyKey('');
    }
  };

  const handleRefreshUser = async () => {
    setBanner({ type: '', text: '' });
    setBusyKey('refresh-user');
    try {
      const u = await reloadCurrentUser();
      if (u?.emailVerified) {
        showSuccess('Account status refreshed: email is verified.');
      } else {
        showSuccess('Account status refreshed.');
      }
    } catch (err) {
      showError(err?.message || 'Could not refresh account status.');
    } finally {
      setBusyKey('');
    }
  };

  const handleStart2FAChange = async (nextEnableState) => {
    setBanner({ type: '', text: '' });
    if (!accountEmail) {
      showError('An email address is required to send the 8-digit 2FA OTP code.');
      return;
    }
    setBusyKey('2fa-send');
    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          email: accountEmail,
          purpose: nextEnableState ? 'enable-2fa' : 'disable-2fa',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not send 8-digit 2FA OTP email.');
      }
      setTwoFactorOtp('');
      setTwoFactorStep(nextEnableState ? 'verify-enable' : 'verify-disable');
      showSuccess(`8-digit OTP sent to ${accountEmail}. Enter it below to confirm.`);
    } catch (err) {
      showError(err?.message || 'Could not start 2FA verification.');
    } finally {
      setBusyKey('');
    }
  };

  const handleVerify2FAChange = async (e) => {
    e.preventDefault();
    setBanner({ type: '', text: '' });
    const cleanOtp = twoFactorOtp.trim();
    if (!/^\d{8}$/.test(cleanOtp)) {
      showError('Please enter the 8-digit OTP sent to your email.');
      return;
    }
    const targetState = twoFactorStep === 'verify-enable';
    setBusyKey('2fa-verify');
    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify',
          email: accountEmail,
          otp: cleanOtp,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Invalid or expired 8-digit OTP.');
      }
      await updateUserProfile({ twoFactorEnabled: targetState });
      if (targetState && currentUser?.uid && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            `gs_2fa_verified_${currentUser.uid}`,
            currentUser.metadata?.lastSignInTime || 'verified'
          );
        } catch {}
      }
      setTwoFactorStep('idle');
      setTwoFactorOtp('');
      showSuccess(
        targetState
          ? 'Two-factor authentication is now ON.'
          : 'Two-factor authentication has been turned OFF.'
      );
    } catch (err) {
      showError(err?.message || 'Could not verify 8-digit OTP.');
    } finally {
      setBusyKey('');
    }
  };

  const handleChangePasswordSubmit = async (e) => {
    e.preventDefault();
    setBanner({ type: '', text: '' });
    if (newPwd.length < 8) {
      showError('New password must be at least 8 characters.');
      return;
    }
    if (newPwd !== confirmNewPwd) {
      showError('New passwords do not match.');
      return;
    }
    setBusyKey('change-pwd');
    try {
      await changeUserPassword({ currentPassword: currentPwd, newPassword: newPwd });
      setCurrentPwd('');
      setNewPwd('');
      setConfirmNewPwd('');
      showSuccess('Your password has been updated.');
    } catch (err) {
      showError(err?.message || 'Could not update password.');
    } finally {
      setBusyKey('');
    }
  };

  const handleSendResetLink = async () => {
    setBanner({ type: '', text: '' });
    if (!accountEmail) {
      showError('No email address found for sending a password reset link.');
      return;
    }
    setBusyKey('forgot-pwd');
    try {
      await sendPasswordReset(accountEmail);
      showSuccess(`Password reset link sent to ${accountEmail}.`);
    } catch (err) {
      showError(err?.message || 'Could not send password reset link.');
    } finally {
      setBusyKey('');
    }
  };

  const handleChangeEmailSubmit = async (e) => {
    e.preventDefault();
    setBanner({ type: '', text: '' });
    const trimmed = nextEmail.trim();
    if (!trimmed || !trimmed.includes('@')) {
      showError('Please enter a valid new email address.');
      return;
    }
    if (trimmed.toLowerCase() === accountEmail.toLowerCase()) {
      showError('Enter a different email address than your current one.');
      return;
    }
    setBusyKey('change-email');
    try {
      await changeUserEmail({ currentPassword: emailChangePwd, newEmail: trimmed });
      setEmailChangePwd('');
      setNextEmail('');
      showSuccess(
        `Confirmation link sent to ${trimmed}. Click that link in your inbox, then click Refresh above to complete the change.`
      );
    } catch (err) {
      showError(err?.message || 'Could not initiate email change.');
    } finally {
      setBusyKey('');
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setBanner({ type: '', text: '' });
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      showError('Type DELETE in all caps to confirm account deletion.');
      return;
    }
    setBusyKey('delete-account');
    try {
      await deleteUserAccount({ currentPassword: deletePwd });
      router.replace('/login');
    } catch (err) {
      showError(err?.message || 'Could not delete account.');
      setBusyKey('');
    }
  };

  const handleEnablePushHere = async () => {
    setBanner({ type: '', text: '' });
    setPushNotice({ type: '', text: '' });
    setBusyKey('push-enable');
    try {
      if (isCapacitorAndroid()) {
        const res = await NativeMusicPlayer.requestNotificationPermission();
        const status = res?.status === 'granted' ? 'granted' : 'denied';
        setBrowserPermission(status);
        setPushConsentState(status === 'granted' ? 'granted' : 'declined');
        setPushConsentStatus(status === 'granted' ? 'granted' : 'declined');
        if (status === 'granted') {
          try {
            const reg = await registerDeviceForPush({ uid: currentUser?.uid || '' });
            setCurrentDeviceId(reg.deviceId);
            setCurrentFcmToken(reg.token);
            await loadNotificationDevices();
          } catch {}
          const okMsg = 'Notifications enabled on this Android device.';
          setPushNotice({ type: 'success', text: okMsg });
          showSuccess(okMsg);
        } else {
          const denyMsg = 'Notification permission was denied. You can enable it anytime in Android App Settings.';
          setPushNotice({ type: 'error', text: denyMsg });
          showError(denyMsg);
        }
        return;
      }
      const reg = await registerDeviceForPush({ uid: currentUser?.uid || '' });
      setBrowserPermission('granted');
      setPushConsentStatus('granted');
      setCurrentDeviceId(reg.deviceId);
      setCurrentFcmToken(reg.token);
      await loadNotificationDevices();
      const okMsg = `Push notifications enabled on ${reg.deviceName} (${reg.deviceId}).`;
      setPushNotice({ type: 'success', text: okMsg });
      showSuccess(okMsg);
    } catch (err) {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        setBrowserPermission(Notification.permission);
      }
      const errMsg = err?.message || 'Could not enable push notifications.';
      setPushNotice({ type: 'error', text: errMsg });
      showError(errMsg);
    } finally {
      setBusyKey('');
    }
  };

  const handleToggleDeviceEnabled = async (device) => {
    setBanner({ type: '', text: '' });
    setBusyKey(`dev-toggle-${device.tokenHash}`);
    try {
      const nextEnabled = !device.enabled;
      const res = await fetch('/api/notifications/devices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tokenHash: device.tokenHash,
          uid: currentUser?.uid || '',
          enabled: nextEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not update device setting.');
      }
      if (device.deviceId === currentDeviceId) {
        setPushConsentState(nextEnabled ? 'granted' : 'paused');
        setPushConsentStatus(nextEnabled ? 'granted' : 'paused');
      }
      await loadNotificationDevices();
      showSuccess(
        nextEnabled
          ? `Notifications resumed for ${device.deviceName}.`
          : `Notifications paused for ${device.deviceName}.`
      );
    } catch (err) {
      showError(err?.message || 'Failed to update device.');
    } finally {
      setBusyKey('');
    }
  };

  const handleRemoveDevice = async (device) => {
    setBanner({ type: '', text: '' });
    setBusyKey(`dev-del-${device.tokenHash}`);
    try {
      const res = await fetch(
        `/api/notifications/devices?tokenHash=${encodeURIComponent(
          device.tokenHash
        )}&uid=${encodeURIComponent(currentUser?.uid || '')}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not remove device.');
      }
      if (device.deviceId === currentDeviceId && typeof window !== 'undefined') {
        window.localStorage.removeItem('gs_fcm_device_token');
        setCurrentFcmToken('');
        setPushConsentState('paused');
        setPushConsentStatus('paused');
      }
      await loadNotificationDevices();
      showSuccess(`Removed device ${device.deviceName}.`);
    } catch (err) {
      showError(err?.message || 'Failed to remove device.');
    } finally {
      setBusyKey('');
    }
  };

  const handleSendTestPush = async () => {
    setBanner({ type: '', text: '' });
    setPushNotice({ type: '', text: '' });
    setBusyKey('push-test');
    try {
      const res = await fetch('/api/notifications/send-random', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUid: currentUser?.uid || '',
          targetToken: currentFcmToken || '',
          forceBanner: true,
          language: 'hindi',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Test notification dispatch failed.');
      }
      if (data.skipped || data.sentCount === 0) {
        const msg =
          data.lastError ||
          data.reason ||
          'No active registered devices found. Tap Re-Sync This Device first.';
        setPushNotice({ type: 'error', text: msg });
        showError(msg);
      } else {
        if (typeof window !== 'undefined' && data.title) {
          window.dispatchEvent(
            new CustomEvent('gs_show_push_preview', {
              detail: {
                title: data.title,
                body: data.body || '',
                image: data.imageUrl || '',
                url: data.targetUrl || '/musics',
                tag: `gs_push_${data.title.slice(0, 24)}`,
              },
            })
          );
        }
        const msg = `Test push sent (${data.bannerGenerated ? 'with ImgBB banner' : 'with track art'}): "${data.title}"`;
        setPushNotice({ type: 'success', text: msg });
        showSuccess(msg);
      }
    } catch (err) {
      const msg = err?.message || 'Could not send test push notification.';
      setPushNotice({ type: 'error', text: msg });
      showError(msg);
    } finally {
      setBusyKey('');
    }
  };

  return (
    <AuthGuard requireOnboarding={true}>
      <div className="min-h-screen bg-[#121212] text-white pb-28">
        <MusicNavbar />

        <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
          <div className="mb-6">
            <Link
              href="/profile"
              className="inline-flex items-center gap-2 text-xs font-bold text-neutral-400 hover:text-white transition"
            >
              <ArrowLeft size={15} />
              <span>Back to Profile</span>
            </Link>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white mt-3">
              Account Settings
            </h1>
            <p className="text-xs sm:text-sm text-neutral-400 mt-1">
              Manage linked sign-in methods, email verification, 2FA security, password, and account lifecycle.
            </p>
          </div>

          {banner.text && (
            <div
              className={`mb-6 pl-3.5 py-2.5 border-l-2 text-xs sm:text-sm flex items-start gap-2.5 ${
                banner.type === 'success'
                  ? 'border-[#1ed760] text-emerald-200'
                  : 'border-rose-500 text-rose-200'
              }`}
            >
              {banner.type === 'success' ? (
                <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-[#1ed760]" />
              ) : (
                <AlertCircle size={16} className="shrink-0 mt-0.5 text-rose-400" />
              )}
              <span>{banner.text}</span>
            </div>
          )}

          {/* Flat hairline-divided sections: NO containers, NO capsule pills */}
          <div className="divide-y divide-white/10">
            {/* 1. Sign-in methods & Account linking */}
            <section className="py-6 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Link2 size={17} className="text-[#1ed760]" />
                    <span>Sign-In Methods &amp; Linking</span>
                  </h2>
                  <p className="text-xs text-neutral-400 mt-1">
                    Connect both Email/Password and Google so you can sign in using either option.
                  </p>
                </div>
              </div>

              <div className="space-y-3 pt-1">
                {/* Google row */}
                <div className="flex flex-wrap items-center justify-between gap-3 py-2">
                  <div>
                    <p className="text-sm font-semibold text-white">Google</p>
                    <p className="text-xs text-neutral-400">
                      {hasGoogle ? 'Connected to your account' : 'Not linked'}
                    </p>
                  </div>
                  {hasGoogle ? (
                    canUnlink ? (
                      <button
                        type="button"
                        disabled={busyKey === 'unlink-google.com'}
                        onClick={() => handleUnlink('google.com', 'Google')}
                        className="px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-bold text-neutral-200 transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Unlink size={13} />
                        <span>Unlink Google</span>
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-[#1ed760]">Primary method</span>
                    )
                  ) : (
                    <button
                      type="button"
                      disabled={busyKey === 'link-google'}
                      onClick={handleLinkGoogle}
                      className="px-4 py-2 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {busyKey === 'link-google' && <Loader2 size={13} className="animate-spin" />}
                      <span>Link with Google</span>
                    </button>
                  )}
                </div>

                {/* Email & Password row */}
                <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-t border-white/[0.06]">
                  <div>
                    <p className="text-sm font-semibold text-white">Email &amp; Password</p>
                    <p className="text-xs text-neutral-400">
                      {hasPassword
                        ? `Linked (${accountEmail || 'email configured'})`
                        : 'Not set up — add a password to log in via email too'}
                    </p>
                  </div>
                  {hasPassword ? (
                    canUnlink ? (
                      <button
                        type="button"
                        disabled={busyKey === 'unlink-password'}
                        onClick={() => handleUnlink('password', 'Email & Password')}
                        className="px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-bold text-neutral-200 transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Unlink size={13} />
                        <span>Unlink Password</span>
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-[#1ed760]">Primary method</span>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setLinkEmailInput(accountEmail);
                        setShowAddPassword((s) => !s);
                      }}
                      className="px-4 py-2 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-bold transition cursor-pointer"
                    >
                      {showAddPassword ? 'Cancel' : 'Add Password Login'}
                    </button>
                  )}
                </div>

                {hasPhone && (
                  <div className="flex items-center justify-between py-2 border-t border-white/[0.06]">
                    <div>
                      <p className="text-sm font-semibold text-white">Phone Number</p>
                      <p className="text-xs text-neutral-400">
                        {currentUser?.phoneNumber || 'Connected'}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#1ed760]">Connected</span>
                  </div>
                )}

                {showAddPassword && !hasPassword && (
                  <form onSubmit={handleAddPasswordSubmit} className="pt-3 pl-3 border-l-2 border-[#1ed760] space-y-3 max-w-md">
                    <div>
                      <label className="block text-xs font-bold text-neutral-300 mb-1">
                        Email for password login
                      </label>
                      <input
                        type="email"
                        value={linkEmailInput}
                        onChange={(e) => setLinkEmailInput(e.target.value)}
                        placeholder="you@example.com"
                        required
                        className="w-full px-3 py-2.5 rounded-md bg-black/50 border border-white/15 focus:border-white focus:outline-none text-sm text-white"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-neutral-300 mb-1">
                          New password (min 8 chars)
                        </label>
                        <input
                          type="password"
                          value={linkNewPassword}
                          onChange={(e) => setLinkNewPassword(e.target.value)}
                          placeholder="Password"
                          required
                          className="w-full px-3 py-2.5 rounded-md bg-black/50 border border-white/15 focus:border-white focus:outline-none text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-neutral-300 mb-1">
                          Confirm password
                        </label>
                        <input
                          type="password"
                          value={linkConfirmPassword}
                          onChange={(e) => setLinkConfirmPassword(e.target.value)}
                          placeholder="Confirm"
                          required
                          className="w-full px-3 py-2.5 rounded-md bg-black/50 border border-white/15 focus:border-white focus:outline-none text-sm text-white"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={busyKey === 'add-password'}
                      className="px-4 py-2 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
                    >
                      {busyKey === 'add-password' && <Loader2 size={13} className="animate-spin" />}
                      <span>Save Password Login</span>
                    </button>
                  </form>
                )}
              </div>
            </section>

            {/* 2. Email Verification */}
            <section className="py-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Mail size={17} className="text-[#1ed760]" />
                    <span>Email Verification</span>
                  </h2>
                  <p className="text-xs text-neutral-400 mt-1">
                    {accountEmail ? (
                      <>
                        {accountEmail} —{' '}
                        <span className={isEmailVerified ? 'text-[#1ed760] font-semibold' : 'text-amber-300 font-semibold'}>
                          {isEmailVerified ? 'Verified' : 'Not verified'}
                        </span>
                      </>
                    ) : (
                      'No email linked yet'
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!isEmailVerified && accountEmail && (
                    <button
                      type="button"
                      disabled={busyKey === 'verify-email'}
                      onClick={handleSendVerifyEmail}
                      className="px-4 py-2 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {busyKey === 'verify-email' && <Loader2 size={13} className="animate-spin" />}
                      <span>Send Verification Link</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyKey === 'refresh-user'}
                    onClick={handleRefreshUser}
                    className="px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw size={13} className={busyKey === 'refresh-user' ? 'animate-spin' : ''} />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>
            </section>

            {/* 3. Two-Factor Authentication (2FA - 8-digit Gmail SMTP OTP) */}
            <section className="py-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <ShieldCheck size={17} className="text-[#1ed760]" />
                    <span>Two-Factor Authentication (2FA)</span>
                  </h2>
                  <p className="text-xs text-neutral-400 mt-1">
                    Status:{' '}
                    <span className={is2FAEnabled ? 'text-[#1ed760] font-semibold' : 'text-neutral-300 font-semibold'}>
                      {is2FAEnabled ? 'Enabled (8-digit email OTP active)' : 'Disabled'}
                    </span>
                  </p>
                </div>

                {twoFactorStep === 'idle' && (
                  <button
                    type="button"
                    disabled={busyKey === '2fa-send'}
                    onClick={() => handleStart2FAChange(!is2FAEnabled)}
                    className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50 ${
                      is2FAEnabled
                        ? 'bg-white/[0.08] hover:bg-white/[0.15] text-white'
                        : 'bg-[#1ed760] hover:bg-[#1fdf64] text-black'
                    }`}
                  >
                    {busyKey === '2fa-send' && <Loader2 size={13} className="animate-spin" />}
                    <span>{is2FAEnabled ? 'Turn Off 2FA' : 'Turn On 2FA'}</span>
                  </button>
                )}
              </div>

              {twoFactorStep !== 'idle' && (
                <form
                  onSubmit={handleVerify2FAChange}
                  className="pl-3 border-l-2 border-[#1ed760] space-y-3 max-w-sm"
                >
                  <p className="text-xs text-neutral-300">
                    Enter the 8-digit verification code sent to <strong className="text-white">{accountEmail}</strong> to{' '}
                    {twoFactorStep === 'verify-enable' ? 'enable' : 'disable'} 2FA:
                  </p>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={8}
                    value={twoFactorOtp}
                    onChange={(e) => setTwoFactorOtp(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    placeholder="12345678"
                    required
                    className="w-full px-3 py-2.5 rounded-md bg-black/50 border border-white/20 focus:border-white focus:outline-none text-base font-mono tracking-[0.25em] text-center text-white"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={busyKey === '2fa-verify' || twoFactorOtp.length !== 8}
                      className="px-4 py-2 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {busyKey === '2fa-verify' && <Loader2 size={13} className="animate-spin" />}
                      <span>Verify 8-digit OTP</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTwoFactorStep('idle');
                        setTwoFactorOtp('');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-bold text-neutral-300 transition cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </section>

            {/* 4. Change Password & Forgot Password Reset Link */}
            <section className="py-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <KeyRound size={17} className="text-[#1ed760]" />
                    <span>Password &amp; Recovery</span>
                  </h2>
                  <p className="text-xs text-neutral-400 mt-1">
                    Update your current password or email yourself a password reset link.
                  </p>
                </div>
                {accountEmail && (
                  <button
                    type="button"
                    disabled={busyKey === 'forgot-pwd'}
                    onClick={handleSendResetLink}
                    className="px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-bold text-white transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {busyKey === 'forgot-pwd' && <Loader2 size={13} className="animate-spin" />}
                    <span>Send Forgot Password Link</span>
                  </button>
                )}
              </div>

              {hasPassword ? (
                <form onSubmit={handleChangePasswordSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl">
                  <input
                    type="password"
                    value={currentPwd}
                    onChange={(e) => setCurrentPwd(e.target.value)}
                    placeholder="Current password"
                    required
                    className="px-3 py-2.5 rounded-md bg-black/50 border border-white/15 focus:border-white focus:outline-none text-xs sm:text-sm text-white"
                  />
                  <input
                    type="password"
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    placeholder="New password (8+ chars)"
                    required
                    className="px-3 py-2.5 rounded-md bg-black/50 border border-white/15 focus:border-white focus:outline-none text-xs sm:text-sm text-white"
                  />
                  <input
                    type="password"
                    value={confirmNewPwd}
                    onChange={(e) => setConfirmNewPwd(e.target.value)}
                    placeholder="Confirm new password"
                    required
                    className="px-3 py-2.5 rounded-md bg-black/50 border border-white/15 focus:border-white focus:outline-none text-xs sm:text-sm text-white"
                  />
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      disabled={busyKey === 'change-pwd'}
                      className="px-4 py-2 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {busyKey === 'change-pwd' && <Loader2 size={13} className="animate-spin" />}
                      <span>Update Password</span>
                    </button>
                  </div>
                </form>
              ) : (
                <p className="text-xs text-neutral-500">
                  Link an Email &amp; Password method above to manage a local password here.
                </p>
              )}
            </section>

            {/* 5. Change Email */}
            <section className="py-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Mail size={17} className="text-[#1ed760]" />
                  <span>Change Email Address</span>
                </h2>
                <p className="text-xs text-neutral-400 mt-1">
                  We will send a confirmation link to your new email before updating your login email.
                </p>
              </div>

              <form onSubmit={handleChangeEmailSubmit} className="flex flex-col sm:flex-row gap-3 max-w-2xl">
                {hasPassword && (
                  <input
                    type="password"
                    value={emailChangePwd}
                    onChange={(e) => setEmailChangePwd(e.target.value)}
                    placeholder="Current password"
                    required
                    className="sm:w-52 px-3 py-2.5 rounded-md bg-black/50 border border-white/15 focus:border-white focus:outline-none text-xs sm:text-sm text-white"
                  />
                )}
                <input
                  type="email"
                  value={nextEmail}
                  onChange={(e) => setNextEmail(e.target.value)}
                  placeholder="New email address"
                  required
                  className="flex-1 px-3 py-2.5 rounded-md bg-black/50 border border-white/15 focus:border-white focus:outline-none text-xs sm:text-sm text-white"
                />
                <button
                  type="submit"
                  disabled={busyKey === 'change-email'}
                  className="px-4 py-2.5 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-bold transition cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
                >
                  {busyKey === 'change-email' && <Loader2 size={13} className="animate-spin" />}
                  <span>Send Change Link</span>
                </button>
              </form>
            </section>

            {/* 6. Push Notifications & Registered Devices */}
            <section className="py-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Bell size={17} className="text-[#1ed760]" />
                    <span>Push Notifications &amp; Devices</span>
                  </h2>
                  <p className="text-xs text-neutral-400 mt-1">
                    Browser Permission:{' '}
                    <span
                      className={
                        browserPermission === 'granted'
                          ? 'text-[#1ed760] font-semibold'
                          : browserPermission === 'denied'
                            ? 'text-rose-400 font-semibold'
                            : 'text-amber-300 font-semibold'
                      }
                    >
                      {browserPermission}
                    </span>{' '}
                    • Consent:{' '}
                    <span className="text-neutral-200 font-semibold">{pushConsentStatus}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyKey === 'push-enable'}
                    onClick={handleEnablePushHere}
                    className="px-4 py-2 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {busyKey === 'push-enable' && <Loader2 size={13} className="animate-spin" />}
                    <span>
                      {currentFcmToken ? 'Re-Sync This Device' : 'Enable Notifications'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busyKey === 'push-test' || registeredDevices.length === 0}
                    onClick={handleSendTestPush}
                    className="px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {busyKey === 'push-test' ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Send size={13} />
                    )}
                    <span>Send Test AI Banner Push</span>
                  </button>
                </div>
              </div>

              {pushNotice.text && (
                <p
                  className={`pl-3 py-1.5 border-l-2 text-xs font-semibold ${
                    pushNotice.type === 'success'
                      ? 'border-[#1ed760] text-emerald-200'
                      : 'border-rose-500 text-rose-200'
                  }`}
                >
                  {pushNotice.text}
                </p>
              )}

              {/* Next Notification Schedule & Offline Catch-up Queue Status */}
              {schedulerInfo && (() => {
                const nextAt = Number(schedulerInfo.nextTriggerAt || 0);
                const msLeft = nextAt ? Math.max(0, nextAt - nowTick) : 0;
                const isDueOrQueued = schedulerInfo.pendingQueued || (nextAt > 0 && msLeft === 0);
                const hrs = Math.floor(msLeft / 3600000);
                const mins = Math.floor((msLeft % 3600000) / 60000);
                const countdownText = hrs > 0 ? `${hrs}h ${mins}m` : `${Math.max(1, mins)}m`;
                const nextTimeStr = nextAt
                  ? new Date(nextAt).toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })
                  : 'Scheduled automatically';

                return (
                  <div className="py-2.5 border-t border-white/[0.06] space-y-1 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-neutral-400">Next Notification:</span>
                      {isDueOrQueued ? (
                        <span className="text-[#1ed760] font-semibold">
                          Queued — delivering to all devices as soon as a device is online
                        </span>
                      ) : (
                        <span className="text-white font-semibold">
                          {nextTimeStr}{' '}
                          <span className="text-[#1ed760]">(in {countdownText})</span>
                        </span>
                      )}
                    </div>
                    {schedulerInfo.lastSentAt && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500">
                        <span>Last Broadcast:</span>
                        <span className="truncate max-w-xs sm:max-w-md">
                          {new Date(schedulerInfo.lastSentAt).toLocaleString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                          {schedulerInfo.lastSongTitle ? ` • "${schedulerInfo.lastSongTitle}"` : ''}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* This Device ID */}
              <div className="flex flex-wrap items-center justify-between gap-2 py-2 border-t border-white/[0.06] text-xs">
                <div>
                  <span className="text-neutral-400">This Device ID: </span>
                  <code className="font-mono text-white font-semibold">
                    {currentDeviceId || 'Unavailable'}
                  </code>
                </div>
                {currentDeviceId && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(currentDeviceId).then(() => {
                        showSuccess('Device ID copied to clipboard.');
                      });
                    }}
                    className="px-2.5 py-1 rounded-md bg-white/[0.07] hover:bg-white/[0.14] text-neutral-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy size={11} />
                    <span>Copy ID</span>
                  </button>
                )}
              </div>

              {/* Registered Notification Devices List */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-neutral-300 flex items-center gap-1.5">
                    <Smartphone size={13} className="text-[#1ed760]" />
                    <span>Registered Devices ({registeredDevices.length})</span>
                  </p>
                  <button
                    type="button"
                    onClick={loadNotificationDevices}
                    disabled={loadingDevices}
                    className="text-xs font-semibold text-neutral-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw size={12} className={loadingDevices ? 'animate-spin' : ''} />
                    <span>Refresh</span>
                  </button>
                </div>

                {loadingDevices && registeredDevices.length === 0 ? (
                  <p className="text-xs text-neutral-500 py-2">Loading registered devices...</p>
                ) : registeredDevices.length === 0 ? (
                  <p className="text-xs text-neutral-500 py-2">
                    No notification devices linked to this account yet.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                    {registeredDevices.map((dev) => {
                      const isThisDevice = dev.deviceId === currentDeviceId;
                      return (
                        <div
                          key={dev.tokenHash}
                          className="py-3 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white">
                              {dev.deviceName}
                              {isThisDevice && (
                                <span className="ml-2 text-[11px] font-bold text-[#1ed760]">
                                  (This Device)
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-neutral-400 font-mono truncate">
                              ID: {dev.deviceId} • {dev.platform}
                              {dev.tokenPreview ? ` • Token: ${dev.tokenPreview}` : ''}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={busyKey === `dev-toggle-${dev.tokenHash}`}
                              onClick={() => handleToggleDeviceEnabled(dev)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                                dev.enabled
                                  ? 'bg-[#1ed760]/15 hover:bg-[#1ed760]/25 text-[#1ed760]'
                                  : 'bg-white/[0.08] hover:bg-white/[0.14] text-neutral-300'
                              }`}
                            >
                              {dev.enabled ? 'Active' : 'Paused'}
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `dev-del-${dev.tokenHash}`}
                              onClick={() => handleRemoveDevice(dev)}
                              className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 text-xs font-bold transition cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* 6b. Optional Background Playback & Battery (Android App) */}
            {isTwa && (
              <section className="py-6 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 max-w-xl">
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <BatteryCharging size={17} className="text-[#1ed760]" />
                    <span>Background Activity (Optional)</span>
                  </h2>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    Status:{' '}
                    <span
                      className={
                        isBatteryRestricted
                          ? 'text-amber-300 font-semibold'
                          : 'text-[#1ed760] font-semibold'
                      }
                    >
                      {isBatteryRestricted
                        ? 'Restricted (optional to change)'
                        : appBatteryStatus === 'exempt'
                          ? 'Unrestricted'
                          : appBatteryStatus || 'Managed by Android'}
                    </span>
                    . Helpful on Xiaomi, Oppo, Vivo, Realme, and Samsung devices if music stops after extended screen-off playback.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openBackgroundActivityModal}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 ${
                    isBatteryRestricted
                      ? 'bg-[#1ed760] hover:bg-[#1fdf64] text-black'
                      : 'bg-white/[0.08] hover:bg-white/[0.15] text-white'
                  }`}
                >
                  {isBatteryRestricted ? 'Enable Background Activity' : 'Battery Settings'}
                </button>
              </section>
            )}

            {/* 7. Music Taste Shortcut */}
            <section className="py-6 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Sparkles size={17} className="text-[#1ed760]" />
                  <span>Languages &amp; Favorite Artists</span>
                </h2>
                <p className="text-xs text-neutral-400 mt-1">
                  Update your preferred music languages and artists for recommendations.
                </p>
              </div>
              <Link
                href="/preferences"
                className="px-4 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-white text-xs font-bold transition"
              >
                Open Taste Preferences
              </Link>
            </section>

            {/* 7. Delete Account */}
            <section className="py-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-rose-400 flex items-center gap-2">
                    <Trash2 size={17} />
                    <span>Delete Account</span>
                  </h2>
                  <p className="text-xs text-neutral-400 mt-1">
                    Permanently remove your GaneshSpace Music account and saved profile data.
                  </p>
                </div>

                {!showDeleteConfirm && (
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="px-4 py-2 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 text-xs font-bold transition cursor-pointer"
                  >
                    Delete Account
                  </button>
                )}
              </div>

              {showDeleteConfirm && (
                <form
                  onSubmit={handleDeleteAccount}
                  className="pl-3 border-l-2 border-rose-500 space-y-3 max-w-md"
                >
                  <p className="text-xs text-rose-200">
                    This action cannot be undone. Type <strong>DELETE</strong> to confirm.
                  </p>
                  {hasPassword && (
                    <input
                      type="password"
                      value={deletePwd}
                      onChange={(e) => setDeletePwd(e.target.value)}
                      placeholder="Current password"
                      required
                      className="w-full px-3 py-2.5 rounded-md bg-black/50 border border-rose-500/30 focus:border-rose-400 focus:outline-none text-xs sm:text-sm text-white"
                    />
                  )}
                  <input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="Type DELETE"
                    required
                    className="w-full px-3 py-2.5 rounded-md bg-black/50 border border-rose-500/30 focus:border-rose-400 focus:outline-none text-xs sm:text-sm text-white"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={busyKey === 'delete-account'}
                      className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {busyKey === 'delete-account' && <Loader2 size={13} className="animate-spin" />}
                      <span>Confirm Permanent Delete</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowDeleteConfirm(false);
                        setDeleteConfirmText('');
                        setDeletePwd('');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-bold text-neutral-300 transition cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>
        </div>
      </div>
    </AuthGuard>
  );
}
