"use client";

import { useDynamicRouteId } from '../../../lib/native/dynamicRouteId';

import React, { Suspense, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { Play, Shuffle, Sparkles } from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import AuthGuard from '../../../components/auth/AuthGuard';
import { MOOD_DISCOVERY_ITEMS, SUPPORTED_LANGUAGES } from '../../../types/music';
import { useStatusBarColor } from '../../../lib/native/statusBarColor';
import MusicNavbar from '../../../components/music/MusicNavbar';
import TrackRow from '../../../components/music/cards/TrackRow';
import AlbumCard from '../../../components/music/cards/AlbumCard';
import MusicSection from '../../../components/music/sections/MusicSection';
import { MusicDetailSkeleton } from '../../../components/music/sections/MusicSkeletons';

function MoodDiscoveryContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const moodId = useDynamicRouteId(2, 'romantic').toLowerCase();
  const { settings, playAlbumOrPlaylist } = useMusicPlayer();

  const [language, setLanguage] = useState(
    searchParams?.get('language') || settings.preferredLanguage || 'hindi'
  );
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const moodMeta = MOOD_DISCOVERY_ITEMS.find((m) => m.id === moodId) || MOOD_DISCOVERY_ITEMS[0];

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(
      `/api/music/mood?mood=${encodeURIComponent(moodId)}&language=${encodeURIComponent(
        language
      )}&artworkSource=${settings.artworkSource || 'jiosaavn'}`
    )
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.success) setData(d);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [moodId, language, settings.artworkSource]);

  const songs = data?.songs || [];
  const playlists = data?.playlists || [];

  const accentHex = moodMeta?.accent || '#1ed760';
  const topTint = (() => {
    const clean = accentHex.replace('#', '');
    if (clean.length !== 6) return 'rgba(30, 215, 96, 0.28)';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, 0.32)`;
  })();
  useStatusBarColor(topTint, 'page', true);

  return (
    <div
      className="min-h-screen w-full overflow-x-clip text-white pb-36 md:pb-28"
      style={{
        background: `linear-gradient(180deg, ${topTint} 0%, #121212 360px, #121212 100%), #121212`,
      }}
    >
      <MusicNavbar transparent />
      {loading ? (
        <MusicDetailSkeleton />
      ) : (
        <main className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-8">
          {/* Open unboxed editorial header — no container card, no capsule pill buttons */}
          <section className="space-y-4 pb-6 border-b border-white/10">
            <div
              className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider"
              style={{ color: accentHex }}
            >
              <Sparkles size={14} />
              <span>Mood &amp; Genre Mix</span>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white">
                {moodMeta.label} Vibes
              </h1>
              <p className="text-xs sm:text-sm text-neutral-300 max-w-2xl">{moodMeta.subtitle}</p>
            </div>

            {/* Rectangular language tabs */}
            <div className="flex items-center gap-2 pt-1 overflow-x-auto no-scrollbar pb-1 sm:flex-wrap">
              {SUPPORTED_LANGUAGES.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setLanguage(l.id)}
                  style={language === l.id ? { backgroundColor: accentHex, color: '#0a0a0a' } : undefined}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                    language === l.id
                      ? ''
                      : 'bg-white/[0.07] hover:bg-white/[0.14] text-neutral-200'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            {songs.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => playAlbumOrPlaylist(songs)}
                  style={{ backgroundColor: accentHex, color: '#0a0a0a' }}
                  className="px-5 py-2.5 rounded-lg hover:opacity-90 font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer transition"
                >
                  <Play size={16} fill="currentColor" />
                  <span>Play {moodMeta.label} Mix</span>
                </button>
                <button
                  type="button"
                  onClick={() => playAlbumOrPlaylist(songs, { shuffleStart: true })}
                  className="px-4 py-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-white font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer transition"
                >
                  <Shuffle size={15} />
                  <span>Shuffle</span>
                </button>
              </div>
            )}
          </section>

          {/* Open flat song list — no container box */}
          <section className="space-y-2 pb-6 border-b border-white/10">
            <h2 className="text-base sm:text-lg font-black mb-2">Curated Songs</h2>
            {songs.length > 0 ? (
              songs.map((song, idx) => (
                <TrackRow
                  key={`${song.id}-${idx}`}
                  song={song}
                  index={idx}
                  queueContext={songs}
                  compactMenu
                  hideIndex
                />
              ))
            ) : (
              <p className="text-xs text-neutral-400 py-4">
                No curated tracks found for this mood in {language}. Try switching language above.
              </p>
            )}
          </section>

          {playlists.length > 0 && (
            <MusicSection title={`${moodMeta.label} Playlists`}>
              {playlists.map((pl) => (
                <AlbumCard key={pl.id} item={pl} kind="playlist" />
              ))}
            </MusicSection>
          )}
        </main>
      )}
    </div>
  );
}

export default function MoodDiscoveryPage() {
  return (
    <AuthGuard requireOnboarding={true}>
      <Suspense fallback={<MusicDetailSkeleton />}>
        <MoodDiscoveryContent />
      </Suspense>
    </AuthGuard>
  );
}
