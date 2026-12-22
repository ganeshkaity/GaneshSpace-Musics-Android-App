"use client";

import { getApp, getApps } from 'firebase/app';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { getFirebaseConfig } from '../../firebase';
import { isCapacitorAndroid } from '../native/capacitorApiShim';
import { NativeMusicPlayer } from '../native/nativeMusicPlayer';

const DEVICE_ID_KEY = 'gs_notification_device_id';
const PUSH_CONSENT_KEY = 'gs_push_consent_v1';
const FCM_TOKEN_KEY = 'gs_fcm_device_token';

export function getOrCreateDeviceId() {
  if (typeof window === 'undefined') return '';
  try {
    let existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (!existing) {
      const rand =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID().slice(0, 12)
          : Math.random().toString(36).slice(2, 14);
      existing = `gs_dev_${rand}`;
      window.localStorage.setItem(DEVICE_ID_KEY, existing);
    }
    return existing;
  } catch {
    return 'gs_dev_browser';
  }
}

export function getDeviceMetadata() {
  if (typeof window === 'undefined') {
    return { deviceName: 'Web Browser', platform: 'web' };
  }
  if (isCapacitorAndroid()) {
    return {
      deviceName: 'GaneshSpace Music (Android)',
      platform: 'android-app',
    };
  }
  const ua = navigator.userAgent || '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  const os = /Windows/i.test(ua)
    ? 'Windows'
    : /Android/i.test(ua)
      ? 'Android'
      : /iPhone|iPad|iPod/i.test(ua)
        ? 'iOS'
        : /Mac OS X/i.test(ua)
          ? 'macOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Device';

  return {
    deviceName: `${browser} on ${os}`,
    platform: isMobile ? 'mobile-web' : 'desktop-web',
  };
}

export function getPushConsentState() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PUSH_CONSENT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setPushConsentState(status) {
  if (typeof window === 'undefined') return null;
  const payload = {
    status, // 'granted' | 'declined' | 'paused'
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(PUSH_CONSENT_KEY, JSON.stringify(payload));
    window.dispatchEvent(new CustomEvent('gs_push_consent_updated', { detail: payload }));
  } catch {}
  return payload;
}

export function getStoredFcmToken() {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(FCM_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export async function getMessagingInstance() {
  if (typeof window === 'undefined') return null;
  const supported = await isSupported().catch(() => false);
  if (!supported || getApps().length === 0) return null;
  try {
    return getMessaging(getApp());
  } catch {
    return null;
  }
}

function waitForActiveServiceWorker(reg, timeoutMs = 8000) {
  if (!reg) throw new Error('Service Worker registration failed.');
  if (reg.active) return Promise.resolve(reg);
  const worker = reg.installing || reg.waiting;
  if (!worker) return Promise.resolve(reg);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(reg), timeoutMs);
    worker.addEventListener('statechange', () => {
      if (worker.state === 'activated' || worker.state === 'redundant') {
        clearTimeout(timer);
        resolve(reg);
      }
    });
  });
}

function withTimeout(promise, ms, errMessage) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(errMessage)), ms)),
  ]);
}

export async function syncNativeFcmTokenWithServer({ uid = '', token = '' } = {}) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    throw new Error('Empty FCM device token.');
  }
  const deviceId = getOrCreateDeviceId();
  const meta = getDeviceMetadata();

  const res = await fetch('/api/notifications/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      uid: uid || '',
      token: cleanToken,
      deviceId,
      deviceName: meta.deviceName,
      platform: meta.platform,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to register push device with server.');
  }

  try {
    window.localStorage.setItem(FCM_TOKEN_KEY, cleanToken);
  } catch {}
  setPushConsentState('granted');

  return {
    token: cleanToken,
    tokenHash: data.tokenHash,
    deviceId,
    deviceName: meta.deviceName,
  };
}

export async function registerDeviceForPush({ uid = '' } = {}) {
  if (typeof window === 'undefined') {
    throw new Error('Push notifications are only available in the browser.');
  }

  // Capacitor Android: use native Firebase Cloud Messaging (WebView does not support Web Push)
  if (isCapacitorAndroid()) {
    const permRes = await NativeMusicPlayer.requestNotificationPermission();
    const status = permRes?.status || 'denied';
    if (status !== 'granted') {
      setPushConsentState('declined');
      throw new Error(
        'Notification permission was denied. Enable it in Android App Settings -> Notifications and try again.'
      );
    }
    const tokenRes = await NativeMusicPlayer.getFcmToken();
    const token = String(tokenRes?.token || '').trim();
    if (!token) {
      throw new Error('Could not obtain a native Firebase push token for this Android device.');
    }
    return syncNativeFcmTokenWithServer({ uid, token });
  }

  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua);

  if (window.isSecureContext === false) {
    throw new Error(
      'Mobile push notifications require HTTPS (or localhost). Open this site over an HTTPS link.'
    );
  }

  if (!('Notification' in window)) {
    if (isIOS) {
      throw new Error(
        'On iPhone/iPad, tap Share -> Add to Home Screen first, then open the installed app to enable notifications.'
      );
    }
    throw new Error('This mobile browser does not support Web Push Notifications.');
  }

  if (Notification.permission === 'denied') {
    throw new Error(
      'Notifications are blocked for this site. Open your browser Site Settings -> Notifications -> Allow, then try again.'
    );
  }

  // IMPORTANT: Invoke Notification.requestPermission() synchronously inside the tap handler
  // BEFORE any await so iOS Safari and Android Chrome preserve the user gesture.
  const permissionPromise =
    Notification.permission === 'granted'
      ? Promise.resolve('granted')
      : Promise.resolve(Notification.requestPermission());

  const permission = await permissionPromise;
  if (permission !== 'granted') {
    setPushConsentState('declined');
    throw new Error(
      permission === 'denied'
        ? 'Notification permission was blocked. Enable it in browser Site Settings and try again.'
        : 'Notification permission prompt was dismissed.'
    );
  }

  if (!('serviceWorker' in navigator)) {
    throw new Error('Service Workers are unavailable in this browser context (try standard mode or HTTPS).');
  }

  const supported = await isSupported().catch(() => false);
  if (!supported) {
    throw new Error('Firebase Messaging is not supported on this browser.');
  }

  const cfg = getFirebaseConfig();
  const vapidKey = (process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY || '').trim();
  if (!cfg?.apiKey || !cfg?.projectId || !cfg?.messagingSenderId || !cfg?.appId) {
    throw new Error('Firebase web configuration is incomplete.');
  }
  if (!vapidKey) {
    throw new Error('NEXT_PUBLIC_FIREBASE_VAPID_KEY is missing.');
  }

  const swParams = new URLSearchParams({
    apiKey: cfg.apiKey,
    authDomain: cfg.authDomain || `${cfg.projectId}.firebaseapp.com`,
    projectId: cfg.projectId,
    storageBucket: cfg.storageBucket || '',
    messagingSenderId: cfg.messagingSenderId,
    appId: cfg.appId,
  });

  const swReg = await withTimeout(
    navigator.serviceWorker.register(
      `/firebase-messaging-sw.js?${swParams.toString()}`,
      { scope: '/' }
    ),
    10000,
    'Notification Service Worker registration timed out.'
  );
  await waitForActiveServiceWorker(swReg, 8000);

  const messaging = getMessaging(getApp());
  const token = await withTimeout(
    getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swReg,
    }),
    12000,
    'Could not get Firebase push token in time. Check mobile network/HTTPS and retry.'
  );

  if (!token) {
    throw new Error('Could not obtain a Firebase push token for this device.');
  }

  const deviceId = getOrCreateDeviceId();
  const meta = getDeviceMetadata();

  const res = await fetch('/api/notifications/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      uid: uid || '',
      token,
      deviceId,
      deviceName: meta.deviceName,
      platform: meta.platform,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to register push device with server.');
  }

  try {
    window.localStorage.setItem(FCM_TOKEN_KEY, token);
  } catch {}
  setPushConsentState('granted');

  return {
    token,
    tokenHash: data.tokenHash,
    deviceId,
    deviceName: meta.deviceName,
  };
}

export async function subscribeForegroundPush(onPayload) {
  const messaging = await getMessagingInstance();
  if (!messaging) return () => {};
  return onMessage(messaging, (payload) => {
    if (typeof onPayload === 'function') onPayload(payload);
  });
}
