"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Download } from 'lucide-react';
import BrandLogo from '../../components/music/BrandLogo';
import {
  DEFAULT_APK_DOWNLOAD_URL,
  DEFAULT_LATEST_APK_VERSION_NAME,
  normalizeApkDownloadUrl,
  normalizeApkVersionName,
} from '../../lib/auth/authSettings';

export default function AppUpdateSuccessPage() {
  const [apkDownloadUrl, setApkDownloadUrl] = useState(DEFAULT_APK_DOWNLOAD_URL);
  const [latestVersionName, setLatestVersionName] = useState(DEFAULT_LATEST_APK_VERSION_NAME);

  useEffect(() => {
    document.title = 'Update Download Started — GaneshSpace Music';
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
          <div className="inline-flex items-center gap-2.5 text-white">
            <BrandLogo size={28} />
            <span className="text-sm sm:text-base font-bold tracking-tight">
              GaneshSpace <span className="text-[#1ed760]">Music</span>
            </span>
          </div>

          <Link
            href="/app-update"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-neutral-300 hover:text-white transition"
          >
            <ArrowLeft size={14} />
            <span>Back to Update</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 pt-8 pb-12 sm:py-20 flex flex-col justify-start sm:justify-center space-y-8">
        <style>{`
          @keyframes gsUpdateTickPulse {
            0%, 100% { transform: scale(1); opacity: 0.92; }
            50% { transform: scale(1.08); opacity: 1; }
          }
        `}</style>
        <div className="space-y-4">
          <div className="flex justify-center sm:justify-start pb-1 sm:pb-0">
            <CheckCircle2
              className="w-16 h-16 sm:w-14 sm:h-14 text-[#1ed760]"
              style={{ animation: 'gsUpdateTickPulse 2.2s ease-in-out infinite' }}
            />
          </div>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
            Update download started
          </h1>
          <p className="text-sm sm:text-base text-neutral-300 leading-relaxed">
            <strong className="text-white">GS_Music.apk</strong> (v{latestVersionName}) is
            downloading to your device. Once complete, tap the file to update your existing app
            without losing your account or playlists.
          </p>
        </div>

        {/* Manual Fallback Link Button (Flat Rectangular, No Container/Pill) */}
        <div className="space-y-3 pt-4 border-t border-white/10">
          <p className="text-xs sm:text-sm text-neutral-400">
            If the download did not start automatically, click this link instead:
          </p>

          <a
            href={apkDownloadUrl}
            download="GS_Music.apk"
            rel="noopener noreferrer"
            className="w-full sm:w-auto px-6 py-3 rounded bg-[#1ed760] hover:bg-[#1fdf64] text-[#0a0a0a] text-sm font-bold inline-flex items-center justify-center gap-2 transition"
          >
            <Download size={16} />
            <span>Download GS_Music.apk Manually</span>
          </a>
        </div>

        <section className="space-y-2.5 pt-4 border-t border-white/10 text-xs sm:text-sm text-neutral-400">
          <h2 className="text-sm font-bold text-white">How to Finish Updating</h2>
          <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
            <li>
              Tap the completed <span className="text-neutral-200 font-medium">GS_Music.apk</span>{' '}
              notification or open it from your Downloads folder.
            </li>
            <li>
              Tap <span className="text-neutral-200 font-medium">Update</span> (do not uninstall the
              existing app — updating keeps your data).
            </li>
            <li>
              Open <span className="text-[#1ed760] font-semibold">GS Music</span> once finished and
              allow background activity when prompted.
            </li>
          </ol>
        </section>
      </main>
    </div>
  );
}
