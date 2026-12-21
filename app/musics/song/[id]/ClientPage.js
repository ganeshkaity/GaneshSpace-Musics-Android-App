"use client";

import { useDynamicRouteId } from '../../../lib/native/dynamicRouteId';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Home,
  MoreVertical,
  Play,
  Pause,
  Heart,
  PlusCircle,
  ArrowDownCircle,
  Share2,
  Check,
  Globe,
  Disc3,
  ExternalLink,
  Download,
  Youtube,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Music2,
  User,
  ChevronRight,
  X,
  ListStart,
} from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import AuthGuard from '../../../components/auth/AuthGuard';
import { useDominantColor } from '../../../hooks/music/useDominantColor';
import { useStatusBarColor } from '../../../lib/native/statusBarColor';
import { formatDurationCompact } from '../../../lib/music/matchers';
import SongCard from '../../../components/music/cards/SongCard';
import AlbumCard from '../../../components/music/cards/AlbumCard';
import MusicSection from '../../../components/music/sections/MusicSection';
import LyricsPanel from '../../../components/music/player/LyricsPanel';
import YouTubeOfficialEmbed from '../../../components/music/player/YouTubeOfficialEmbed';
import { MusicDetailSkeleton } from '../../../components/music/sections/MusicSkeletons';

function SongDetailsContent() {
  const params = useParams();
  const router = useRouter();
  const id = useDynamicRouteId(2, '');
  const {
    currentTrack,
    isPlaying,
    playSong,
    playSongNext,
    togglePlayPause,
    favoriteIds,
    toggleFavorite,
    openPlaylistPicker,
    openShareModal,
    settings,
    ytDlpAvailable,
  } = useMusicPlayer();

  const [song, setSong] = useState(null);
  const [queuedNext, setQueuedNext] = useState(false);
  const [relatedSongs, setRelatedSongs] = useState([]);
  const [relatedPlaylists, setRelatedPlaylists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadingSong, setDownloadingSong] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [artistsModalOpen, setArtistsModalOpen] = useState(false);

  // Optional rights-cleared custom download/audio source modal state
  const [showCustomSourceBox, setShowCustomSourceBox] = useState(false);
  const [customUrl, setCustomUrl] = useState('');
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [extractBusy, setExtractBusy] = useState(false);
  const [extractMsg, setExtractMsg] = useState('');

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError('');
    setArtistsModalOpen(false);
    fetch(`/api/music/song/${encodeURIComponent(id)}?artworkSource=${settings.artworkSource || 'jiosaavn'}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (!d.success || !d.song) {
          setError(d.error || 'Track not found.');
          setSong(null);
        } else {
          setSong(d.song);
          setRelatedSongs(d.relatedSongs || []);
          setRelatedPlaylists(d.relatedPlaylists || []);
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Unable to load song details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, settings.artworkSource]);

  useEffect(() => {
    if (!artistsModalOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setArtistsModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [artistsModalOpen]);

  const artistsList = useMemo(() => {
    if (!song) return [];
    if (Array.isArray(song.artists) && song.artists.length > 0) {
      const seen = new Set();
      return song.artists.filter((a) => {
        const key = String(a?.id || a?.name || '').toLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
    const raw = String(song.primaryArtistsText || song.subtitle || '').trim();
    if (!raw) return [];
    return raw
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean)
      .map((name) => ({
        id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        name,
        image: '',
      }));
  }, [song]);

  const visibleArtists = artistsList.slice(0, 3);
  const hasMoreArtists = artistsList.length > 3;
  const primaryArtistInitial = (artistsList[0]?.name || 'G').charAt(0).toUpperCase();

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    if (song?.title) {
      const artistText = (song.primaryArtistsText || artistsList.map((a) => a.name).filter(Boolean).join(', ')).trim();
      document.title = artistText
        ? `${song.title} - ${artistText} | GaneshSpace Music`
        : `${song.title} | GaneshSpace Music`;
    } else {
      document.title = 'GaneshSpace Music - Music Player';
    }
    return () => {
      document.title = 'GaneshSpace Music - Music Player';
    };
  }, [song, artistsList]);

  const isCurrent = Boolean(song && currentTrack?.id === song.id);
  const isFav = Boolean(song && favoriteIds.has(song.id));
  const palette = useDominantColor(song?.image || '');
  useStatusBarColor(song ? palette.topColor : '#121212', 'page', true);

  const handleShareSong = () => {
    if (!song) return;
    openShareModal({
      kind: 'song',
      id: song.id,
      title: song.title || 'GaneshSpace Music',
      subtitle: song.primaryArtistsText || song.subtitle || '',
      image: song.image || '',
      albumName: song.albumName || '',
      durationSec: song.durationSec || 0,
      language: song.language || '',
    });
  };

  const handleDirectSongDownload = async () => {
    if (!song?.streamUrl || downloadingSong) return;
    setDownloadingSong(true);
    setDownloadStatus('');
    try {
      const res = await fetch('/api/music/song-download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          streamUrl: song.streamUrl,
          title: song.title || 'Song',
          album: song.albumName || '',
          releaseDate: song.releaseDate || song.year || '',
          artists: song.primaryArtistsText || '',
          imageUrl: song.image || '',
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Download failed');
      }
      const blob = await res.blob();
      const disp = res.headers.get('content-disposition') || '';
      const nameMatch = disp.match(/filename="([^"]+)"/i);
      const songPart = (song.title || 'Song').replace(/[\\/:*?"<>|]/g, '').trim().replace(/\s+/g, '_');
      const albumOrDate = (song.albumName || song.releaseDate || song.year || 'Single')
        .toString()
        .replace(/[\\/:*?"<>|]/g, '')
        .trim()
        .replace(/\s+/g, '_');
      const artistPart = (song.primaryArtistsText || 'Artist')
        .replace(/[\\/:*?"<>|]/g, '')
        .trim()
        .replace(/\s+/g, '_');
      const fallbackName = `${songPart}_${albumOrDate}_${artistPart}_GaneshSpace.m4a`;
      const filename = nameMatch ? nameMatch[1] : fallbackName;

      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(dlUrl);
      setDownloadStatus('Track downloaded with metadata.');
    } catch (err) {
      setDownloadStatus(err?.message || 'Unable to download track.');
    } finally {
      setDownloadingSong(false);
    }
  };

  const handleRightsClearedAction = async (actionMode) => {
    setExtractMsg('');
    if (!customUrl.trim() || !rightsConfirmed) {
      setExtractMsg('Provide a valid URL and confirm rights-cleared/user-owned authorization.');
      return;
    }
    setExtractBusy(true);
    try {
      if (actionMode === 'download') {
        const res = await fetch('/api/music/download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: customUrl.trim(),
            action: 'download',
            rightsConfirmed: true,
            title: song?.title || 'audio',
          }),
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || 'Download unauthorized or failed');
        }
        const blob = await res.blob();
        const dlUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = `${(song?.title || 'track').replace(/[^a-z0-9._-\s]/gi, '')}.m4a`;
        a.click();
        URL.revokeObjectURL(dlUrl);
        setExtractMsg('Authorized audio download started.');
      } else {
        const res = await fetch('/api/music/download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: customUrl.trim(),
            action: 'extract',
            rightsConfirmed: true,
          }),
        });
        const d = await res.json();
        if (!res.ok || !d.audioUrl) {
          throw new Error(d.error || 'Extraction failed');
        }
        playSong({ ...song, customMediaUrl: d.audioUrl, isPreviewOnly: false }, [
          { ...song, customMediaUrl: d.audioUrl, isPreviewOnly: false },
          ...relatedSongs,
        ]);
        setShowCustomSourceBox(false);
      }
    } catch (err) {
      setExtractMsg(err?.message || 'Action failed.');
    } finally {
      setExtractBusy(false);
    }
  };

  return (
    <div
      className="min-h-screen text-white pb-36 md:pb-24 overflow-x-hidden transition-colors duration-700 flex flex-col"
      style={{
        background: `linear-gradient(180deg, ${palette.topColor} 0%, ${palette.midColor} 38%, #0c0d10 72%, #0a0b0e 100%)`,
      }}
    >
      {loading ? (
        <MusicDetailSkeleton />
      ) : error || !song ? (
        <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
          <AlertCircle size={40} className="text-rose-400 mx-auto" />
          <h1 className="text-xl font-black">{error || 'Song unavailable'}</h1>
          <Link href="/musics" className="inline-block px-5 py-2.5 rounded-lg bg-[#1ed760] text-black font-bold text-xs">
            Back to Music Home
          </Link>
        </div>
      ) : (
        <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 md:pt-6 flex flex-col gap-8">
          {/* Top Navigation Bar (Back + Home + 3-Dot Options) */}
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/35 hover:bg-black/55 backdrop-blur-md border border-white/10 text-xs font-bold text-white hover:text-[#1ed760] transition cursor-pointer shrink-0"
                title="Go to Home"
                aria-label="Go to Home"
              >
                <Home size={15} />
                <span>Home</span>
              </Link>
            </div>

            <div className="relative z-20">
              <button
                type="button"
                onClick={() => setHeaderMenuOpen((o) => !o)}
                className="w-9 h-9 rounded-lg bg-black/35 hover:bg-black/55 backdrop-blur-md border border-white/10 flex items-center justify-center text-white transition cursor-pointer"
                title="Song Options"
              >
                <MoreVertical size={18} />
              </button>

              {headerMenuOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setHeaderMenuOpen(false)} />
                  <div className="absolute right-0 top-full mt-2 w-56 rounded-xl bg-[#181818] border border-white/15 shadow-2xl p-1.5 z-40 text-xs">
                    {song.streamUrl && (
                      <button
                        type="button"
                        disabled={downloadingSong}
                        onClick={() => {
                          setHeaderMenuOpen(false);
                          handleDirectSongDownload();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-bold text-[#1ed760] text-left cursor-pointer disabled:opacity-50"
                      >
                        <Download size={14} />
                        <span>Download Song</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        playSongNext(song);
                        setQueuedNext(true);
                        setTimeout(() => setQueuedNext(false), 1600);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-bold text-[#1ed760] text-left cursor-pointer"
                    >
                      <ListStart size={14} />
                      <span>Play Next</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        openPlaylistPicker(song);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                    >
                      <PlusCircle size={14} className="text-sky-400" />
                      <span>Add to Playlist</span>
                    </button>
                    {song.albumId && (
                      <Link
                        href={`/musics/album/${encodeURIComponent(song.albumId)}`}
                        onClick={() => setHeaderMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-semibold text-white"
                      >
                        <Disc3 size={14} className="text-neutral-300" />
                        <span>View Album</span>
                      </Link>
                    )}
                    {song.permaUrl && (
                      <a
                        href={song.permaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setHeaderMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-semibold text-gray-300"
                      >
                        <ExternalLink size={14} />
                        <span>Original Source</span>
                      </a>
                    )}
                    {ytDlpAvailable && (
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderMenuOpen(false);
                          setShowCustomSourceBox((s) => !s);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                      >
                        <ShieldCheck size={14} className="text-[#1ed760]" />
                        <span>Custom Source</span>
                      </button>
                    )}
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

          {/* TOP HERO SECTION (Matching Playlist Page Layout: Left Artwork/Info/Icons | Right Lyrics) */}
          <div className="flex flex-col md:grid md:grid-cols-12 md:gap-10 gap-6">
            {/* LEFT COLUMN */}
            <div className="md:col-span-5 flex flex-col justify-start space-y-5 shrink-0">
              <div className="flex justify-center md:justify-start">
                <div className="relative w-56 h-56 sm:w-64 sm:h-64 md:w-full md:max-w-[330px] aspect-square rounded-xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.7)] bg-black/40 border border-white/10">
                  {song.image ? (
                    <img src={song.image} alt={song.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Disc3 size={60} className="text-white/40" />
                    </div>
                  )}
                  {song.isPreviewOnly && (
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-amber-400 text-black text-[10px] font-black uppercase tracking-wider">
                      Preview
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      playSongNext(song);
                      setQueuedNext(true);
                      setTimeout(() => setQueuedNext(false), 1600);
                    }}
                    className={`absolute bottom-2.5 right-2.5 px-2.5 py-1.5 rounded-lg backdrop-blur-md border text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer shadow-lg ${
                      queuedNext
                        ? 'bg-[#1ed760] text-black border-[#1ed760]'
                        : 'bg-black/65 hover:bg-black/85 text-white border-white/20 hover:border-[#1ed760]/60 hover:text-[#1ed760]'
                    }`}
                    title="Play Next in Queue"
                  >
                    {queuedNext ? <Check size={13} /> : <ListStart size={13} />}
                    <span>{queuedNext ? 'Playing Next' : 'Play Next'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight">
                  {song.title}
                </h1>

                {/* Artist Names Button (2-3 names + more.., opens Artists Modal) */}
                {artistsList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setArtistsModalOpen(true)}
                    className="group flex items-center gap-2 text-xs font-extrabold text-white hover:text-[#1ed760] transition text-left cursor-pointer max-w-full"
                    title="View all artists"
                  >
                    <span className="w-5 h-5 rounded-full bg-[#1ed760] text-black font-black text-[10px] flex items-center justify-center shrink-0">
                      {primaryArtistInitial}
                    </span>
                    <span className="truncate group-hover:underline">
                      {visibleArtists.map((a) => a.name).join(', ')}
                      {hasMoreArtists ? ` & ${artistsList.length - 3} more...` : ''}
                    </span>
                  </button>
                )}

                {song.albumName && (
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white/85">
                    <Disc3 size={13} className="text-[#1ed760] shrink-0" />
                    {song.albumId ? (
                      <Link
                        href={`/musics/album/${encodeURIComponent(song.albumId)}`}
                        className="hover:text-[#1ed760] hover:underline truncate transition"
                      >
                        {song.albumName}
                      </Link>
                    ) : (
                      <span className="truncate">{song.albumName}</span>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-white/75 font-medium">
                  <Globe size={13} className="text-white/70 shrink-0" />
                  <span className="capitalize">{song.language || 'Music'}</span>
                  {song.durationSec > 0 && <span>• {formatDurationCompact(song.durationSec)}</span>}
                  {(song.releaseDate || song.year) && <span>• {song.releaseDate || song.year}</span>}
                </div>
              </div>

              {/* Icon-Only Action Row (Matching Playlist Page: Mini-Card + Icons Left | Green Play Circle Right) */}
              <div className="flex items-center justify-between gap-3 py-1">
                <div className="flex items-center gap-4">
                  {song.image && (
                    <div className="w-8 h-10 rounded-md overflow-hidden border border-white/30 shadow bg-black/40 shrink-0">
                      <img src={song.image} alt="" className="w-full h-full object-cover" />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleFavorite(song)}
                    className={`transition cursor-pointer ${
                      isFav ? 'text-[#1ed760]' : 'text-white/80 hover:text-white'
                    }`}
                    title={isFav ? 'Remove from Favorites' : 'Save to Favorites'}
                    aria-label={isFav ? 'Remove from Favorites' : 'Save to Favorites'}
                  >
                    <Heart size={24} fill={isFav ? 'currentColor' : 'none'} strokeWidth={1.9} />
                  </button>

                  <button
                    type="button"
                    onClick={() => openPlaylistPicker(song)}
                    className="text-white/80 hover:text-white transition cursor-pointer"
                    title="Add to Playlist"
                    aria-label="Add to Playlist"
                  >
                    <PlusCircle size={24} strokeWidth={1.9} />
                  </button>

                  {song.streamUrl && (
                    <button
                      type="button"
                      disabled={downloadingSong}
                      onClick={handleDirectSongDownload}
                      className="text-white/80 hover:text-[#1ed760] transition cursor-pointer disabled:opacity-40 flex items-center"
                      title={downloadingSong ? 'Downloading...' : 'Download Song'}
                      aria-label="Download Song"
                    >
                      {downloadingSong ? (
                        <Loader2 size={22} className="animate-spin text-[#1ed760]" />
                      ) : (
                        <ArrowDownCircle size={24} strokeWidth={1.9} />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleShareSong}
                    className="text-white/80 hover:text-white transition cursor-pointer"
                    title="Share Song"
                    aria-label="Share Song"
                  >
                    {copiedShare ? (
                      <Check size={22} className="text-[#1ed760]" />
                    ) : (
                      <Share2 size={22} strokeWidth={1.9} />
                    )}
                  </button>

                  {song.albumId && (
                    <Link
                      href={`/musics/album/${encodeURIComponent(song.albumId)}`}
                      className="text-white/80 hover:text-[#1ed760] transition"
                      title={`Album: ${song.albumName || 'View Album'}`}
                      aria-label="View Album"
                    >
                      <Disc3 size={22} strokeWidth={1.9} />
                    </Link>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => (isCurrent ? togglePlayPause() : playSong(song, [song, ...relatedSongs]))}
                    className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#1ed760] hover:brightness-105 text-black flex items-center justify-center shadow-[0_10px_28px_rgba(30,215,96,0.35)] transition active:scale-95 cursor-pointer p-3.5"
                    title={isCurrent && isPlaying ? 'Pause' : 'Play'}
                  >
                    {isCurrent && isPlaying ? (
                      <Pause size={22} fill="currentColor" />
                    ) : (
                      <Play size={22} fill="currentColor" className="ml-0.5" />
                    )}
                  </button>
                </div>
              </div>

              {downloadStatus && (
                <p className="text-xs font-semibold text-[#1ed760]">{downloadStatus}</p>
              )}

              {/* Isolated Rights-Cleared Media Extraction Box */}
              {showCustomSourceBox && ytDlpAvailable && (
                <div className="p-4 rounded-xl bg-black/35 backdrop-blur-md border border-white/15 text-left space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#1ed760]">
                    <ShieldCheck size={15} />
                    <span>Rights-Cleared / User-Owned Media Utility</span>
                  </div>
                  <p className="text-[11px] text-neutral-400">
                    Only use verified rights-cleared, Creative Commons, or user-owned URLs for local server playback or download.
                  </p>
                  <input
                    type="url"
                    placeholder="https://... (verified rights-cleared audio/video source)"
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#121212] border border-white/15 text-xs text-white focus:outline-none focus:border-[#1ed760]"
                  />
                  <label className="flex items-center gap-2 text-[11px] text-neutral-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rightsConfirmed}
                      onChange={(e) => setRightsConfirmed(e.target.checked)}
                      className="accent-[#1ed760]"
                    />
                    <span>I confirm this source is rights-cleared or owned by me.</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={extractBusy}
                      onClick={() => handleRightsClearedAction('extract')}
                      className="px-3.5 py-2 rounded-lg bg-[#1ed760] hover:brightness-105 text-black font-bold text-xs cursor-pointer disabled:opacity-50"
                    >
                      {extractBusy ? 'Working...' : 'Play in Player'}
                    </button>
                    <button
                      type="button"
                      disabled={extractBusy}
                      onClick={() => handleRightsClearedAction('download')}
                      className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                    >
                      Download Audio
                    </button>
                  </div>
                  {extractMsg && <p className="text-[11px] text-amber-300">{extractMsg}</p>}
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: Synchronized Lyrics */}
            <div className="md:col-span-7">
              <LyricsPanel song={song} />
            </div>
          </div>

          {/* Track Credits & Info + Official YouTube Video */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 rounded-xl bg-black/25 backdrop-blur-md border border-white/10 p-5 space-y-3">
              <h3 className="text-sm font-black text-white flex items-center gap-2">
                <Music2 size={15} className="text-[#1ed760]" />
                Track Credits &amp; Info
              </h3>
              <dl className="divide-y divide-white/[0.06] text-xs">
                <div className="py-2 flex items-center justify-between gap-4">
                  <dt className="text-neutral-400 shrink-0">Title</dt>
                  <dd className="text-white font-semibold truncate text-right">{song.title}</dd>
                </div>

                <div className="py-2 flex items-center justify-between gap-4">
                  <dt className="text-neutral-400 shrink-0">Album</dt>
                  <dd className="text-white font-semibold truncate text-right">{song.albumName || 'Single'}</dd>
                </div>

                <div className="py-2 flex items-center justify-between gap-4">
                  <dt className="text-neutral-400 shrink-0">Language</dt>
                  <dd className="text-white font-semibold capitalize text-right">{song.language || 'Unknown'}</dd>
                </div>

                <div className="py-2 flex items-center justify-between gap-4">
                  <dt className="text-neutral-400 shrink-0">Duration</dt>
                  <dd className="text-white font-semibold text-right">{formatDurationCompact(song.durationSec)}</dd>
                </div>

                {song.releaseDate && (
                  <div className="py-2 flex items-center justify-between gap-4">
                    <dt className="text-neutral-400 shrink-0">Release Date</dt>
                    <dd className="text-white font-semibold text-right">{song.releaseDate}</dd>
                  </div>
                )}

                {song.label && (
                  <div className="py-2 flex items-center justify-between gap-4">
                    <dt className="text-neutral-400 shrink-0">Record Label</dt>
                    <dd className="text-white font-semibold truncate text-right">{song.label}</dd>
                  </div>
                )}

                {song.genre && (
                  <div className="py-2 flex items-center justify-between gap-4">
                    <dt className="text-neutral-400 shrink-0">Genre / Tag</dt>
                    <dd className="text-white font-semibold truncate text-right">{song.genre}</dd>
                  </div>
                )}

                <div className="py-2 flex items-center justify-between gap-4">
                  <dt className="text-neutral-400 shrink-0">Source</dt>
                  <dd className="text-[#1ed760] font-semibold capitalize text-right">{song.provider}</dd>
                </div>
              </dl>
            </div>

            <div className="lg:col-span-6 rounded-xl bg-black/25 backdrop-blur-md border border-white/10 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-neutral-300 flex items-center gap-2">
                  <Youtube size={15} className="text-rose-500" />
                  Music Video (YouTube)
                </h4>
              </div>
              <YouTubeOfficialEmbed
                title={song.title}
                artist={song.primaryArtistsText}
                autoLoad={false}
              />
            </div>
          </div>

          {/* More Like This (More Songs & Playlists) */}
          {(relatedSongs.length > 0 || relatedPlaylists.length > 0) && (
            <section className="space-y-7 pt-4 border-t border-white/10">
              <div>
                <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                  More Like This
                </h2>
                <p className="text-xs text-neutral-400">
                  Similar songs and playlists matched to this track
                </p>
              </div>

              {relatedSongs.length > 0 && (
                <MusicSection
                  title="More Songs"
                  subtitle="Recommended tracks you might enjoy"
                  enableExpandToggle
                >
                  {relatedSongs.map((rel) => (
                    <SongCard key={`rel-${rel.id}`} song={rel} queueContext={[song, ...relatedSongs]} />
                  ))}
                </MusicSection>
              )}

              {relatedPlaylists.length > 0 && (
                <MusicSection
                  title="More Playlists"
                  subtitle="Curated playlists featuring similar vibes"
                  enableExpandToggle
                >
                  {relatedPlaylists.map((pl) => (
                    <AlbumCard key={`rel-pl-${pl.id}`} item={pl} kind="playlist" />
                  ))}
                </MusicSection>
              )}
            </section>
          )}
        </main>
      )}

      {/* All Artists Modal (Portaled to document.body above player dock) */}
      {artistsModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[220] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
            onClick={() => setArtistsModalOpen(false)}
          >
            <div
              className="w-full sm:max-w-md bg-[#181818] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden text-white max-h-[80dvh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-black text-white">Artists</h3>
                  <p className="text-[11px] text-neutral-400 truncate max-w-[260px]">{song?.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setArtistsModalOpen(false)}
                  className="p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                  aria-label="Close Artists Modal"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-3 overflow-y-auto no-scrollbar divide-y divide-white/[0.06]">
                {artistsList.map((artist, idx) => (
                  <Link
                    key={`modal-art-${artist.id || artist.name}-${idx}`}
                    href={`/musics/artist/${encodeURIComponent(artist.id || artist.name)}`}
                    onClick={() => setArtistsModalOpen(false)}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-white/[0.07] transition group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-full overflow-hidden bg-[#242424] border border-white/10 flex items-center justify-center shrink-0">
                        {artist.image ? (
                          <img
                            src={artist.image}
                            alt={artist.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User size={18} className="text-neutral-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white group-hover:text-[#1ed760] transition truncate">
                          {artist.name}
                        </p>
                        <p className="text-[11px] text-neutral-400">View Artist Profile</p>
                      </div>
                    </div>
                    <ChevronRight size={16} className="text-neutral-500 group-hover:text-[#1ed760] shrink-0" />
                  </Link>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

export default function SongDetailsPage() {
  return (
    <AuthGuard requireOnboarding={true}>
      <SongDetailsContent />
    </AuthGuard>
  );
}
