"use client";

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  Check,
  Disc3,
  Heart,
  Info,
  ListStart,
  MoreVertical,
  Pause,
  Play,
  Plus,
  Share2,
  X,
} from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import { formatCompactCount } from '../../../lib/music/matchers';

export default function SongCard({
  song,
  queueContext = null,
  showPlayCount = false,
  playCountPosition = 'right',
}) {
  const router = useRouter();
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
  } = useMusicPlayer();
  const [menuOpen, setMenuOpen] = useState(false);
  const [queuedNext, setQueuedNext] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  if (!song) return null;

  const isCurrent = currentTrack?.id === song.id;
  const isFav = favoriteIds.has(song.id);

  const handlePlay = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (isCurrent) {
      togglePlayPause();
    } else if (Array.isArray(queueContext) && queueContext.length > 1) {
      playSong(song, queueContext);
    } else {
      playSong(song, null, { useRadioQueue: true });
    }
  };

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={handlePlay}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            handlePlay(e);
          }
        }}
        className="group relative flex flex-col w-[148px] sm:w-[172px] shrink-0 cursor-pointer select-none"
      >
        {/* Clean Square Artwork (Optional Top-Right Play Count on Trending Cards) */}
        <div className="relative aspect-square w-full rounded overflow-hidden bg-[#181818] mb-2">
          {song.image ? (
            <img
              src={song.image}
              alt={song.title}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[#1b1b1b]">
              <Disc3 size={34} className="text-neutral-600" />
            </div>
          )}

          {showPlayCount && Number(song.playCount) > 0 && (
            <span
              className={`absolute top-1.5 ${
                playCountPosition === 'left' ? 'left-1.5' : 'right-1.5'
              } z-10 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/75 backdrop-blur-sm text-[10px] font-bold text-white tracking-tight leading-none pointer-events-none`}
              title={`${Number(song.playCount).toLocaleString()} plays`}
            >
              <Play size={9} fill="currentColor" className="text-[#1ed760] shrink-0" />
              <span>{formatCompactCount(song.playCount)}</span>
            </span>
          )}
        </div>

        {/* Title + Artist + Bottom-Corner 3-Dot Button */}
        <div className="min-w-0">
          <p
            className={`text-xs sm:text-[13px] font-bold truncate leading-snug transition-colors ${
              isCurrent ? 'text-[#1ed760]' : 'text-white'
            }`}
            title={song.title}
          >
            {song.title}
          </p>

          <div className="flex items-center justify-between gap-1 mt-0.5">
            <p
              className="text-[11px] sm:text-xs text-neutral-400 truncate min-w-0 flex-1 leading-snug"
              title={song.primaryArtistsText}
            >
              {song.primaryArtistsText || song.subtitle || 'Unknown Artist'}
            </p>

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setMenuOpen(true);
              }}
              className="p-1 -mr-1 rounded-md text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
              title="Song options"
              aria-label={`Options for ${song.title}`}
            >
              <MoreVertical size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* Song Options Portal Sheet / Popover */}
      {mounted &&
        menuOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[230] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setMenuOpen(false)}
          >
            <div
              className="w-full sm:max-w-sm bg-[#181818] border border-white/15 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 p-4 border-b border-white/10">
                <div className="w-11 h-11 rounded-md overflow-hidden bg-[#111] shrink-0">
                  {song.image ? (
                    <img src={song.image} alt={song.title} className="w-full h-full object-cover" />
                  ) : (
                    <Disc3 size={20} className="m-auto mt-2.5 text-neutral-500" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white truncate">{song.title}</p>
                  <p className="text-xs text-neutral-400 truncate">
                    {song.primaryArtistsText || song.subtitle || 'Unknown Artist'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                  aria-label="Close options"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-2 space-y-0.5 text-sm">
                <button
                  type="button"
                  onClick={(e) => {
                    handlePlay(e);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                >
                  {isCurrent && isPlaying ? (
                    <Pause size={17} className="text-[#1ed760]" />
                  ) : (
                    <Play size={17} className="text-[#1ed760]" />
                  )}
                  <span>{isCurrent && isPlaying ? 'Pause' : 'Play now'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playSongNext(song);
                    setQueuedNext(true);
                    setTimeout(() => setQueuedNext(false), 1400);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                >
                  {queuedNext ? (
                    <Check size={17} className="text-[#1ed760]" />
                  ) : (
                    <ListStart size={17} className="text-neutral-300" />
                  )}
                  <span>{queuedNext ? 'Added to Play Next' : 'Play next'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    toggleFavorite(song);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                >
                  <Heart
                    size={17}
                    className={isFav ? 'text-[#1ed760]' : 'text-neutral-300'}
                    fill={isFav ? 'currentColor' : 'none'}
                  />
                  <span>{isFav ? 'Remove from Favorites' : 'Add to Favorites'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    openPlaylistPicker(song);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                >
                  <Plus size={17} className="text-neutral-300" />
                  <span>Add to playlist</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    openShareModal({
                      kind: 'song',
                      id: song.id,
                      title: song.title,
                      subtitle: song.primaryArtistsText || song.subtitle || '',
                      image: song.image || '',
                      albumName: song.albumName || '',
                      durationSec: song.durationSec || 0,
                      language: song.language || '',
                    });
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                >
                  <Share2 size={17} className="text-[#1ed760]" />
                  <span>Share song</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    router.push(`/musics/song/${encodeURIComponent(song.id)}`);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                >
                  <Info size={17} className="text-neutral-300" />
                  <span>Song details</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
