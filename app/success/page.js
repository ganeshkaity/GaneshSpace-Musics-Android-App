"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Download, Music2 } from 'lucide-react';
import BrandLogo from '../components/music/BrandLogo';
import {
  DEFAULT_APK_DOWNLOAD_URL,
  DEFAULT_LATEST_APK_VERSION_NAME,
  normalizeApkDownloadUrl,
  normalizeApkVersionName,
} from '../lib/auth/authSettings';

export default function DownloadSuccessPage() {
  const [apkDownloadUrl, setApkDownloadUrl] = useState(DEFAULT_APK_DOWNLOAD_URL);
  const [latestVersionName, setLatestVersionName] = useState(DEFAULT_LATEST_APK_VERSION_NAME);

  useEffect(() => {
    document.title = 'Download Started — GaneshSpace Music';
    let active = true;
    fetch('/api/auth/settings', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.settings) return;
        if (data.settings.apkDownloadUrl) {
          setApkDownloadUrl(normalizeApkDownloadUrl(data.settings.apkDownloadUrl));
        }
        if (data.settings.latestApkVersionName) {
          setLatestVersionName(normalizeApkVersionName(data.settings.latestApkVersionName));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#121212] text-neutral-100 flex flex-col">
      <header className="border-b border-white/10">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <Link
            href="/musics"
            className="inline-flex items-center gap-2.5 text-white hover:opacity-90 transition"
          >
            <BrandLogo size={28} />
            <span className="text-sm sm:text-base font-bold tracking-tight">
              GaneshSpace <span className="text-[#1ed760]">Music</span>
            </span>
          </Link>

          <Link
            href="/install-app"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-neutral-300 hover:text-white transition"
          >
            <ArrowLeft size={14} />
            <span>Back to App Page</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 pt-8 pb-12 sm:py-20 flex flex-col justify-start sm:justify-center space-y-8">
        <style>{`
          @keyframes gsTickPulseZoom {
            0%, 100% { transform: scale(1); opacity: 0.92; }
            50% { transform: scale(1.08); opacity: 1; }
          }
        `}</style>
        <div className="space-y-4">
          <div className="flex justify-center sm:justify-start pb-1 sm:pb-0">
            <CheckCircle2
              className="w-16 h-16 sm:w-14 sm:h-14 text-[#1ed760]"
              style={{ animation: 'gsTickPulseZoom 2.2s ease-in-out infinite' }}
            />
          </div>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
            Your download has started
          </h1>
          <p className="text-sm sm:text-base text-neutral-300 leading-relaxed">
            <strong className="text-white">GS_Music.apk</strong> (v{latestVersionName}) is downloading to your
            device. Once finished, open the APK file from your notification shade or Downloads
            folder to install GaneshSpace Music.
          </p>
        </div>

        {/* Manual Fallback Link Button (Flat Rectangular, No Container/Pill) */}
        <div className="space-y-3 pt-2 border-t border-white/10">
          <p className="text-xs sm:text-sm text-neutral-400">
            If the download did not start automatically, click this link instead:
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href={apkDownloadUrl}
              download="GS_Music.apk"
              rel="noopener noreferrer"
              className="w-full sm:w-auto px-6 py-3 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-sm font-bold inline-flex items-center justify-center gap-2 transition"
            >
              <Download size={16} />
              <span>Download GS_Music.apk Manually</span>
            </a>

            <Link
              href="/musics"
              className="w-full sm:w-auto px-5 py-3 rounded-lg bg-white/10 hover:bg-white/15 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition"
            >
              <Music2 size={16} />
              <span>Continue to Web Player</span>
            </Link>
          </div>
        </div>

        <section className="space-y-2.5 pt-2 border-t border-white/10 text-xs sm:text-sm text-neutral-400">
          <h2 className="text-sm font-bold text-white">Quick Android Install Steps</h2>
          <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
            <li>
              Tap the completed <span className="text-neutral-200 font-medium">GS_Music.apk</span>{' '}
              notification in your Android status bar or Chrome Downloads.
            </li>
            <li>
              If Android prompts for permission, enable{' '}
              <span className="text-neutral-200 font-medium">Allow from this source</span> for your
              browser once.
            </li>
            <li>
              Tap <span className="text-neutral-200 font-medium">Install</span> and launch{' '}
              <span className="text-[#1ed760] font-semibold">GS Music</span> for lock-screen and
              screen-off playback.
            </li>
          </ol>
        </section>
      </main>
    </div>
  );
}
