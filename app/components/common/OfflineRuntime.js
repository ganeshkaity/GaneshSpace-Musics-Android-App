"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import OfflineView from './OfflineView';

/**
 * Detects runtime browser/PWA network drops while inside the app and surfaces the editorial
 * "You are offline" screen until connectivity resumes (or is manually dismissed).
 */
export default function OfflineRuntime() {
  const pathname = usePathname() || '/';
  const [isOffline, setIsOffline] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return undefined;

    const syncStatus = () => {
      const offline = navigator.onLine === false;
      setIsOffline(offline);
      if (!offline) {
        setDismissed(false);
      }
    };

    const handleOffline = () => {
      setIsOffline(true);
      setDismissed(false);
    };

    const handleOnline = () => {
      setIsOffline(false);
      setDismissed(false);
    };

    syncStatus();
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  const handleRetry = useCallback(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine !== false) {
      setIsOffline(false);
      setDismissed(false);
    }
  }, []);

  if (pathname === '/offline' || !isOffline || dismissed) {
    return null;
  }

  return (
    <OfflineView
      mode="overlay"
      onRetry={handleRetry}
      onDismiss={() => setDismissed(true)}
    />
  );
}
