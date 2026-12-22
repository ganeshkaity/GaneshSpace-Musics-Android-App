"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import BrandLogo from '../music/BrandLogo';
import { getCookieConsentState } from './CookieConsentBanner';
import {
  getPushConsentState,
  getStoredFcmToken,
  registerDeviceForPush,
  setPushConsentState,
  subscribeForegroundPush,
  syncNativeFcmTokenWithServer,
} from '../../lib/notifications/fcmClient';
import { isCapacitorAndroid } from '../../lib/native/capacitorApiShim';
import { NativeMusicPlayer } from '../../lib/native/nativeMusicPlayer';

const HEARTBEAT_STORAGE_KEY = 'gs_push_last_heartbeat_at';
const HEARTBEAT_INTERVAL_MS = 15 * 60 * 1000;

export default function PushNotificationPrompt() {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid || '';

  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const isCapAndroid = isCapacitorAndroid();
    if (!isCapAndroid && !('Notification' in window)) return undefined;

    let showTimer = null;
    let cancelled = false;

    const evaluatePrompt = async () => {
      // Wait for login inside the Capacitor Android app before showing the notification consent panel
      if (isCapAndroid && !uid) {
        setVisible(false);
        return;
      }

      const cookieConsent = getCookieConsentState();
      if (!cookieConsent) {
        setVisible(false);
        return;
      }

      const pushConsent = getPushConsentState();
      if (isCapAndroid) {
        try {
          const nativeRes = await NativeMusicPlayer.getNotificationPermissionStatus();
          if (cancelled) return;
          const nativeStatus = nativeRes?.status || 'prompt';
          if (nativeStatus === 'granted') {
            const hasToken = Boolean(getStoredFcmToken());
            if (!pushConsent || pushConsent.status !== 'granted' || !hasToken) {
              // Permission already granted (e.g., upgraded from v2.0): silently fetch & register real native FCM token
              NativeMusicPlayer.getFcmToken()
                .then((tokRes) => {
                  if (tokRes?.token) {
                    return syncNativeFcmTokenWithServer({ uid, token: tokRes.token });
                  }
                  return null;
                })
                .catch(() => {});
            }
            setVisible(false);
            return;
          }
          if (nativeStatus === 'denied' || pushConsent) {
            setVisible(false);
            return;
          }
        } catch {
          if (pushConsent) {
            setVisible(false);
            return;
          }
        }
      } else {
        if (Notification.permission === 'granted') {
          if (!pushConsent || pushConsent.status !== 'granted') {
            registerDeviceForPush({ uid }).catch(() => {});
          }
          setVisible(false);
          return;
        }
        if (Notification.permission === 'denied' || pushConsent) {
          setVisible(false);
          return;
        }
      }

      if (showTimer) clearTimeout(showTimer);
      showTimer = setTimeout(() => {
        if (!cancelled) setVisible(true);
      }, 650);
    };

    evaluatePrompt();

    const onCookieUpdated = () => evaluatePrompt();
    const onPushUpdated = () => evaluatePrompt();

    window.addEventListener('gs_cookie_consent_updated', onCookieUpdated);
    window.addEventListener('gs_push_consent_updated', onPushUpdated);
    return () => {
      cancelled = true;
      if (showTimer) clearTimeout(showTimer);
      window.removeEventListener('gs_cookie_consent_updated', onCookieUpdated);
      window.removeEventListener('gs_push_consent_updated', onPushUpdated);
    };
  }, [uid]);

  useEffect(() => {
    if (!visible || typeof document === 'undefined') return undefined;
    const html = document.documentElement;
    const body = document.body;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyOverscroll = body.style.overscrollBehavior;
    const prevBodyPosition = body.style.position;
    const prevBodyTop = body.style.top;
    const prevBodyLeft = body.style.left;
    const prevBodyRight = body.style.right;
    const prevBodyWidth = body.style.width;

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';

    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !busy) {
        setPushConsentState('declined');
        setVisible(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      html.style.overflow = prevHtmlOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevBodyOverscroll;
      body.style.position = prevBodyPosition;
      body.style.top = prevBodyTop;
      body.style.left = prevBodyLeft;
      body.style.right = prevBodyRight;
      body.style.width = prevBodyWidth;
      window.scrollTo(0, scrollY);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible, busy]);

  if (!visible) return null;

  const handleAllow = async () => {
    setBusy(true);
    setErrMsg('');
    try {
      await registerDeviceForPush({ uid });
      setVisible(false);
    } catch (err) {
      setErrMsg(err?.message || 'Unable to enable notifications.');
      setBusy(false);
    }
  };

  const handleDecline = () => {
    setPushConsentState('declined');
    setVisible(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Turn on notifications"
      className="fixed inset-0 z-[260] bg-[#121212] text-white flex flex-col items-center justify-between px-6 py-10 overflow-y-auto overscroll-contain no-scrollbar"
    >
      <div className="h-4 shrink-0" aria-hidden="true" />

      <div className="w-full max-w-sm flex flex-col items-center text-center my-auto space-y-6">
        {/* Stacked Notification Preview Illustration (GS Music Theme) */}
        <div className="relative w-56 h-[86px] mb-2 select-none" aria-hidden="true">
          <div className="absolute left-4 right-4 top-0 h-14 rounded-lg bg-[#222222] border border-white/[0.06]" />
          <div className="absolute left-2 right-2 top-2 h-14 rounded-lg bg-[#1d1d1d] border border-white/[0.08]" />
          <div className="relative top-4 w-full rounded-lg bg-[#f4f4f4] px-3.5 py-3 text-left flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <BrandLogo size={18} />
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-600">
                GS MUSIC
              </span>
            </div>
            <div className="h-2 w-full rounded-sm bg-neutral-300" />
            <div className="h-2 w-2/3 rounded-sm bg-neutral-300" />
          </div>
        </div>

        <div className="space-y-2.5 pt-2">
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Turn on notifications
          </h2>
          <p className="text-sm sm:text-[15px] text-neutral-300 leading-relaxed max-w-xs mx-auto">
            Get updates about new song drops, personalized mixes, mood alerts, and more.
          </p>
        </div>

        {errMsg && <p className="text-xs text-rose-400 max-w-xs">{errMsg}</p>}

        <div className="w-full max-w-[260px] flex flex-col items-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleAllow}
            disabled={busy}
            className="w-full px-6 py-3.5 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] active:scale-[0.99] text-[#0a0a0a] text-sm font-bold transition cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {busy && <Loader2 size={15} className="animate-spin" />}
            <span>Turn on notifications</span>
          </button>

          <button
            type="button"
            onClick={handleDecline}
            disabled={busy}
            className="px-6 py-2.5 text-sm font-semibold text-white/90 hover:text-white transition cursor-pointer"
          >
            Not now
          </button>
        </div>
      </div>

      <p className="max-w-xs text-center text-xs sm:text-[13px] text-neutral-400 leading-relaxed pt-8 shrink-0">
        Manage your notification preferences in{' '}
        <Link href="/setting" onClick={handleDecline} className="text-white underline underline-offset-2 hover:text-[#1ed760]">
          Settings
        </Link>{' '}
        at any time.
      </p>
    </div>
  );
}

/**
 * Mounted globally in root layout to deliver foreground FCM push notifications
 * to the native OS/mobile notification tray and trigger scheduled push heartbeat checks.
 */
export function PushNotificationRuntime() {
  const router = useRouter();
  const { currentUser } = useAuth();
  const uid = currentUser?.uid || '';

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    let unsubscribe = () => {};
    const nativeHandles = [];
    let disposed = false;

    const navigateFromNotification = (rawUrl) => {
      const clean = typeof rawUrl === 'string' ? rawUrl.trim() : '';
      if (clean && clean.startsWith('/') && !clean.startsWith('//')) {
        router.push(clean);
      }
    };

    if (isCapacitorAndroid()) {
      // Handle cold-start notification tap
      NativeMusicPlayer.consumePendingNotificationUrl()
        .then((res) => {
          if (!disposed && res?.url) {
            navigateFromNotification(res.url);
          }
        })
        .catch(() => {});

      // Handle warm-start / in-app notification tap
      NativeMusicPlayer.addListener('fcmNotificationOpened', (evt) => {
        if (!disposed && evt?.url) {
          navigateFromNotification(evt.url);
        }
      })
        .then((h) => {
          if (disposed) h?.remove?.();
          else nativeHandles.push(h);
        })
        .catch(() => {});

      // Silently sync refreshed native FCM tokens when logged in & permitted
      NativeMusicPlayer.addListener('fcmTokenRefreshed', (evt) => {
        if (disposed || !evt?.token || !uid) return;
        const consent = getPushConsentState();
        if (consent?.status === 'declined' || consent?.status === 'paused') return;
        NativeMusicPlayer.getNotificationPermissionStatus()
          .then((res) => {
            if (res?.status === 'granted') {
              return syncNativeFcmTokenWithServer({ uid, token: evt.token });
            }
            return null;
          })
          .catch(() => {});
      })
        .then((h) => {
          if (disposed) h?.remove?.();
          else nativeHandles.push(h);
        })
        .catch(() => {});

      // Keep native FCM token synced once logged in if permission was already granted
      if (uid) {
        const consent = getPushConsentState();
        if (!consent || consent.status === 'granted') {
          NativeMusicPlayer.getNotificationPermissionStatus()
            .then((res) => {
              if (disposed || res?.status !== 'granted') return null;
              return NativeMusicPlayer.getFcmToken().then((tokRes) => {
                if (disposed || !tokRes?.token) return null;
                if (tokRes.token === getStoredFcmToken() && consent?.status === 'granted') {
                  return null;
                }
                return syncNativeFcmTokenWithServer({ uid, token: tokRes.token });
              });
            })
            .catch(() => {});
        }
      }
    }

    const presentForegroundPush = async ({ title, body, image, url, tag }) => {
      // On Capacitor Android, MusicMessagingService displays foreground notifications natively
      if (isCapacitorAndroid()) return;
      // Display strictly in the native OS/mobile push notification tray (no in-app modal/toast)
      try {
        if ('Notification' in window && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
          const swReg =
            regs.find((r) => (r.active?.scriptURL || '').includes('firebase-messaging-sw.js')) ||
            regs[0] ||
            (await navigator.serviceWorker.getRegistration('/'));
          if (swReg?.showNotification) {
            await swReg.showNotification(title, {
              body,
              icon: '/icons/icon-192x192.png',
              badge: '/icons/icon-96x96.png',
              tag: tag || `gs_push_${title.slice(0, 24)}`,
              ...(image ? { image } : {}),
              data: { url: url || '/musics' },
            });
          }
        }
      } catch {}
    };

    const attachListener = () => {
      if (isCapacitorAndroid()) return;
      if (typeof unsubscribe === 'function') unsubscribe();
      unsubscribe = () => {};
      if ('Notification' in window && Notification.permission === 'granted') {
        const consent = getPushConsentState();
        if (!consent || consent.status === 'granted') {
          subscribeForegroundPush((payload) => {
            const title =
              payload?.notification?.title || payload?.data?.title || 'GaneshSpace Music';
            const body = payload?.notification?.body || payload?.data?.body || '';
            const image = payload?.notification?.image || payload?.data?.image || '';
            const url = payload?.fcmOptions?.link || payload?.data?.url || '/musics';
            presentForegroundPush({ title, body, image, url });
          })
            .then((unsub) => {
              if (typeof unsub === 'function') unsubscribe = unsub;
            })
            .catch(() => {});
        }
      }
    };

    attachListener();

    const onConsentUpdated = () => attachListener();
    const onDirectPreview = (evt) => {
      if (evt?.detail?.title) presentForegroundPush(evt.detail);
    };

    window.addEventListener('gs_push_consent_updated', onConsentUpdated);
    window.addEventListener('gs_show_push_preview', onDirectPreview);

    const pingHeartbeat = (forceCheck = false) => {
      try {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (!forceCheck && document.hidden) return;
        const last = Number(window.localStorage.getItem(HEARTBEAT_STORAGE_KEY) || 0);
        const nextScheduled = Number(window.localStorage.getItem('gs_push_next_trigger_at') || 0);
        const isOverdue = nextScheduled > 0 && Date.now() >= nextScheduled;
        if (!forceCheck && !isOverdue && Date.now() - last < HEARTBEAT_INTERVAL_MS) return;

        window.localStorage.setItem(HEARTBEAT_STORAGE_KEY, String(Date.now()));
        fetch('/api/notifications/heartbeat', { method: 'POST' })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.nextTriggerAt) {
              window.localStorage.setItem('gs_push_next_trigger_at', String(d.nextTriggerAt));
            }
          })
          .catch(() => {});
      } catch {}
    };

    const onOnlineReconnect = () => {
      // As soon as any device comes back online, immediately check & flush any queued/overdue push to all devices
      pingHeartbeat(true);
    };
    window.addEventListener('online', onOnlineReconnect);

    const initTimer = setTimeout(() => pingHeartbeat(true), 4000);
    const interval = setInterval(() => pingHeartbeat(false), 5 * 60 * 1000);

    return () => {
      disposed = true;
      nativeHandles.forEach((h) => {
        try {
          h?.remove?.();
        } catch {}
      });
      if (typeof unsubscribe === 'function') unsubscribe();
      clearTimeout(initTimer);
      clearInterval(interval);
      window.removeEventListener('online', onOnlineReconnect);
      window.removeEventListener('gs_push_consent_updated', onConsentUpdated);
      window.removeEventListener('gs_show_push_preview', onDirectPreview);
    };
  }, [uid, router]);

  return null;
}
