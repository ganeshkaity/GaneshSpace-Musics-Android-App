'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Share2,
  Smartphone,
  Star,
  X,
} from 'lucide-react';
import BrandLogo from '../components/music/BrandLogo';
import {
  DEFAULT_APK_DOWNLOAD_URL,
  DEFAULT_LATEST_APK_VERSION_NAME,
  normalizeApkDownloadUrl,
  normalizeApkVersionName,
} from '../lib/auth/authSettings';

const PREVIEW_SCREENSHOTS = [
  {
    src: '/screenshots/mobile-1.png',
    alt: 'GaneshSpace Music mobile home feed and daily mixes',
    kind: 'mobile',
  },
  {
    src: '/screenshots/mobile-2.png',
    alt: 'Mood discovery, playlists, and curated Indian hits',
    kind: 'mobile',
  },
  {
    src: '/screenshots/mobile-3.png',
    alt: 'Full-screen music player and synced lyrics preview',
    kind: 'mobile',
  },
  {
    src: '/screenshots/mobile-5.png',
    alt: 'Full-screen synced lyrics preview',
    kind: 'mobile',
  },
  {
    src: '/screenshots/mobile-6.png',
    alt: 'Offline listening also added',
    kind: 'mobile',
  },
  {
    src: '/screenshots/mobile-7.png',
    alt: 'Keep listening even when you switch apps',
    kind: 'mobile',
  },
  {
    src: '/screenshots/mobile-4.png',
    alt: 'Explore catalog, library playlists, and account settings',
    kind: 'mobile',
  },
  {
    src: '/screenshots/widescreen-1.png',
    alt: 'Desktop streaming workspace on GaneshSpace Music',
    kind: 'wide',
  },
  {
    src: '/screenshots/widescreen-2.png',
    alt: 'Trending charts and personalized recommendation rows',
    kind: 'wide',
  },
  {
    src: '/screenshots/widescreen-3.png',
    alt: 'Playlist tracklist and rich audio details on desktop',
    kind: 'wide',
  },
  {
    src: '/screenshots/widescreen-4.png',
    alt: 'Search catalog and best match overview on desktop',
    kind: 'wide',
  },
];

export default function InstallAppPage() {
  const router = useRouter();
  const galleryRef = useRef(null);
  const [installing, setInstalling] = useState(false);
  const [apkDownloadUrl, setApkDownloadUrl] = useState(DEFAULT_APK_DOWNLOAD_URL);
  const [latestVersionName, setLatestVersionName] = useState(DEFAULT_LATEST_APK_VERSION_NAME);
  const [shareState, setShareState] = useState('idle');
  const [lightboxIndex, setLightboxIndex] = useState(null);

  useEffect(() => {
    document.title = 'Install GaneshSpace Music — Android App';
  }, []);

  useEffect(() => {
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

  const handleInstallClick = () => {
    if (installing) return;
    setInstalling(true);

    try {
      const link = document.createElement('a');
      link.href = normalizeApkDownloadUrl(apkDownloadUrl);
      link.setAttribute('download', 'GS_Music.apk');
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // Fallback handled on /success page
    }

    setTimeout(() => {
      router.push('/success');
    }, 180);
  };

  const handleShare = async () => {
    const shareUrl = typeof window !== 'undefined' ? window.location.href : '/install-app';
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'GaneshSpace Music — Android App',
          text: 'Download GaneshSpace Music for background screen-off playback and synced lyrics.',
          url: shareUrl,
        });
        return;
      }
    } catch {
      // Fall back to clipboard copy
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareState('copied');
      setTimeout(() => setShareState('idle'), 2200);
    } catch {
      setShareState('idle');
    }
  };

  const scrollGallery = (dir) => {
    const el = galleryRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 340, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#121212] text-neutral-100 flex flex-col">
      {/* Lightweight Top Navigation Bar */}
      <header className="border-b border-white/10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <Link
            href="/musics"
            className="inline-flex items-center gap-2.5 text-white hover:opacity-90 transition"
          >
            <BrandLogo size={28} />
            <span className="text-sm sm:text-base font-bold tracking-tight">
              GaneshSpace <span className="text-[#1ed760]">Music</span>
            </span>
          </Link>

          <div className="flex items-center gap-4 sm:gap-5 text-xs sm:text-sm">
            <Link
              href="/musics"
              className="inline-flex items-center gap-1.5 text-neutral-300 hover:text-white transition"
            >
              <ArrowLeft size={14} />
              <span>Web Player</span>
            </Link>
            <Link href="/privacy-policy" className="hidden sm:inline text-neutral-400 hover:text-white transition">
              Privacy
            </Link>
            <Link href="/terms" className="hidden sm:inline text-neutral-400 hover:text-white transition">
              Terms
            </Link>
          </div>
        </div>
      </header>

      {/* Main Play-Store-Style Flat Listing (Zero Containers / Zero Pill Buttons) */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-7 sm:py-12 space-y-9 sm:space-y-11">
        {/* App Title & Developer Header */}
        <section className="space-y-6">
          <div className="flex items-start gap-4 sm:gap-6">
            <img
              src="/icons/musics_logo.png"
              alt="GaneshSpace Music Icon"
              className="w-16 h-16 sm:w-24 sm:h-24 rounded-xl object-cover shrink-0 shadow-lg"
            />
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl sm:text-4xl lg:text-[42px] font-black tracking-tight text-white leading-tight">
                GaneshSpace Music
              </h1>
              <p className="text-sm sm:text-base font-bold text-[#1ed760] mt-1">
                GaneshSpace
              </p>
              <p className="text-xs text-neutral-400 mt-0.5">
                Music &amp; Audio &bull; Ad-free &bull; Screen-off background playback
              </p>
            </div>
          </div>

          {/* Flat Stat Strip with Hairline Dividers (Single Horizontal Scroll Row on Mobile) */}
          <div className="flex flex-nowrap items-center overflow-x-auto no-scrollbar whitespace-nowrap text-xs sm:text-sm">
            <div className="pr-5 sm:pr-7 border-r border-white/15 shrink-0">
              <p className="font-bold text-white inline-flex items-center gap-1">
                <span>4.9</span>
                <Star size={12} className="fill-[#1ed760] text-[#1ed760]" />
              </p>
              <p className="text-[11px] text-neutral-400 mt-0.5">Listeners rating</p>
            </div>

            <div className="px-5 sm:px-7 border-r border-white/15 shrink-0">
              <p className="font-bold text-white">3.1 MB</p>
              <p className="text-[11px] text-neutral-400 mt-0.5">Direct APK</p>
            </div>

            <div className="px-5 sm:px-7 border-r border-white/15 shrink-0">
              <p className="font-bold text-white">v{latestVersionName}</p>
              <p className="text-[11px] text-neutral-400 mt-0.5">Android 7.0+</p>
            </div>

            <div className="pl-5 sm:pl-7 shrink-0">
              <p className="font-bold text-[#1ed760]">TWA App</p>
              <p className="text-[11px] text-neutral-400 mt-0.5">Lock-screen audio</p>
            </div>
          </div>

          {/* Primary Rectangular Install Action + Flat Secondary Links */}
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center gap-3 sm:gap-5">
              <button
                type="button"
                onClick={handleInstallClick}
                disabled={installing}
                className="w-full sm:w-auto sm:min-w-[200px] px-8 py-2.5 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] active:scale-[0.99] text-black font-bold text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-70"
              >
                <Download size={16} />
                <span>{installing ? 'Starting Download...' : 'Install'}</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="px-3 py-2 text-xs sm:text-sm font-semibold text-[#1ed760] hover:text-white inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Share2 size={15} />
                <span>{shareState === 'copied' ? 'Link copied' : 'Share'}</span>
              </button>

              <Link
                href="/musics"
                className="px-3 py-2 text-xs sm:text-sm font-semibold text-neutral-300 hover:text-white inline-flex items-center gap-1.5 transition"
              >
                <ExternalLink size={15} />
                <span>Open Web App</span>
              </Link>
            </div>

            <p className="text-xs text-neutral-400 flex items-center gap-2">
              <Smartphone size={14} className="text-neutral-400 shrink-0" />
              <span>
                Available for Android mobile devices via direct signed release ({' '}
                <code className="text-neutral-300 font-mono">GS_Music.apk</code>).
              </span>
            </p>
          </div>
        </section>

        {/* Horizontal Screenshot Previews */}
        <section className="space-y-3 relative group">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-bold text-white">App preview</h2>
            <div className="hidden sm:flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollGallery(-1)}
                className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                aria-label="Scroll screenshots left"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => scrollGallery(1)}
                className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                aria-label="Scroll screenshots right"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          <div
            ref={galleryRef}
            className="flex items-stretch gap-3 sm:gap-4 overflow-x-auto no-scrollbar scroll-smooth pb-1"
          >
            {PREVIEW_SCREENSHOTS.map((shot, idx) => (
              <button
                key={shot.src}
                type="button"
                onClick={() => setLightboxIndex(idx)}
                className="shrink-0 overflow-hidden rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1ed760] cursor-pointer group/shot"
                title="View screenshot"
              >
                <img
                  src={shot.src}
                  alt={shot.alt}
                  loading={idx < 3 ? 'eager' : 'lazy'}
                  className={`h-[300px] sm:h-[370px] w-auto object-cover rounded-lg transition-transform duration-200 group-hover/shot:scale-[1.015] ${
                    shot.kind === 'wide' ? 'aspect-video' : ''
                  }`}
                />
              </button>
            ))}
          </div>
        </section>

        {/* About This App (Flat Editorial Typography) */}
        <section className="space-y-5 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between gap-3 pt-4">
            <h2 className="text-lg sm:text-xl font-bold text-white inline-flex items-center gap-2">
              <span>About this app</span>
              <ArrowRight size={18} className="text-neutral-400" />
            </h2>
          </div>

          <p className="text-sm sm:text-[15px] text-neutral-300 leading-relaxed max-w-3xl">
            Stream Indian hits, discover mood and language mixes, follow your favorite artists,
            and read synced lyrics in real time. Designed for seamless continuous radio playback
            with lock-screen media controls and background screen-off playback on Android via
            Trusted Web Activity (TWA).
          </p>

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 text-xs sm:text-sm max-w-3xl">
            <div>
              <dt className="text-[11px] uppercase tracking-wider text-neutral-500 font-semibold">
                Updated on
              </dt>
              <dd className="text-white font-semibold mt-0.5">Dec 11, 2026</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wider text-neutral-500 font-semibold">
                Version
              </dt>
              <dd className="text-white font-semibold mt-0.5">{latestVersionName} (APK)</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wider text-neutral-500 font-semibold">
                Package ID
              </dt>
              <dd className="text-white font-mono text-xs mt-1 truncate">
                com.ganeshspace.musics
              </dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wider text-neutral-500 font-semibold">
                Category
              </dt>
              <dd className="text-[#1ed760] font-semibold mt-0.5">Music &amp; Audio</dd>
            </div>
          </dl>

          {/* Plain Rectangular Metadata Links (Zero Pills) */}
          <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-neutral-400">
            <span className="font-medium text-neutral-300">Free Music &amp; Audio</span>
            <span>&bull;</span>
            <Link href="/privacy-policy" className="hover:text-white underline underline-offset-4">
              Privacy Policy
            </Link>
            <span>&bull;</span>
            <Link href="/data-deletion" className="hover:text-white underline underline-offset-4">
              Data Deletion
            </Link>
          </div>
        </section>
      </main>

      {/* Lightweight Screenshot Preview Lightbox */}
      {lightboxIndex !== null && PREVIEW_SCREENSHOTS[lightboxIndex] && (
        <div
          className="fixed inset-0 z-[240] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            className="absolute top-4 right-4 p-2 rounded-lg text-neutral-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
            aria-label="Close preview"
          >
            <X size={22} />
          </button>

          <div
            className="relative max-w-4xl max-h-[86vh] flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={PREVIEW_SCREENSHOTS[lightboxIndex].src}
              alt={PREVIEW_SCREENSHOTS[lightboxIndex].alt}
              className="max-h-[84vh] max-w-full w-auto rounded-lg shadow-2xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
