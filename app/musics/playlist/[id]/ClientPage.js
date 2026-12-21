"use client";

import { useDynamicRouteId } from '../../../lib/native/dynamicRouteId';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Home,
  MoreVertical,
  Play,
  Pause,
  Shuffle,
  PlusCircle,
  ArrowDownCircle,
  Share2,
  Globe,
  ListMusic,
  Heart,
  Download,
  Disc3,
  AlertCircle,
  Check,
  CheckCircle2,
  FileAudio,
  Search,
  X,
  ListStart,
} from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import AuthGuard from '../../../components/auth/AuthGuard';
import { useDominantColor } from '../../../hooks/music/useDominantColor';
import { useStatusBarColor } from '../../../lib/native/statusBarColor';
import { MusicDetailSkeleton } from '../../../components/music/sections/MusicSkeletons';
import BatchDownloadModal from '../../../components/music/playlist/BatchDownloadModal';
import SongCard from '../../../components/music/cards/SongCard';
import AlbumCard from '../../../components/music/cards/AlbumCard';
import MusicSection from '../../../components/music/sections/MusicSection';

function formatPlaylistDuration(tracks = []) {
  const totalSec = tracks.reduce((acc, t) => acc + (Number(t?.durationSec) || 0), 0);
  if (totalSec <= 0) return '';
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}min`;
  return `${Math.max(1, mins)}min`;
}

function ProviderPlaylistContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = useDynamicRouteId(2, '');
  const {
    settings,
    currentTrack,
    isPlaying,
    shuffle,
    toggleShuffle,
    playSong,
    playSongNext,
    togglePlayPause,
    playAlbumOrPlaylist,
    openPlaylistPicker,
    openShareModal,
    playlists: userPlaylists,
    createPlaylist,
    deletePlaylist,
    favoriteIds,
    toggleFavorite,
    recordRecentPlaylist,
    favorites,
    recentlyPlayed,
    followedArtists,
  } = useMusicPlayer();

  const [playlist, setPlaylist] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [activeTrackMenu, setActiveTrackMenu] = useState(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [playlistQuery, setPlaylistQuery] = useState('');
  const [savingCollection, setSavingCollection] = useState(false);

  const savedCollectionMatch = useMemo(() => {
    if (!playlist?.id || !Array.isArray(userPlaylists)) return null;
    const sourceKey = `playlist:${playlist.id}`;
    return (
      userPlaylists.find(
        (p) =>
          p?.sourceId === sourceKey ||
          (p?.name &&
            playlist?.title &&
            p.name.trim().toLowerCase() === playlist.title.trim().toLowerCase() &&
            (p.tracks?.length || 0) === (playlist.tracks?.length || 0))
      ) || null
    );
  }, [userPlaylists, playlist?.id, playlist?.title, playlist?.tracks?.length]);

  const handleToggleSaveCollectionToLibrary = async () => {
    if (!playlist || tracks.length === 0 || savingCollection) return;
    setSavingCollection(true);
    try {
      if (savedCollectionMatch) {
        await deletePlaylist(savedCollectionMatch.id);
      } else {
        await createPlaylist({
          name: playlist.title || 'Saved Playlist',
          description: playlist.subtitle || `Saved playlist from GaneshSpace Music`,
          initialTracks: tracks,
          coverImage: playlist.image || tracks[0]?.image || '',
          sourceId: `playlist:${playlist.id}`,
          collectionType: 'playlist',
        });
      }
    } finally {
      setSavingCollection(false);
    }
  };

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError('');
    const art = settings.artworkSource || 'jiosaavn';

    if (id.startsWith('mix-')) {
      const langParam = (searchParams?.get('lang') || settings.preferredLanguage || 'hindi').toLowerCase();
      const titleParam = searchParams?.get('title') || 'Your Daily Mix';
      let cachedMix = null;
      if (typeof window !== 'undefined') {
        try {
          const raw = window.sessionStorage.getItem(`gs_mix_playlist_${id}`);
          if (raw) cachedMix = JSON.parse(raw);
        } catch {}
      }

      Promise.all([
        fetch(`/api/music/home?language=${encodeURIComponent(langParam)}&artworkSource=${encodeURIComponent(art)}`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        cachedMix?.tracks?.length >= 10
          ? Promise.resolve(null)
          : fetch('/api/music/queue/next', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                currentSong: cachedMix?.tracks?.[0] || recentlyPlayed?.[0] || favorites?.[0] || null,
                language: langParam,
                preferredLanguages: [langParam],
                followedArtists,
                favorites,
                recentlyPlayed,
                excludeIds: (cachedMix?.tracks || []).map((t) => String(t.id)),
                limit: 20,
                artworkSource: art,
              }),
            })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null),
      ])
        .then(([homeRes, queueRes]) => {
          if (!active) return;
          const baseTracks = Array.isArray(cachedMix?.tracks) ? cachedMix.tracks : [];
          const extraTracks = Array.isArray(queueRes?.tracks) ? queueRes.tracks : [];
          const homeTrending = Array.isArray(homeRes?.trendingSongs) ? homeRes.trendingSongs : [];
          const seen = new Set();
          const tracks = [...baseTracks, ...extraTracks, ...(baseTracks.length ? [] : homeTrending)].filter((t) => {
            if (!t?.id || seen.has(String(t.id))) return false;
            seen.add(String(t.id));
            return true;
          }).slice(0, 25);

          setPlaylist({
            id,
            title: cachedMix?.title || titleParam,
            subtitle: cachedMix?.subtitle || `Personalized ${langParam} mix`,
            image: cachedMix?.image || tracks[0]?.image || '',
            language: langParam,
            songCount: tracks.length,
            tracks,
            relatedSongs: (homeRes?.mostPlayedWeekly || []).filter((s) => !seen.has(String(s.id))).slice(0, 12),
            relatedPlaylists: (homeRes?.recommendedPlaylists || []).slice(0, 12),
            provider: 'ganeshspace',
          });
        })
        .catch(() => {
          if (active) setError('Unable to load mix details.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });

      return () => {
        active = false;
      };
    }

    fetch(`/api/music/playlist/${encodeURIComponent(id)}?artworkSource=${art}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (!d.success || !d.playlist) {
          setError(d.error || 'Playlist not found.');
        } else {
          setPlaylist(d.playlist);
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Unable to load playlist.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, settings.artworkSource, settings.preferredLanguage, searchParams]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    document.title = playlist?.title
      ? `${playlist.title} | GaneshSpace Music`
      : 'GaneshSpace Music - Music Player';
    return () => {
      document.title = 'GaneshSpace Music - Music Player';
    };
  }, [playlist?.title]);

  const tracks = playlist?.tracks || [];
  const relatedSongs = playlist?.relatedSongs || [];
  const relatedPlaylists = playlist?.relatedPlaylists || [];
  const filteredTracks = useMemo(() => {
    const q = playlistQuery.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        (t.title || '').toLowerCase().includes(q) ||
        (t.primaryArtistsText || '').toLowerCase().includes(q) ||
        (t.albumName || '').toLowerCase().includes(q)
    );
  }, [tracks, playlistQuery]);
  const palette = useDominantColor(playlist?.image || tracks[0]?.image || '');
  useStatusBarColor(playlist ? palette.topColor : '#121212', 'page', true);
  const totalDurText = useMemo(() => formatPlaylistDuration(tracks), [tracks]);
  const isPlayingThisPlaylist = useMemo(
    () => Boolean(currentTrack && tracks.some((t) => t.id === currentTrack.id)),
    [currentTrack, tracks]
  );

  // Record into Recent Playlists when opened
  useEffect(() => {
    if (playlist?.id) {
      recordRecentPlaylist({
        id: playlist.id,
        title: playlist.title,
        subtitle: playlist.subtitle,
        image: playlist.image || tracks[0]?.image || '',
        songCount: tracks.length || playlist.songCount || 0,
        isUserPlaylist: false,
        provider: playlist.provider || 'jiosaavn',
      });
    }
  }, [playlist?.id]);

  const handleSharePlaylist = () => {
    if (!playlist) return;
    openShareModal({
      kind: 'playlist',
      id: playlist.id,
      title: playlist.title || 'GaneshSpace Playlist',
      subtitle: playlist.subtitle || `${tracks.length} tracks`,
      image: playlist.image || tracks[0]?.image || '',
      tracks: tracks.slice(0, 4),
    });
  };

  const handleDownloadTrack = async (track) => {
    if (!track) return;
    setActiveTrackMenu(null);
    let streamUrl = track.streamUrl || track.itunesPreviewUrl || '';
    if (!streamUrl) {
      const r = await fetch(`/api/music/song/${encodeURIComponent(track.id)}`).then((x) => x.json()).catch(() => null);
      streamUrl = r?.song?.streamUrl || r?.song?.itunesPreviewUrl || '';
    }
    if (!streamUrl) return;
    try {
      const res = await fetch('/api/music/song-download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          streamUrl,
          title: track.title,
          album: track.albumName || playlist?.title || '',
          releaseDate: track.releaseDate || track.year || '',
          artists: track.primaryArtistsText || '',
          imageUrl: track.image || '',
        }),
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const clean = (s) => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim().replace(/\s+/g, '_');
      const fileName = `${clean(track.title)}_${clean(track.albumName || track.releaseDate || 'Single')}_${clean(
        track.primaryArtistsText || 'Artist'
      )}_GaneshSpace.m4a`;
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(dlUrl);
    } catch {}
  };

  const handleExportM3u = () => {
    if (tracks.length === 0) return;
    const lines = ['#EXTM3U'];
    tracks.forEach((t) => {
      lines.push(`#EXTINF:${Math.round(t.durationSec || 0)},${t.primaryArtistsText} - ${t.title}`);
      lines.push(t.streamUrl || t.permaUrl || '');
    });
    const blob = new Blob([lines.join('\n')], { type: 'audio/x-mpegurl' });
    const dlUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = dlUrl;
    const cleanTitle = (playlist?.title || 'Playlist').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '_');
    a.download = `${cleanTitle}_GaneshSpace.m3u`;
    a.click();
    URL.revokeObjectURL(dlUrl);
  };

  const creatorName = playlist?.subtitle || 'GaneshSpace Music';
  const creatorInitial = creatorName.charAt(0).toUpperCase() || 'G';

  return (
    <div
      className="min-h-screen text-white pb-36 md:pb-24 overflow-x-hidden transition-colors duration-700 flex flex-col"
      style={{
        background: `linear-gradient(180deg, ${palette.topColor} 0%, ${palette.midColor} 38%, #0c0d10 72%, #0a0b0e 100%)`,
      }}
    >
      <BatchDownloadModal
        isOpen={batchModalOpen}
        onClose={() => setBatchModalOpen(false)}
        tracks={tracks}
        playlistTitle={playlist?.title || 'Playlist'}
      />

      {loading ? (
        <MusicDetailSkeleton />
      ) : error || !playlist ? (
        <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
          <AlertCircle size={40} className="text-rose-400 mx-auto" />
          <h1 className="text-xl font-black">{error || 'Playlist unavailable'}</h1>
          <Link href="/musics" className="inline-block px-5 py-2.5 rounded-lg bg-[#1ed760] text-black font-bold text-xs">
            Back to Music Home
          </Link>
        </div>
      ) : (
        <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 md:pt-6 flex flex-col gap-8">
          {/* Top Navigation Bar (Back + Home Icon + Search + 3-Dot Options) */}
          <div className="flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => (window.history.length > 1 ? router.back() : router.push('/musics'))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/35 hover:bg-black/55 backdrop-blur-md border border-white/10 text-xs font-bold text-white transition cursor-pointer shrink-0"
                title="Back"
              >
                <ArrowLeft size={15} />
                <span>Back</span>
              </button>

              <Link
                href="/musics"
                className="w-8 h-8 rounded-lg bg-black/35 hover:bg-black/55 backdrop-blur-md border border-white/10 flex items-center justify-center text-white hover:text-[#1ed760] transition cursor-pointer shrink-0"
                title="Home"
                aria-label="Go to Home"
              >
                <Home size={16} />
              </Link>
            </div>

            <div className="flex items-center gap-2 relative z-20">
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((s) => !s);
                  if (searchOpen) setPlaylistQuery('');
                }}
                className={`w-9 h-9 rounded-lg backdrop-blur-md border flex items-center justify-center transition cursor-pointer ${
                  searchOpen
                    ? 'bg-[#1ed760] text-black border-[#1ed760]'
                    : 'bg-black/35 hover:bg-black/55 border-white/10 text-white'
                }`}
                title="Search in playlist"
              >
                {searchOpen ? <X size={17} /> : <Search size={17} />}
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setHeaderMenuOpen((o) => !o)}
                  className="w-9 h-9 rounded-lg bg-black/35 hover:bg-black/55 backdrop-blur-md border border-white/10 flex items-center justify-center text-white transition cursor-pointer"
                  title="Playlist Options"
                >
                  <MoreVertical size={18} />
                </button>

              {headerMenuOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setHeaderMenuOpen(false)} />
                  <div className="absolute right-0 top-full mt-2 w-56 rounded-xl bg-[#181818] border border-white/15 shadow-2xl p-1.5 z-40 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        setBatchModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-bold text-[#1ed760] text-left cursor-pointer"
                    >
                      <Download size={14} />
                      <span>Download Songs</span>
                    </button>
                    <button
                      type="button"
                      disabled={tracks.length === 0 || savingCollection}
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        handleToggleSaveCollectionToLibrary();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-semibold text-white text-left cursor-pointer disabled:opacity-40"
                    >
                      {savedCollectionMatch ? (
                        <CheckCircle2 size={14} className="text-[#1ed760]" />
                      ) : (
                        <PlusCircle size={14} className="text-sky-400" />
                      )}
                      <span>{savedCollectionMatch ? 'Saved in Library' : 'Save Playlist to Library'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        handleExportM3u();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                    >
                      <ArrowDownCircle size={14} className="text-gray-300" />
                      <span>Export Playlist (.m3u)</span>
                    </button>
                    <Link
                      href="/musics"
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-semibold text-gray-300"
                    >
                      <Disc3 size={14} />
                      <span>Music Home</span>
                    </Link>
                  </div>
                </>
              )}
              </div>
            </div>
          </div>

          {searchOpen && (
            <div className="relative shrink-0">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={playlistQuery}
                onChange={(e) => setPlaylistQuery(e.target.value)}
                placeholder="Find in playlist by song or artist..."
                className="w-full pl-10 pr-9 py-2.5 rounded-lg bg-black/45 border border-white/15 text-xs sm:text-sm text-white placeholder-neutral-400 focus:outline-none focus:border-[#1ed760]"
              />
              {playlistQuery && (
                <button
                  type="button"
                  onClick={() => setPlaylistQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-white cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )}

          {/* DESKTOP: Left Column | Right Song List */}
          <div className="flex flex-col md:grid md:grid-cols-12 md:gap-10 gap-6">
            {/* FIXED LEFT COLUMN ON DESKTOP */}
            <div className="md:col-span-5 md:sticky md:top-20 md:self-start flex flex-col justify-start space-y-5 shrink-0">
              <div className="flex justify-center md:justify-start">
                <div className="w-56 h-56 sm:w-64 sm:h-64 md:w-full md:max-w-[330px] aspect-square rounded-xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.7)] bg-black/40 border border-white/10">
                  {playlist.image ? (
                    <img src={playlist.image} alt={playlist.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <ListMusic size={60} className="text-white/40" />
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight">
                  {playlist.title}
                </h1>

                <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                  <span className="w-5 h-5 rounded-full bg-rose-400 text-black font-black text-[10px] flex items-center justify-center shrink-0">
                    {creatorInitial}
                  </span>
                  <span className="truncate">{creatorName}</span>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-white/75 font-medium">
                  <Globe size={13} className="text-white/70 shrink-0" />
                  <span>
                    {tracks.length || playlist.songCount || 0} songs
                    {totalDurText ? ` • ${totalDurText}` : ''}
                  </span>
                </div>
              </div>

              {/* Action Row: Mini-Card + Save + Download Options + Share (Left) | Shuffle + Green Play Circle (Right) */}
              <div className="flex items-center justify-between gap-3 py-1">
                <div className="flex items-center gap-4">
                  {tracks[0]?.image && (
                    <div className="w-8 h-10 rounded-md overflow-hidden border border-white/30 shadow bg-black/40 shrink-0">
                      <img src={tracks[0].image} alt="" className="w-full h-full object-cover" />
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={tracks.length === 0 || savingCollection}
                    onClick={handleToggleSaveCollectionToLibrary}
                    className={`transition cursor-pointer disabled:opacity-40 ${
                      savedCollectionMatch ? 'text-[#1ed760]' : 'text-white/80 hover:text-white'
                    }`}
                    title={savedCollectionMatch ? 'Saved in Library (Click to remove)' : 'Save Playlist to Library'}
                  >
                    {savedCollectionMatch ? (
                      <CheckCircle2 size={24} strokeWidth={2} />
                    ) : (
                      <PlusCircle size={24} strokeWidth={1.9} />
                    )}
                  </button>

                  {/* Download Trigger beside Add-to-Playlist with 2 options (Export Playlist / Download Songs) */}
                  <div className="relative">
                    <button
                      type="button"
                      disabled={tracks.length === 0}
                      onClick={() => setDownloadMenuOpen((o) => !o)}
                      className="text-white/80 hover:text-[#1ed760] transition cursor-pointer disabled:opacity-40 flex items-center"
                      title="Download Options"
                    >
                      <ArrowDownCircle size={24} strokeWidth={1.9} />
                    </button>

                    {downloadMenuOpen && (
                      <>
                        <div className="fixed inset-0 z-30" onClick={() => setDownloadMenuOpen(false)} />
                        <div className="absolute left-0 bottom-full mb-2 w-52 rounded-xl bg-[#181818] border border-white/15 shadow-2xl p-1.5 z-40 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setDownloadMenuOpen(false);
                              handleExportM3u();
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                          >
                            <FileAudio size={14} className="text-sky-400" />
                            <span>Export Playlist (.m3u)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDownloadMenuOpen(false);
                              setBatchModalOpen(true);
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-bold text-[#1ed760] text-left cursor-pointer"
                          >
                            <Download size={14} />
                            <span>Download Songs</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleSharePlaylist}
                    className="relative text-white/80 hover:text-white transition cursor-pointer"
                    title="Share Playlist"
                  >
                    {copiedShare ? <Check size={22} className="text-[#1ed760]" /> : <Share2 size={22} strokeWidth={1.9} />}
                  </button>
                </div>

                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={toggleShuffle}
                    className={`relative p-1.5 transition cursor-pointer ${
                      shuffle ? 'text-[#1ed760]' : 'text-white/75 hover:text-white'
                    }`}
                    title="Toggle Shuffle"
                  >
                    <Shuffle size={22} />
                    {shuffle && (
                      <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#1ed760]" />
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={tracks.length === 0}
                    onClick={() =>
                      isPlayingThisPlaylist
                        ? togglePlayPause()
                        : playAlbumOrPlaylist(tracks, {
                            playlistMeta: {
                              id: playlist.id,
                              title: playlist.title,
                              subtitle: playlist.subtitle,
                              image: playlist.image,
                              songCount: tracks.length,
                            },
                          })
                    }
                    className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#1ed760] hover:brightness-105 text-black flex items-center justify-center shadow-[0_10px_28px_rgba(30,215,96,0.35)] transition active:scale-95 cursor-pointer disabled:opacity-40 p-3.5"
                    title={isPlayingThisPlaylist && isPlaying ? 'Pause' : 'Play Playlist'}
                  >
                    {isPlayingThisPlaylist && isPlaying ? (
                      <Pause size={22} fill="currentColor" />
                    ) : (
                      <Play size={22} fill="currentColor" className="ml-0.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* OPEN RIGHT COLUMN SONG LIST (No container box) */}
            <section className="md:col-span-7 space-y-1 pb-8">
              {filteredTracks.length === 0 ? (
                <p className="text-xs text-gray-400 py-8 text-center">
                  {playlistQuery ? `No songs matching "${playlistQuery}".` : 'No tracks found in this playlist.'}
                </p>
              ) : (
                filteredTracks.map((track, idx) => {
                  const isCurrent = currentTrack?.id === track.id;
                  const isFav = favoriteIds.has(track.id);
                  const menuOpen = activeTrackMenu === `${track.id}-${idx}`;

                  return (
                    <div
                      key={`${track.id}-${idx}`}
                      className="group relative flex items-center justify-between gap-3 py-2 px-2 rounded-lg hover:bg-white/[0.06] transition"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          recordRecentPlaylist({
                            id: playlist.id,
                            title: playlist.title,
                            subtitle: playlist.subtitle,
                            image: playlist.image,
                            songCount: tracks.length,
                          });
                          if (isCurrent) togglePlayPause();
                          else playSong(track, tracks);
                        }}
                        className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="w-12 h-12 rounded-md overflow-hidden bg-black/40 shrink-0">
                          {track.image ? (
                            <img src={track.image} alt={track.title} loading="lazy" className="w-full h-full object-cover" />
                          ) : (
                            <Disc3 size={20} className="m-auto mt-3.5 text-white/40" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-sm sm:text-base font-bold truncate ${
                              isCurrent ? 'text-[#1ed760]' : 'text-white'
                            }`}
                          >
                            {track.title}
                          </p>
                          <p className="text-xs text-white/65 truncate mt-0.5">
                            {track.primaryArtistsText}
                          </p>
                        </div>
                      </button>

                      <div className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveTrackMenu(menuOpen ? null : `${track.id}-${idx}`)}
                          className="p-2 rounded-lg text-white/60 hover:text-white cursor-pointer"
                          title="Track Options"
                        >
                          <MoreVertical size={18} />
                        </button>

                        {menuOpen && (
                          <>
                            <div className="fixed inset-0 z-30" onClick={() => setActiveTrackMenu(null)} />
                            <div className="absolute right-0 top-full mt-1 w-52 rounded-xl bg-[#181818] border border-white/15 shadow-2xl p-1.5 z-40 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  playSongNext(track);
                                  setActiveTrackMenu(null);
                                }}
                                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-semibold text-[#1ed760] text-left cursor-pointer"
                              >
                                <ListStart size={14} />
                                <span>Play Next</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  toggleFavorite(track);
                                  setActiveTrackMenu(null);
                                }}
                                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                              >
                                <Heart size={14} className={isFav ? 'text-rose-500' : 'text-gray-300'} fill={isFav ? 'currentColor' : 'none'} />
                                <span>{isFav ? 'Remove Favorite' : 'Add to Favorites'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  openPlaylistPicker(track);
                                  setActiveTrackMenu(null);
                                }}
                                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                              >
                                <PlusCircle size={14} className="text-[#1ed760]" />
                                <span>Add to Playlist</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadTrack(track)}
                                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-semibold text-[#1ed760] text-left cursor-pointer"
                              >
                                <Download size={14} />
                                <span>Download Song</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  openShareModal({
                                    kind: 'song',
                                    id: track.id,
                                    title: track.title,
                                    subtitle: track.primaryArtistsText || track.subtitle || '',
                                    image: track.image || playlist?.image || '',
                                    albumName: track.albumName || '',
                                    durationSec: track.durationSec || 0,
                                    language: track.language || '',
                                  });
                                  setActiveTrackMenu(null);
                                }}
                                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-semibold text-[#1ed760] text-left cursor-pointer"
                              >
                                <Share2 size={14} />
                                <span>Share Song</span>
                              </button>
                              <Link
                                href={`/musics/song/${encodeURIComponent(track.id)}`}
                                onClick={() => setActiveTrackMenu(null)}
                                className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-semibold text-gray-300"
                              >
                                <Disc3 size={14} />
                                <span>Song Details</span>
                              </Link>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          </div>

          {/* More Like This (More Songs & Playlists) */}
          {(relatedSongs.length > 0 || relatedPlaylists.length > 0) && (
            <section className="space-y-7 pt-4 border-t border-white/10">
              <div>
                <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                  More Like This
                </h2>
                <p className="text-xs text-neutral-400">
                  More songs and playlists matched to {playlist.title}
                </p>
              </div>

              {relatedSongs.length > 0 && (
                <MusicSection
                  title="More Songs"
                  subtitle=""
                  enableExpandToggle
                >
                  {relatedSongs.map((rel) => (
                    <SongCard key={`pl-rel-song-${rel.id}`} song={rel} queueContext={relatedSongs} />
                  ))}
                </MusicSection>
              )}

              {relatedPlaylists.length > 0 && (
                <MusicSection
                  title="More Playlists"
                  subtitle=""
                  enableExpandToggle
                >
                  {relatedPlaylists.map((pl) => (
                    <AlbumCard key={`pl-rel-pl-${pl.id}`} item={pl} kind="playlist" />
                  ))}
                </MusicSection>
              )}
            </section>
          )}
        </main>
      )}
    </div>
  );
}

export default function ProviderPlaylistPage() {
  return (
    <AuthGuard requireOnboarding={true}>
      <Suspense fallback={<MusicDetailSkeleton />}>
        <ProviderPlaylistContent />
      </Suspense>
    </AuthGuard>
  );
}
