"use client";

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Library, RefreshCw, WifiOff } from 'lucide-react';
import BrandLogo from '../music/BrandLogo';
import {
  BeatSnakeFullscreen,
  BeatSnakeIcon,
  MemoryBeatFullscreen,
  MemoryBeatIcon,
  TempoRunFullscreen,
  TempoRunIcon,
} from './OfflineMiniGames';

/**
 * Flat, containerless, gradient-free "You are offline" screen.
 * Shows only clean copy + centered buttons + bottom mini-game launchers.
 * Launching a game switches to a dedicated full-screen view with no clutter.
 */
export default function OfflineView({ mode = 'page', onRetry = null, onDismiss = null }) {
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  const [restored, setRestored] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [activeGame, setActiveGame] = useState(null); // null | 'tempo' | 'snake' | 'memory'

  const verifyOnline = useCallback(async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 4000) : null;
    try {
      const res = await fetch(`/api/auth/settings?_ping=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller?.signal,
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }, []);

  const handleRetry = useCallback(async () => {
    setChecking(true);
    setStatusNote('');
    const online = await verifyOnline();
    if (online) {
      setRestored(true);
      setStatusNote('Connection restored. Returning to music...');
      if (onRetry) {
        onRetry();
      } else {
        setTimeout(() => {
          router.replace('/musics');
        }, 400);
      }
      setChecking(false);
      return;
    }
    setStatusNote('Still offline. Check your Wi-Fi or mobile data and try again.');
    setChecking(false);
  }, [onRetry, router, verifyOnline]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onOnline = async () => {
      const reallyOnline = await verifyOnline();
      if (!reallyOnline) return;
      setRestored(true);
      setStatusNote('Connection restored.');
      if (mode === 'page') {
        setTimeout(() => {
          router.replace('/musics');
        }, 450);
      } else if (onRetry) {
        onRetry();
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [mode, onRetry, router, verifyOnline]);

  if (activeGame === 'tempo') {
    return <TempoRunFullscreen onExit={() => setActiveGame(null)} />;
  }
  if (activeGame === 'snake') {
    return <BeatSnakeFullscreen onExit={() => setActiveGame(null)} />;
  }
  if (activeGame === 'memory') {
    return <MemoryBeatFullscreen onExit={() => setActiveGame(null)} />;
  }

  return (
    <div
      className={`${
        mode === 'overlay'
          ? 'fixed inset-0 z-[190] overflow-y-auto'
          : 'min-h-screen'
      } bg-[#121212] text-white flex flex-col justify-between px-5 sm:px-8 py-5 sm:py-8`}
    >
      {/* Top Brand Header */}
      <header className="max-w-4xl w-full mx-auto flex items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-2.5">
          <BrandLogo size={28} />
          <span className="text-sm sm:text-base font-black tracking-tight text-white">
            GaneshSpace <span className="text-[#1ed760]">Music</span>
          </span>
        </div>

        <span
          className={`font-mono text-[11px] font-bold uppercase tracking-[0.14em] ${
            restored ? 'text-[#1ed760]' : 'text-neutral-500'
          }`}
        >
          {restored ? 'ONLINE' : 'OFFLINE'}
        </span>
      </header>

      {/* Center Clean Text + Centered Two Buttons (Zero Containers / Zero Gradients / Zero Pills) */}
      <main className="max-w-lg w-full mx-auto my-auto py-12 flex flex-col items-center text-center space-y-5">
        <div className="inline-flex items-center gap-2 text-[#1ed760]">
          <WifiOff size={20} strokeWidth={2.2} />
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em]">
            {restored ? 'CONNECTED' : 'NO CONNECTION'}
          </span>
        </div>

        <div className="space-y-2.5">
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white leading-[1.06]">
            {restored ? 'Back online.' : 'You are offline.'}
          </h1>
          <p className="text-sm sm:text-[15px] text-neutral-400 leading-relaxed max-w-sm mx-auto">
            {restored
              ? 'Network is back. Opening GaneshSpace Music.'
              : 'No internet connection right now. Reconnect to stream tracks and lyrics.'}
          </p>
        </div>

        {statusNote && (
          <p
            className={`text-xs font-medium ${
              restored ? 'text-[#1ed760]' : 'text-amber-300'
            }`}
          >
            {statusNote}
          </p>
        )}

        <div className="pt-2 flex flex-wrap items-center justify-center gap-3 w-full">
          <button
            type="button"
            onClick={handleRetry}
            disabled={checking}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-[#1ed760] hover:bg-[#1fdf64] text-[#0a0a0a] text-sm font-bold transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={15} className={checking ? 'animate-spin' : ''} />
            <span>{checking ? 'Checking...' : 'Try Again'}</span>
          </button>

          {mode === 'page' ? (
            <Link
              href="/musics/library"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded border border-white/20 hover:border-white/45 text-neutral-200 hover:text-white text-sm font-semibold transition"
            >
              <Library size={15} />
              <span>Library</span>
            </Link>
          ) : (
            onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded border border-white/20 hover:border-white/45 text-neutral-200 hover:text-white text-sm font-semibold transition cursor-pointer"
              >
                <span>Dismiss</span>
              </button>
            )
          )}
        </div>
      </main>

      {/* Bottom Mini-Game Launcher (Plain Hairline Row, SVG Logo + Name, Launches Fullscreen) */}
      <footer className="max-w-4xl w-full mx-auto border-t border-white/10 pt-5 space-y-3">
        <p className="text-center font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-500">
          While offline try these mini games
        </p>

        <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-10">
          <button
            type="button"
            onClick={() => setActiveGame('tempo')}
            className="inline-flex items-center gap-2.5 py-1.5 border-b border-transparent hover:border-[#1ed760] text-sm font-bold text-neutral-200 hover:text-white transition cursor-pointer"
          >
            <TempoRunIcon size={22} />
            <span>Tempo Run</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveGame('snake')}
            className="inline-flex items-center gap-2.5 py-1.5 border-b border-transparent hover:border-[#1ed760] text-sm font-bold text-neutral-200 hover:text-white transition cursor-pointer"
          >
            <BeatSnakeIcon size={22} />
            <span>Beat Snake</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveGame('memory')}
            className="inline-flex items-center gap-2.5 py-1.5 border-b border-transparent hover:border-[#1ed760] text-sm font-bold text-neutral-200 hover:text-white transition cursor-pointer"
          >
            <MemoryBeatIcon size={22} />
            <span>Memory Beat</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
