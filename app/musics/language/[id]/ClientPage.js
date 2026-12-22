"use client";

import { useDynamicRouteId } from '../../../lib/native/dynamicRouteId';

import React, { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Flame, Globe, Play, Shuffle } from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import AuthGuard from '../../../components/auth/AuthGuard';
import { SUPPORTED_LANGUAGES } from '../../../types/music';
import { useStatusBarColor } from '../../../lib/native/statusBarColor';
import MusicNavbar from '../../../components/music/MusicNavbar';
import TrackRow from '../../../components/music/cards/TrackRow';
import AlbumCard from '../../../components/music/cards/AlbumCard';
import ArtistCircleCard from '../../../components/music/cards/ArtistCircleCard';
import MusicSection from '../../../components/music/sections/MusicSection';
import { MusicDetailSkeleton } from '../../../components/music/sections/MusicSkeletons';

function LanguageDiscoveryContent() {
  const params = useParams();
  const router = useRouter();
  const langId = useDynamicRouteId(2, 'hindi').toLowerCase();
  const { settings, playAlbumOrPlaylist } = useMusicPlayer();

  const langMeta =
    SUPPORTED_LANGUAGES.find((l) => l.id === langId) || SUPPORTED_LANGUAGES[0];

  const [homeData, setHomeData] = useState(null);
  const [langArtists, setLangArtists] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const artworkSource = settings.artworkSource || 'jiosaavn';

    Promise.all([
      fetch(
        `/api/music/home?language=${encodeURIComponent(langId)}&artworkSource=${encodeURIComponent(
          artworkSource
        )}`
      ).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/music/artists/top?languages=${encodeURIComponent(langId)}&limit=16`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([homeRes, artistsRes]) => {
        if (!active) return;
        if (homeRes?.success) setHomeData(homeRes);
        if (Array.isArray(artistsRes?.artists)) setLangArtists(artistsRes.artists);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [langId, settings.artworkSource]);

  const songs = homeData?.trendingSongs || [];
  const playlists = homeData?.recommendedPlaylists || [];
  const albums = homeData?.newReleases || [];
  const topLangHex = langMeta?.cardBg?.match(/#[0-9a-fA-F]{6}/)?.[0] || '#1e2f4d';
  useStatusBarColor(topLangHex, 'page', true);

  return (
    <div
      className="min-h-screen w-full overflow-x-clip text-white pb-36 md:pb-28"
      style={{
        background: `linear-gradient(180deg, ${topLangHex} 0%, #121212 360px, #121212 100%)`,
      }}
    >
      <MusicNavbar transparent />
      {loading ? (
        <MusicDetailSkeleton />
      ) : (
        <main className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-8">
          {/* Open unboxed language header — no container boxes, no capsule pill buttons */}
          <section className="space-y-4 pb-6 border-b border-white/10">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1ed760]">
              <Globe size={14} />
              <span>Language Discovery</span>
            </div>

            <div className="flex items-baseline gap-3 flex-wrap">
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white">
                {langMeta.label} Music
              </h1>
              <span className="text-lg sm:text-2xl font-bold text-neutral-400">
                {langMeta.nativeLabel}
              </span>
            </div>

            <p className="text-xs sm:text-sm text-neutral-300 max-w-2xl">
              Top trending {langMeta.label} tracks, curated playlists, new releases, and top artists.
            </p>

            {/* Rectangular language switcher buttons */}
            <div className="flex items-center gap-2 pt-1 overflow-x-auto no-scrollbar pb-1 sm:flex-wrap">
              {SUPPORTED_LANGUAGES.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => router.push(`/musics/language/${encodeURIComponent(l.id)}`)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                    langId === l.id
                      ? 'bg-[#1ed760] text-black'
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
                  className="px-5 py-2.5 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer transition"
                >
                  <Play size={16} fill="currentColor" />
                  <span>Play {langMeta.label} Hits</span>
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

          {/* Top Trending Songs in Language */}
          <section className="space-y-2 pb-6 border-b border-white/10">
            <h2 className="text-base sm:text-lg font-black mb-2 flex items-center gap-2">
              <Flame size={17} className="text-[#1ed760]" />
              <span>Trending {langMeta.label} Songs</span>
            </h2>
            {songs.length > 0 ? (
              songs.map((song, idx) => (
                <TrackRow
                  key={`lang-song-${song.id}-${idx}`}
                  song={song}
                  index={idx}
                  queueContext={songs}
                  compactMenu
                  hideIndex
                />
              ))
            ) : (
              <p className="text-xs text-neutral-400 py-4">
                No tracks loaded for {langMeta.label} right now.
              </p>
            )}
          </section>

          {playlists.length > 0 && (
            <MusicSection title={`${langMeta.label} Playlists`}>
              {playlists.map((pl) => (
                <AlbumCard key={`lang-pl-${pl.id}`} item={pl} kind="playlist" />
              ))}
            </MusicSection>
          )}

          {albums.length > 0 && (
            <MusicSection title={`New ${langMeta.label} Releases`}>
              {albums.map((alb) => (
                <AlbumCard key={`lang-alb-${alb.id}`} item={alb} kind="album" />
              ))}
            </MusicSection>
          )}

          {langArtists.length > 0 && (
            <MusicSection title={`Top ${langMeta.label} Artists`}>
              {langArtists.map((artist) => (
                <ArtistCircleCard key={`lang-art-${artist.id}`} artist={artist} />
              ))}
            </MusicSection>
          )}
        </main>
      )}
    </div>
  );
}

export default function LanguageDiscoveryPage() {
  return (
    <AuthGuard requireOnboarding={true}>
      <Suspense fallback={<MusicDetailSkeleton />}>
        <LanguageDiscoveryContent />
      </Suspense>
    </AuthGuard>
  );
}
