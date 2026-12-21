"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  FacebookAuthProvider,
  getRedirectResult,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  linkWithRedirect,
  OAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reauthenticateWithRedirect,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  unlink,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import { deleteDoc, doc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../firebase';
import { getUserProfile, saveUserProfile } from '../lib/music/firestoreClient';
import { canUseNativeMusicPlayer, NativeGoogleAuth } from '../lib/native/nativeMusicPlayer';
import {
  DEFAULT_AUTH_SETTINGS,
  evaluatePasswordRules,
  normalizeAuthSettings,
} from '../lib/auth/authSettings';

const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

function formatAuthError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'This email address is already linked to an account.';
    case 'auth/weak-password':
      return 'Password is too weak. Please choose at least 8 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing authentication.';
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is not enabled yet in Firebase Authentication settings.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to authentication service.';
    case 'auth/requires-recent-login':
      return 'For your security, please re-authenticate or confirm your current password before doing this.';
    case 'auth/provider-already-linked':
      return 'This sign-in provider is already linked to your account.';
    case 'auth/credential-already-in-use':
      return 'This credential is already linked to another account.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method. Please sign in with that method first.';
    case 'auth/no-such-provider':
      return 'That sign-in method is not currently linked to your account.';
    case 'auth/timeout':
      return 'Authentication timed out. Please check your connection and try again.';
    default:
      return err?.message || 'Authentication failed. Please try again.';
  }
}

export function isProfileDetailsComplete(profile) {
  if (!profile) return false;
  if (profile.profileCompleted || profile.onboardingCompleted) return true;
  return Boolean(profile.displayName && profile.dob?.year && profile.gender);
}

export function isOnboardingComplete(profile) {
  return Boolean(profile?.onboardingCompleted);
}

export function resolvePostAuthRoute(profile, fallbackRedirect = '/musics') {
  const safeRedirect =
    typeof fallbackRedirect === 'string' &&
    fallbackRedirect.startsWith('/') &&
    !fallbackRedirect.startsWith('//') &&
    fallbackRedirect !== '/login' &&
    fallbackRedirect !== '/signup'
      ? fallbackRedirect
      : '/musics';

  if (!isProfileDetailsComplete(profile)) {
    return safeRedirect !== '/musics'
      ? `/signup?step=details&redirect=${encodeURIComponent(safeRedirect)}`
      : '/signup?step=details';
  }
  if (!isOnboardingComplete(profile)) {
    return '/preferences';
  }
  return safeRedirect;
}

const TWA_ENV_STORAGE_KEY = 'gs_twa_env_v1';
const REDIRECT_PENDING_KEY = 'gs_auth_redirect_pending_v1';
const AUTH_SETTINGS_CACHE_KEY = 'gs_public_auth_settings_v1';
const REDIRECT_TTL_MS = 2 * 60 * 1000;
const POPUP_TIMEOUT_MS = 45000;
const REDIRECT_RETURN_TIMEOUT_MS = 15000;

function detectAndroidTwa() {
  if (typeof window === 'undefined') return false;
  try {
    if (document.referrer?.startsWith('android-app://')) {
      window.localStorage.setItem(TWA_ENV_STORAGE_KEY, '1');
      return true;
    }
    return window.localStorage.getItem(TWA_ENV_STORAGE_KEY) === '1';
  } catch {
    return Boolean(document.referrer?.startsWith('android-app://'));
  }
}

function savePendingRedirectState(payload = {}) {
  if (typeof window === 'undefined') return;
  const serialized = JSON.stringify({ ...payload, startedAt: Date.now() });
  try {
    window.sessionStorage.setItem(REDIRECT_PENDING_KEY, serialized);
  } catch {}
  try {
    window.localStorage.setItem(REDIRECT_PENDING_KEY, serialized);
  } catch {}
}

function readPendingRedirectState() {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.sessionStorage.getItem(REDIRECT_PENDING_KEY) ||
      window.localStorage.getItem(REDIRECT_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.startedAt || Date.now() - parsed.startedAt > REDIRECT_TTL_MS) {
      clearPendingRedirectState();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function clearPendingRedirectState() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(REDIRECT_PENDING_KEY);
  } catch {}
  try {
    window.localStorage.removeItem(REDIRECT_PENDING_KEY);
  } catch {}
}

async function runPopupWithTimeout(runPopup, timeoutMs = POPUP_TIMEOUT_MS) {
  let timer = null;
  try {
    return await Promise.race([
      runPopup(),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error('Sign-in popup timed out. Please try again.');
          err.code = 'auth/timeout';
          reject(err);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function runPopupWithTwaRedirect(runPopup, runRedirect, redirectMeta = {}) {
  // Always attempt popup sign-in first (including mobile browsers & Android TWA Custom Tabs):
  // modern Chrome/Safari storage partitioning causes cross-origin signInWithRedirect to drop
  // redirect state, whereas direct click-triggered popups avoid third-party cookie partitioning.
  try {
    const result = await runPopupWithTimeout(runPopup);
    return { redirecting: false, result };
  } catch (popupErr) {
    const code = popupErr?.code || '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      savePendingRedirectState(redirectMeta);
      await runRedirect();
      return { redirecting: true, result: null };
    }
    throw popupErr;
  }
}

const SAFE_INITIAL_AUTH_SETTINGS = {
  ...DEFAULT_AUTH_SETTINGS,
  methods: {
    email: true,
    phone: false,
    google: false,
    facebook: false,
    apple: false,
  },
};

function readCachedAuthSettings() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_SETTINGS_CACHE_KEY);
    return raw ? normalizeAuthSettings(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [redirectPending, setRedirectPending] = useState(false);
  const [redirectTargetAfterAuth, setRedirectTargetAfterAuth] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSettings, setAuthSettings] = useState(() => readCachedAuthSettings() || SAFE_INITIAL_AUTH_SETTINGS);
  const [authSettingsLoaded, setAuthSettingsLoaded] = useState(false);
  const [, setAuthTick] = useState(0);
  const emailAuthInFlightRef = useRef(false);
  const providerAuthInFlightRef = useRef(false);
  const [isConfigured] = useState(() => {
    if (typeof window === 'undefined') return false;
    return isFirebaseConfigured();
  });

  const clearAuthError = useCallback(() => setAuthError(''), []);

  const refreshAuthSettings = useCallback(async () => {
    try {
      const res = await fetch(`/api/auth/settings?_=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json();
      if (data?.success && data?.settings) {
        const normalized = normalizeAuthSettings(data.settings);
        setAuthSettings(normalized);
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(AUTH_SETTINGS_CACHE_KEY, JSON.stringify(normalized));
          } catch {}
        }
        return normalized;
      }
    } catch {
      // Fall back to cached config if already present
    } finally {
      setAuthSettingsLoaded(true);
    }
    const cached = readCachedAuthSettings();
    if (cached) return cached;
    setAuthSettings(DEFAULT_AUTH_SETTINGS);
    return DEFAULT_AUTH_SETTINGS;
  }, []);

  useEffect(() => {
    void refreshAuthSettings();
  }, [refreshAuthSettings]);

  const loadProfileForUser = useCallback(async (fbUser) => {
    if (!fbUser?.uid) {
      setUserProfile(null);
      return null;
    }
    let profile = await getUserProfile(fbUser.uid);
    if (!profile) {
      profile = await saveUserProfile(fbUser.uid, {
        uid: fbUser.uid,
        email: fbUser.email || '',
        phoneNumber: fbUser.phoneNumber || '',
        displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Music Listener',
        photoURL: fbUser.photoURL || '',
        providerId: fbUser.providerData?.[0]?.providerId || 'password',
        linkedProviders: (fbUser.providerData || []).map((p) => p.providerId),
        profileCompleted: false,
        onboardingCompleted: false,
        createdAt: new Date().toISOString(),
      });
    }
    setUserProfile(profile);
    return profile;
  }, []);

  useEffect(() => {
    if (!auth) {
      setCurrentUser(null);
      setUserProfile(null);
      setLoading(false);
      return undefined;
    }

    // Persist TWA environment early before SPA navigation replaces document.referrer
    detectAndroidTwa();

    let active = true;
    let redirectDone = false;
    let latestAuthUser = undefined;

    const pendingFlag = readPendingRedirectState();
    if (pendingFlag) {
      setRedirectPending(true);
      if (pendingFlag.redirectTo) {
        setRedirectTargetAfterAuth(pendingFlag.redirectTo);
      }
    }

    const redirectSafetyTimer = pendingFlag
      ? setTimeout(() => {
          if (!active) return;
          clearPendingRedirectState();
          setRedirectPending(false);
          if (!auth?.currentUser) {
            setAuthError(
              'Google sign-in timed out before completing. Please try again or continue with Email & Password.'
            );
          }
        }, REDIRECT_RETURN_TIMEOUT_MS)
      : null;

    const finalizeLoadingIfReady = () => {
      if (!active) return;
      if (redirectDone && latestAuthUser !== undefined) {
        setLoading(false);
      }
    };

    // Complete pending OAuth redirect logins BEFORE releasing loading gate
    getRedirectResult(auth)
      .then(async (cred) => {
        if (!active) return;
        if (cred?.user) {
          clearPendingRedirectState();
          setRedirectPending(false);
          if (typeof window !== 'undefined') {
            try {
              window.localStorage.removeItem(`gs_2fa_verified_${cred.user.uid}`);
            } catch {}
          }
          const existing = await getUserProfile(cred.user.uid);
          const profile = existing
            ? await saveUserProfile(cred.user.uid, {
                linkedProviders: cred.user.providerData.map((p) => p.providerId),
                photoURL: cred.user.photoURL || existing.photoURL || '',
                email: cred.user.email || existing.email || '',
              })
            : await saveUserProfile(cred.user.uid, {
                uid: cred.user.uid,
                email: cred.user.email || '',
                displayName: cred.user.displayName || cred.user.email?.split('@')[0] || 'Music Listener',
                photoURL: cred.user.photoURL || '',
                providerId: cred.user.providerData?.[0]?.providerId || 'google.com',
                linkedProviders: cred.user.providerData.map((p) => p.providerId),
                profileCompleted: false,
                onboardingCompleted: false,
                createdAt: new Date().toISOString(),
              });
          setCurrentUser(cred.user);
          setUserProfile(profile);
          setAuthTick((n) => n + 1);
        } else if (pendingFlag) {
          if (typeof auth.authStateReady === 'function') {
            await auth.authStateReady().catch(() => {});
          }
          if (!active) return;
          clearPendingRedirectState();
          setRedirectPending(false);
          if (!auth.currentUser) {
            setAuthError(
              'Authentication did not finish returning from Google. Please try again or continue with Email & Password.'
            );
          }
        } else {
          clearPendingRedirectState();
          setRedirectPending(false);
        }
      })
      .catch((err) => {
        if (!active) return;
        clearPendingRedirectState();
        setRedirectPending(false);
        setAuthError(formatAuthError(err));
      })
      .finally(() => {
        redirectDone = true;
        if (redirectSafetyTimer) clearTimeout(redirectSafetyTimer);
        finalizeLoadingIfReady();
      });

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      latestAuthUser = fbUser || null;
      if (fbUser) {
        setCurrentUser(fbUser);
        await loadProfileForUser(fbUser);
        clearPendingRedirectState();
        setRedirectPending(false);
      } else {
        setCurrentUser(null);
        setUserProfile(null);
      }
      finalizeLoadingIfReady();
    });

    return () => {
      active = false;
      if (redirectSafetyTimer) clearTimeout(redirectSafetyTimer);
      unsubscribe();
    };
  }, [loadProfileForUser]);

  const refreshUserProfile = useCallback(async () => {
    if (!auth?.currentUser) return null;
    const p = await getUserProfile(auth.currentUser.uid);
    setUserProfile(p);
    return p;
  }, []);

  const updateUserProfile = useCallback(async (patch = {}) => {
    if (!auth?.currentUser) return null;
    const fbUser = auth.currentUser;
    if (patch.displayName || patch.photoURL) {
      await updateProfile(fbUser, {
        displayName: patch.displayName ?? fbUser.displayName ?? undefined,
        photoURL: patch.photoURL ?? fbUser.photoURL ?? undefined,
      }).catch(() => {});
    }
    const saved = await saveUserProfile(fbUser.uid, patch);
    setUserProfile(saved);
    return saved;
  }, []);

  const signInWithEmail = useCallback(async (email, password) => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.removeItem(`gs_2fa_verified_${cred.user.uid}`);
        } catch {}
      }
      const profile = await loadProfileForUser(cred.user);
      return { user: cred.user, profile, isNewUser: false };
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, [loadProfileForUser]);

  /**
   * Unified Email/Password authentication used by both Sign In and Sign Up.
   * 1. Attempts signInWithEmailAndPassword first so existing accounts always verify password.
   * 2. Only creates a new account if sign-in fails with user-not-found / invalid-credential
   *    AND createUserWithEmailAndPassword confirms the email is not already registered.
   * Never bypasses password verification for existing emails.
   */
  const authenticateWithEmail = useCallback(
    async ({ email, password, validateNewPassword = false }) => {
      if (!auth) throw new Error('Firebase Authentication is not configured.');
      const cleanEmail = (email || '').trim();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('Please enter a valid email address.');
      }
      if (!password) {
        throw new Error('Please enter your password.');
      }
      if (emailAuthInFlightRef.current) {
        throw new Error('Authentication already in progress. Please wait.');
      }

      emailAuthInFlightRef.current = true;
      setAuthError('');
      try {
        try {
          const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
          if (typeof window !== 'undefined') {
            try {
              window.localStorage.removeItem(`gs_2fa_verified_${cred.user.uid}`);
            } catch {}
          }
          const profile = await loadProfileForUser(cred.user);
          return { user: cred.user, profile, isNewUser: false };
        } catch (signInErr) {
          const code = signInErr?.code || '';
          if (code === 'auth/wrong-password') {
            throw new Error('Incorrect email or password. Please check your credentials and try again.');
          }
          if (code !== 'auth/user-not-found' && code !== 'auth/invalid-credential') {
            throw signInErr;
          }

          if (validateNewPassword) {
            const evalRes = evaluatePasswordRules(password, authSettings.passwordRules);
            if (!evalRes.allOk) {
              throw new Error(
                'Incorrect password for an existing account, or meet all password requirements below to create a new account.'
              );
            }
          } else if (password.length < 6) {
            throw new Error(
              'Incorrect email or password. New accounts require at least 6 characters.'
            );
          }

          try {
            const newCred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
            const defaultName = cleanEmail.split('@')[0] || 'Music Listener';
            await updateProfile(newCred.user, { displayName: defaultName }).catch(() => {});
            const profile = await saveUserProfile(newCred.user.uid, {
              uid: newCred.user.uid,
              email: newCred.user.email || cleanEmail,
              displayName: defaultName,
              photoURL: newCred.user.photoURL || '',
              providerId: 'password',
              linkedProviders: ['password'],
              profileCompleted: false,
              onboardingCompleted: false,
              createdAt: new Date().toISOString(),
            });
            setCurrentUser(newCred.user);
            setUserProfile(profile);
            return { user: newCred.user, profile, isNewUser: true };
          } catch (createErr) {
            if (createErr?.code === 'auth/email-already-in-use') {
              throw new Error(
                'Incorrect password for this existing account. If you normally sign in with Google or Facebook, please continue with that provider.'
              );
            }
            throw createErr;
          }
        }
      } catch (err) {
        throw new Error(formatAuthError(err));
      } finally {
        emailAuthInFlightRef.current = false;
      }
    },
    [loadProfileForUser, authSettings.passwordRules]
  );

  const signUpWithEmail = useCallback(
    async ({
      email,
      password,
      displayName,
      dob = null,
      gender = '',
      marketingOptOut = false,
      shareData = false,
      twoFactorEnabled = false,
    }) => {
      if (!auth) throw new Error('Firebase Authentication is not configured.');
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const cleanName = (displayName || '').trim() || email.split('@')[0];
        await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
        const profile = await saveUserProfile(cred.user.uid, {
          uid: cred.user.uid,
          email: cred.user.email || email.trim(),
          displayName: cleanName,
          photoURL: cred.user.photoURL || '',
          dob,
          gender,
          marketingOptOut: Boolean(marketingOptOut),
          shareData: Boolean(shareData),
          twoFactorEnabled: Boolean(twoFactorEnabled),
          providerId: 'password',
          profileCompleted: true,
          onboardingCompleted: false,
          createdAt: new Date().toISOString(),
        });
        if (twoFactorEnabled && typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(
              `gs_2fa_verified_${cred.user.uid}`,
              cred.user.metadata?.lastSignInTime || 'verified'
            );
          } catch {}
        }
        setUserProfile(profile);
        return { user: cred.user, profile };
      } catch (err) {
        throw new Error(formatAuthError(err));
      }
    },
    []
  );

  const signInWithProvider = useCallback(
    async (providerName, { redirectTo = '/musics' } = {}) => {
      if (!auth) throw new Error('Firebase Authentication is not configured.');
      if (providerAuthInFlightRef.current) {
        return { redirecting: false, ignoredDuplicate: true };
      }
      providerAuthInFlightRef.current = true;
      setAuthError('');
      try {
        let cred = null;
        if (providerName === 'google' && canUseNativeMusicPlayer()) {
          const serverClientId =
            (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID) ||
            '';
          const nativeRes = await NativeGoogleAuth.signIn({ serverClientId });
          if (!nativeRes?.idToken) {
            throw new Error(
              'Google Sign-In did not return an ID token. Please check OAuth configuration.'
            );
          }
          const gCred = GoogleAuthProvider.credential(nativeRes.idToken);
          cred = await signInWithCredential(auth, gCred);
        } else {
          let provider;
          if (providerName === 'google') {
            provider = new GoogleAuthProvider();
            provider.setCustomParameters({ prompt: 'select_account' });
          } else if (providerName === 'facebook') {
            provider = new FacebookAuthProvider();
          } else if (providerName === 'apple') {
            provider = new OAuthProvider('apple.com');
          } else {
            throw new Error('Unsupported sign-in provider.');
          }
          const authFlow = await runPopupWithTwaRedirect(
            () => signInWithPopup(auth, provider),
            () => signInWithRedirect(auth, provider),
            { provider: providerName, redirectTo }
          );
          if (authFlow.redirecting) return { redirecting: true };
          cred = authFlow.result;
        }
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.removeItem(`gs_2fa_verified_${cred.user.uid}`);
          } catch {}
        }
        const existing = await getUserProfile(cred.user.uid);
        const profile = existing
          ? await saveUserProfile(cred.user.uid, {
              linkedProviders: cred.user.providerData.map((p) => p.providerId),
              photoURL: cred.user.photoURL || existing.photoURL || '',
              email: cred.user.email || existing.email || '',
            })
          : await saveUserProfile(cred.user.uid, {
              uid: cred.user.uid,
              email: cred.user.email || '',
              displayName: cred.user.displayName || cred.user.email?.split('@')[0] || 'Music Listener',
              photoURL: cred.user.photoURL || '',
              providerId: cred.user.providerData?.[0]?.providerId || providerName,
              linkedProviders: cred.user.providerData.map((p) => p.providerId),
              profileCompleted: false,
              onboardingCompleted: false,
              createdAt: new Date().toISOString(),
            });
        setCurrentUser(cred.user);
        setUserProfile(profile);
        return { user: cred.user, profile };
      } catch (err) {
        throw new Error(formatAuthError(err));
      } finally {
        providerAuthInFlightRef.current = false;
      }
    },
    []
  );

  const createRecaptchaVerifier = useCallback((containerId) => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    return new RecaptchaVerifier(auth, containerId, { size: 'invisible' });
  }, []);

  const sendPhoneOtp = useCallback(async (phoneNumber, appVerifier) => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    try {
      return await signInWithPhoneNumber(auth, phoneNumber.trim(), appVerifier);
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, []);

  const sendPasswordReset = useCallback(async (email) => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, []);

  /** Re-authenticates current user via password credential or Google popup when required. */
  const ensureRecentAuth = useCallback(async (currentPassword = '') => {
    const fbUser = auth?.currentUser;
    if (!fbUser) throw new Error('You must be signed in.');
    const providers = (fbUser.providerData || []).map((p) => p.providerId);
    if (providers.includes('password') && currentPassword) {
      const targetEmail = fbUser.email || userProfile?.email || '';
      if (!targetEmail) throw new Error('Account email is missing for re-authentication.');
      const cred = EmailAuthProvider.credential(targetEmail, currentPassword);
      await reauthenticateWithCredential(fbUser, cred);
      return;
    }
    if (providers.includes('google.com') && !currentPassword) {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const authFlow = await runPopupWithTwaRedirect(
        () => reauthenticateWithPopup(fbUser, provider),
        () => reauthenticateWithRedirect(fbUser, provider)
      );
      if (authFlow.redirecting) return { redirecting: true };
    }
  }, [userProfile?.email]);

  const linkGoogleAccount = useCallback(async () => {
    if (!auth?.currentUser) throw new Error('Please log in first.');
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const authFlow = await runPopupWithTwaRedirect(
        () => linkWithPopup(auth.currentUser, provider),
        () => linkWithRedirect(auth.currentUser, provider)
      );
      if (authFlow.redirecting) return { redirecting: true };
      const res = authFlow.result;
      const saved = await saveUserProfile(res.user.uid, {
        linkedProviders: res.user.providerData.map((p) => p.providerId),
        photoURL: res.user.photoURL || userProfile?.photoURL || '',
      });
      setUserProfile(saved);
      setAuthTick((n) => n + 1);
      return res.user;
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, [userProfile?.photoURL]);

  const linkEmailPassword = useCallback(async (emailInput, newPassword) => {
    if (!auth?.currentUser) throw new Error('Please log in first.');
    const targetEmail = (emailInput || auth.currentUser.email || userProfile?.email || '').trim();
    if (!targetEmail || !targetEmail.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }
    if (!newPassword || newPassword.length < 8) {
      throw new Error('Password must be at least 8 characters.');
    }
    try {
      const cred = EmailAuthProvider.credential(targetEmail, newPassword);
      const res = await linkWithCredential(auth.currentUser, cred);
      const saved = await saveUserProfile(res.user.uid, {
        email: targetEmail,
        linkedProviders: res.user.providerData.map((p) => p.providerId),
      });
      setUserProfile(saved);
      setAuthTick((n) => n + 1);
      return res.user;
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, [userProfile?.email]);

  const unlinkProvider = useCallback(async (providerId) => {
    if (!auth?.currentUser) throw new Error('Please log in first.');
    const providers = auth.currentUser.providerData || [];
    if (providers.length <= 1) {
      throw new Error('You must keep at least one sign-in method connected to your account.');
    }
    try {
      const updatedUser = await unlink(auth.currentUser, providerId);
      const saved = await saveUserProfile(updatedUser.uid, {
        linkedProviders: updatedUser.providerData.map((p) => p.providerId),
      });
      setUserProfile(saved);
      setAuthTick((n) => n + 1);
      return updatedUser;
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, []);

  const sendVerificationEmail = useCallback(async () => {
    if (!auth?.currentUser) throw new Error('Please log in first.');
    if (auth.currentUser.emailVerified) {
      return { alreadyVerified: true };
    }
    try {
      await sendEmailVerification(auth.currentUser);
      return { alreadyVerified: false };
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, []);

  const reloadCurrentUser = useCallback(async () => {
    if (!auth?.currentUser) return null;
    await auth.currentUser.reload();
    setCurrentUser(auth.currentUser);
    setAuthTick((n) => n + 1);
    if (auth.currentUser.email) {
      const saved = await saveUserProfile(auth.currentUser.uid, {
        email: auth.currentUser.email,
        emailVerified: Boolean(auth.currentUser.emailVerified),
        linkedProviders: (auth.currentUser.providerData || []).map((p) => p.providerId),
      });
      setUserProfile(saved);
    }
    return auth.currentUser;
  }, []);

  const changeUserPassword = useCallback(async ({ currentPassword = '', newPassword }) => {
    if (!auth?.currentUser) throw new Error('Please log in first.');
    if (!newPassword || newPassword.length < 8) {
      throw new Error('New password must be at least 8 characters.');
    }
    try {
      await ensureRecentAuth(currentPassword);
      await updatePassword(auth.currentUser, newPassword);
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, [ensureRecentAuth]);

  const changeUserEmail = useCallback(async ({ currentPassword = '', newEmail }) => {
    if (!auth?.currentUser) throw new Error('Please log in first.');
    const trimmed = (newEmail || '').trim();
    if (!trimmed || !trimmed.includes('@')) {
      throw new Error('Please enter a valid new email address.');
    }
    try {
      await ensureRecentAuth(currentPassword);
      await verifyBeforeUpdateEmail(auth.currentUser, trimmed);
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, [ensureRecentAuth]);

  const deleteUserAccount = useCallback(async ({ currentPassword = '' } = {}) => {
    if (!auth?.currentUser) throw new Error('Please log in first.');
    const uid = auth.currentUser.uid;
    try {
      await ensureRecentAuth(currentPassword);
      if (db) {
        await deleteDoc(doc(db, 'users', uid)).catch(() => {});
      }
      await deleteUser(auth.currentUser);
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(`gs_user_profile_${uid}`);
        window.localStorage.removeItem(`gs_2fa_verified_${uid}`);
      }
      setCurrentUser(null);
      setUserProfile(null);
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, [ensureRecentAuth]);

  const logout = useCallback(async () => {
    if (!auth) return;
    const uid = auth.currentUser?.uid;
    if (uid && typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(`gs_2fa_verified_${uid}`);
      } catch {}
    }
    await signOut(auth);
    setCurrentUser(null);
    setUserProfile(null);
  }, []);

  const value = {
    currentUser,
    userProfile,
    loading,
    redirectPending,
    redirectTargetAfterAuth,
    authError,
    authSettings,
    authSettingsLoaded,
    refreshAuthSettings,
    clearAuthError,
    isConfigured,
    authenticateWithEmail,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle: (opts) => signInWithProvider('google', opts),
    signInWithFacebook: (opts) => signInWithProvider('facebook', opts),
    signInWithApple: (opts) => signInWithProvider('apple', opts),
    createRecaptchaVerifier,
    sendPhoneOtp,
    sendPasswordReset,
    updateUserProfile,
    refreshUserProfile,
    linkGoogleAccount,
    linkEmailPassword,
    unlinkProvider,
    sendVerificationEmail,
    reloadCurrentUser,
    changeUserPassword,
    changeUserEmail,
    deleteUserAccount,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
