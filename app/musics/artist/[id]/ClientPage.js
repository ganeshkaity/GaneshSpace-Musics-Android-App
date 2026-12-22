"use client";

import { useDynamicRouteId } from '../../../lib/native/dynamicRouteId';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Play, UserCheck, UserPlus, User, AlertCircle, Disc3 } from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import AuthGuard from '../../../components/auth/AuthGuard';
import { useDominantColor } from '../../../hooks/music/useDominantColor';
import { useStatusBarColor } from '../../../lib/native/statusBarColor';
import { normalizeTextForMatch } from '../../../lib/music/matchers';
import MusicNavbar from '../../../components/music/MusicNavbar';
import TrackRow from '../../../components/music/cards/TrackRow';
import AlbumCard from '../../../components/music/cards/AlbumCard';
import ArtistCircleCard from '../../../components/music/cards/ArtistCircleCard';
import MusicSection from '../../../components/music/sections/MusicSection';
import { MusicDetailSkeleton } from '../../../components/music/sections/MusicSkeletons';

function dedupeArtistSongs(incoming = [], existing = []) {
  const seenIds = new Set(existing.map((s) => String(s?.id || '')));
  const seenTitles = new Set(
    existing
      .map((s) => normalizeTextForMatch(s?.title) || String(s?.title || '').trim().toLowerCase())
      .filter(Boolean)
  );
  const out = [...existing];
  for (const s of incoming) {
    if (!s?.id || seenIds.has(String(s.id))) continue;
    const normTitle = normalizeTextForMatch(s.title) || String(s.title || '').trim().toLowerCase();
    if (!normTitle || seenTitles.has(normTitle)) continue;
    seenIds.add(String(s.id));
    seenTitles.add(normTitle);
    out.push(s);
  }
  return out;
}

function ArtistProfileContent() {
  const params = useParams();
  const id = useDynamicRouteId(2, '');
  const {
    settings,
    playAlbumOrPlaylist,
    followedArtistIds,
    toggleFollowArtist,
  } = useMusicPlayer();

  const [profile, setProfile] = useState(null);
  const [songs, setSongs] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [bioExpanded, setBioExpanded] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError('');
    setPage(1);
    setBioExpanded(false);
    fetch(`/api/music/artist/${encodeURIComponent(id)}?page=1&artworkSource=${settings.artworkSource || 'jiosaavn'}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (!d.success || !d.artist) {
          setError(d.error || 'Artist profile not found.');
          setProfile(null);
        } else {
          setProfile(d);
          setSongs(dedupeArtistSongs(d.topSongs || [], []));
          setAlbums(d.topAlbums || []);
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Unable to load artist profile.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, settings.artworkSource]);

  const loadMoreSongs = async () => {
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const res = await fetch(
        `/api/music/artist/${encodeURIComponent(id)}?page=${nextPage}&artworkSource=${
          settings.artworkSource || 'jiosaavn'
        }`
      );
      const d = await res.json();
      if (d?.success) {
        setSongs((prev) => dedupeArtistSongs(d.topSongs || [], prev));
        setAlbums((prev) => {
          const seen = new Set(prev.map((a) => a.id));
          return [...prev, ...(d.topAlbums || []).filter((a) => !seen.has(a.id))];
        });
        setPage(nextPage);
        setProfile((prev) => ({ ...prev, hasMoreSongs: d.hasMoreSongs }));
      }
    } finally {
      setLoadingMore(false);
    }
  };

  const artist = profile?.artist;
  const palette = useDominantColor(artist?.image || '');
  useStatusBarColor(artist ? palette.topColor : '#121212', 'page', true);
  const isFollowed = artist ? followedArtistIds.has(artist.id) : false;

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    document.title = artist?.name
      ? `${artist.name} | GaneshSpace Music`
      : 'GaneshSpace Music - Music Player';
    return () => {
      document.title = 'GaneshSpace Music - Music Player';
    };
  }, [artist?.name]);

  return (
    <div
      className="min-h-screen text-white pb-36 md:pb-24 overflow-x-hidden transition-colors duration-700"
      style={{
        background: `linear-gradient(180deg, ${palette.topColor} 0%, ${palette.midColor} 320px, #121212 580px, #121212 100%)`,
      }}
    >
      <MusicNavbar transparent hideBrand />

      {loading ? (
        <MusicDetailSkeleton />
      ) : error || !artist ? (
        <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
          <AlertCircle size={40} className="text-rose-400 mx-auto" />
          <h1 className="text-xl font-black">{error || 'Artist unavailable'}</h1>
          <Link href="/musics" className="inline-block px-5 py-2.5 rounded-lg bg-[#1ed760] text-black font-bold text-xs">
            Back to Music Home
          </Link>
        </div>
      ) : (
        <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-6 space-y-10">
          {/* Artist Hero (Clean Spotify Editorial Layout, Zero Capsules) */}
          <section className="flex flex-col md:flex-row items-center md:items-end gap-6 sm:gap-8 pb-4 border-b border-white/10">
            <div className="w-40 h-40 sm:w-52 sm:h-52 rounded-full overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.75)] bg-[#1a1a1a] shrink-0 border border-white/15">
              {artist.image ? (
                <img src={artist.image} alt={artist.name} className="w-full h-full object-cover" />
              ) : (
                <User size={64} className="m-auto mt-16 text-neutral-500" />
              )}
            </div>

            <div className="flex-1 min-w-0 text-center md:text-left space-y-3">
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 text-xs font-bold uppercase tracking-wider text-neutral-300">
                <span className="text-[#1ed760]">Verified Artist</span>
                {artist.dominantLanguage && (
                  <>
                    <span>•</span>
                    <span>{artist.dominantLanguage}</span>
                  </>
                )}
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white">
                {artist.name}
              </h1>

              {artist.followerCount > 0 && (
                <p className="text-xs sm:text-sm text-neutral-300 font-semibold">
                  {artist.followerCount.toLocaleString()} listeners
                </p>
              )}

              {artist.bio && (
                <div className="max-w-2xl space-y-1">
                  <p
                    className={`text-xs sm:text-sm text-neutral-300 leading-relaxed whitespace-pre-line ${
                      bioExpanded ? '' : 'line-clamp-3'
                    }`}
                  >
                    {artist.bio}
                  </p>
                  {artist.bio.length > 180 && (
                    <button
                      type="button"
                      onClick={() => setBioExpanded((e) => !e)}
                      className="text-[11px] font-bold text-[#1ed760] hover:underline cursor-pointer"
                    >
                      {bioExpanded ? 'Show Less' : 'Read More'}
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-2">
                {songs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => playAlbumOrPlaylist(songs)}
                    className="px-6 py-2.5 rounded-lg bg-[#1ed760]/25 hover:bg-[#1ed760]/35 backdrop-blur-md border border-[#1ed760]/45 shadow-[0_8px_24px_rgba(30,215,96,0.2),inset_0_1px_0_rgba(255,255,255,0.22)] text-white font-black text-xs sm:text-sm flex items-center gap-2 transition active:scale-95 cursor-pointer"
                  >
                    <Play size={16} fill="currentColor" className="text-[#1ed760]" />
                    <span>Play Popular</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => toggleFollowArtist(artist)}
                  className={`px-5 py-2.5 rounded-lg backdrop-blur-md border font-bold text-xs flex items-center gap-2 transition active:scale-95 cursor-pointer ${
                    isFollowed
                      ? 'bg-[#1ed760]/20 hover:bg-[#1ed760]/30 border-[#1ed760]/50 shadow-[0_8px_24px_rgba(30,215,96,0.16),inset_0_1px_0_rgba(255,255,255,0.18)] text-[#1ed760]'
                      : 'bg-white/[0.08] hover:bg-white/[0.16] border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.16)] text-white'
                  }`}
                >
                  {isFollowed ? <UserCheck size={15} /> : <UserPlus size={15} />}
                  <span>{isFollowed ? 'Following' : 'Follow'}</span>
                </button>
              </div>
            </div>
          </section>

          {/* Popular Songs (Open Layout, No Container) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xl font-black tracking-tight text-white">Popular</h2>
              <span className="text-xs font-medium text-neutral-400">{songs.length} Tracks</span>
            </div>

            {songs.length === 0 ? (
              <p className="text-xs text-neutral-400 px-1 py-4">No popular songs available for this artist.</p>
            ) : (
              <div className="relative">
                <div className="space-y-0.5">
                  {songs.map((song, idx) => (
                    <TrackRow
                      key={`${song.id}-${idx}`}
                      song={song}
                      index={idx}
                      queueContext={songs}
                      clickToPlay
                      compactMenu
                      hideIndex
                    />
                  ))}
                </div>

                {profile?.hasMoreSongs && (
                  <div
                    className="relative -mt-20 pt-24 pb-3 flex items-end justify-center pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(18,18,18,0) 0%, rgba(18,18,18,0.82) 55%, #121212 100%)',
                    }}
                  >
                    <button
                      type="button"
                      disabled={loadingMore}
                      onClick={loadMoreSongs}
                      className="pointer-events-auto text-center text-xs sm:text-sm font-bold tracking-wide text-neutral-200 hover:text-[#1ed760] transition cursor-pointer disabled:opacity-50 px-6 py-2"
                    >
                      {loadingMore ? 'Loading Discography...' : 'Load More Songs'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {albums.length > 0 && (
            <MusicSection title="Albums & Discography" icon={Disc3} enableExpandToggle>
              {albums.map((alb) => (
                <AlbumCard key={`art-alb-${alb.id}`} item={alb} kind="album" />
              ))}
            </MusicSection>
          )}

          {profile?.relatedArtists?.length > 0 && (
            <MusicSection title="Fans Also Like">
              {profile.relatedArtists.map((rel) => (
                <ArtistCircleCard key={`rel-art-${rel.id}`} artist={rel} />
              ))}
            </MusicSection>
          )}
        </main>
      )}
    </div>
  );
}

export default function ArtistProfilePage() {
  return (
    <AuthGuard requireOnboarding={true}>
      <ArtistProfileContent />
    </AuthGuard>
  );
}
