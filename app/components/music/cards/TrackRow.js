"use client";

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Play,
  Pause,
  Heart,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Disc3,
  ListStart,
  Check,
  MoreVertical,
  Info,
  Share2,
  X,
} from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import { formatDurationCompact } from '../../../lib/music/matchers';

export default function TrackRow({
  song,
  index,
  queueContext = null,
  useRadioQueue = false,
  showArtwork = true,
  clickToPlay = false,
  compactMenu = false,
  hideIndex = false,
  onRemove = null,
  onMoveUp = null,
  onMoveDown = null,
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
  const [queuedNext, setQueuedNext] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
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

  const handlePlayTrack = (e) => {
    e?.stopPropagation?.();
    if (isCurrent) {
      togglePlayPause();
    } else {
      playSong(song, useRadioQueue ? null : queueContext, { useRadioQueue });
    }
  };

  return (
    <>
      <div
        role={clickToPlay ? 'button' : undefined}
        tabIndex={clickToPlay ? 0 : undefined}
        onClick={clickToPlay ? handlePlayTrack : undefined}
        onKeyDown={
          clickToPlay
            ? (e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handlePlayTrack(e);
                }
              }
            : undefined
        }
        className={`group flex items-center justify-between gap-2 sm:gap-3 px-2 sm:px-3 py-2 sm:py-2.5 rounded-xl transition ${
          clickToPlay ? 'cursor-pointer select-none' : ''
        } ${
          isCurrent
            ? 'bg-sky-500/15 border border-sky-400/30'
            : 'hover:bg-white/[0.05] border border-transparent'
        }`}
      >
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          {!hideIndex ? (
            <button
              type="button"
              onClick={handlePlayTrack}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0 text-[11px] sm:text-xs font-mono text-gray-400 hover:text-black hover:bg-sky-400 transition cursor-pointer"
              title={isCurrent && isPlaying ? 'Pause' : 'Play'}
            >
              {isCurrent && isPlaying ? (
                <Pause size={14} className="text-sky-400 group-hover:text-black" fill="currentColor" />
              ) : (
                <>
                  <span className={isCurrent ? 'text-sky-400 font-bold group-hover:hidden' : 'group-hover:hidden'}>
                    {index + 1}
                  </span>
                  <Play size={14} fill="currentColor" className="hidden group-hover:block ml-0.5" />
                </>
              )}
            </button>
          ) : null}

          {showArtwork &&
            (clickToPlay ? (
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg overflow-hidden bg-[#181818] shrink-0 border border-white/5">
                {song.image ? (
                  <img src={song.image} alt={song.title} loading="lazy" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Disc3 size={18} className="text-sky-400/50" />
                  </div>
                )}
              </div>
            ) : (
              <Link
                href={`/musics/song/${encodeURIComponent(song.id)}`}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg overflow-hidden bg-[#181818] shrink-0 border border-white/5"
              >
                {song.image ? (
                  <img src={song.image} alt={song.title} loading="lazy" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Disc3 size={18} className="text-sky-400/50" />
                  </div>
                )}
              </Link>
            ))}

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              {clickToPlay ? (
                <p
                  className={`text-xs sm:text-sm font-bold truncate transition-colors ${
                    isCurrent ? 'text-sky-400' : 'text-white group-hover:text-sky-300'
                  }`}
                >
                  {song.title}
                </p>
              ) : (
                <Link
                  href={`/musics/song/${encodeURIComponent(song.id)}`}
                  className={`text-xs sm:text-sm font-bold truncate transition-colors ${
                    isCurrent ? 'text-sky-400' : 'text-white hover:text-sky-300'
                  }`}
                >
                  {song.title}
                </Link>
              )}
              {song.isPreviewOnly && (
                <span className="px-1.5 py-0.2 rounded bg-amber-400/90 text-black text-[8px] font-black uppercase shrink-0">
                  Preview
                </span>
              )}
            </div>
            <p className="text-[11px] text-gray-400 truncate">
              {song.primaryArtistsText}
              {song.albumName ? ` • ${song.albumName}` : ''}
            </p>
          </div>
        </div>

        <div
          className="flex items-center gap-0.5 sm:gap-2 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {song.durationSec > 0 && (
            <span className="hidden sm:inline text-xs font-mono text-gray-500 mr-1">
              {formatDurationCompact(song.durationSec)}
            </span>
          )}

          {compactMenu ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(true);
              }}
              className="p-1.5 rounded-lg text-neutral-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
              title="Song options"
              aria-label={`Options for ${song.title}`}
            >
              <MoreVertical size={17} />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  playSongNext(song);
                  setQueuedNext(true);
                  setTimeout(() => setQueuedNext(false), 1400);
                }}
                className={`p-1.5 rounded-full transition cursor-pointer ${
                  queuedNext ? 'text-[#1ed760]' : 'text-gray-400 hover:text-[#1ed760]'
                }`}
                title={queuedNext ? 'Added to Play Next' : 'Play Next'}
                aria-label={`Play ${song.title} next`}
              >
                {queuedNext ? <Check size={15} /> : <ListStart size={15} />}
              </button>
              <button
                type="button"
                onClick={() => toggleFavorite(song)}
                className={`p-1.5 rounded-full transition cursor-pointer ${
                  isFav ? 'text-rose-500' : 'text-gray-400 hover:text-white'
                }`}
                title="Favorite"
              >
                <Heart size={15} fill={isFav ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                onClick={() => openPlaylistPicker(song)}
                className="p-1.5 rounded-full text-gray-400 hover:text-sky-400 transition cursor-pointer"
                title="Add to Playlist"
              >
                <Plus size={16} />
              </button>
              {onMoveUp && (
                <button
                  type="button"
                  onClick={onMoveUp}
                  className="p-1 rounded text-gray-400 hover:text-white cursor-pointer"
                  title="Move Up"
                >
                  <ArrowUp size={14} />
                </button>
              )}
              {onMoveDown && (
                <button
                  type="button"
                  onClick={onMoveDown}
                  className="p-1 rounded text-gray-400 hover:text-white cursor-pointer"
                  title="Move Down"
                >
                  <ArrowDown size={14} />
                </button>
              )}
              {onRemove && (
                <button
                  type="button"
                  onClick={onRemove}
                  className="p-1.5 rounded-full text-gray-500 hover:text-rose-400 cursor-pointer"
                  title="Remove Track"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Compact 3-Dot Track Options Modal */}
      {compactMenu &&
        mounted &&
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
                    handlePlayTrack(e);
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

                {onMoveUp && (
                  <button
                    type="button"
                    onClick={() => {
                      onMoveUp();
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                  >
                    <ArrowUp size={17} className="text-neutral-300" />
                    <span>Move up</span>
                  </button>
                )}

                {onMoveDown && (
                  <button
                    type="button"
                    onClick={() => {
                      onMoveDown();
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                  >
                    <ArrowDown size={17} className="text-neutral-300" />
                    <span>Move down</span>
                  </button>
                )}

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

                {onRemove && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onRemove();
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-rose-500/15 text-rose-400 text-left font-semibold transition cursor-pointer"
                  >
                    <Trash2 size={17} />
                    <span>Remove from playlist</span>
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
