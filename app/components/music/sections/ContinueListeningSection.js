"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  ChevronRight,
  Disc3,
  Heart,
  ListPlus,
  ListStart,
  MoreVertical,
  Pause,
  Play,
  Plus,
  Share2,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import { generateAlgorithmicNextQueue } from '../../../lib/music/musicService';
import HorizontalScrollWrapper from './HorizontalScrollWrapper';

const INITIAL_VISIBLE_COUNT = 12; // 4 columns x 3 rows
const LOAD_STEP_COUNT = 12; // +4 columns per scroll load

export default function ContinueListeningSection({ tracks = [] }) {
  const { userProfile } = useAuth();
  const {
    currentTrack,
    isPlaying,
    playSong,
    playSongNext,
    togglePlayPause,
    addToQueue,
    favoriteIds,
    favorites,
    followedArtists,
    settings,
    toggleFavorite,
    openPlaylistPicker,
    openShareModal,
  } = useMusicPlayer();

  const [menuState, setMenuState] = useState(null); // { song, top, right }
  const [mounted, setMounted] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT);
  const [extraSongs, setExtraSongs] = useState([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMoreRemote, setHasMoreRemote] = useState(true);

  const scrollRef = useRef(null);
  const sentinelRef = useRef(null);
  const loadingRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!menuState) return undefined;
    const handleClose = () => setMenuState(null);
    window.addEventListener('click', handleClose);
    window.addEventListener('scroll', handleClose, true);
    return () => {
      window.removeEventListener('click', handleClose);
      window.removeEventListener('scroll', handleClose, true);
    };
  }, [menuState]);

  const combinedPool = useMemo(() => {
    const base = Array.isArray(tracks) ? tracks : [];
    const seen = new Set();
    const out = [];
    for (const s of [...base, ...extraSongs]) {
      if (!s?.id || seen.has(String(s.id))) continue;
      seen.add(String(s.id));
      out.push(s);
    }
    return out;
  }, [tracks, extraSongs]);

  const items = combinedPool.slice(0, visibleCount);
  const canRevealMore = visibleCount < combinedPool.length || hasMoreRemote;

  const loadMoreColumns = useCallback(async () => {
    if (loadingRef.current) return;
    if (visibleCount < combinedPool.length) {
      setVisibleCount((prev) => prev + LOAD_STEP_COUNT);
      return;
    }
    if (!hasMoreRemote || combinedPool.length === 0) return;

    loadingRef.current = true;
    setLoadingMore(true);
    try {
      const seedTrack = combinedPool[0] || null;
      const more = await generateAlgorithmicNextQueue({
        currentSong: seedTrack,
        language: settings?.preferredLanguage || userProfile?.preferredLanguage || 'hindi',
        preferredLanguages: userProfile?.preferredLanguages || [],
        followedArtists,
        selectedArtists: userProfile?.selectedArtists || [],
        favorites,
        recentlyPlayed: tracks,
        excludeIds: combinedPool.map((s) => String(s.id)),
        limit: LOAD_STEP_COUNT,
        artworkSource: settings?.artworkSource || 'jiosaavn',
      });
      if (Array.isArray(more) && more.length > 0) {
        setExtraSongs((prev) => [...prev, ...more]);
        setVisibleCount((prev) => prev + LOAD_STEP_COUNT);
      } else {
        setHasMoreRemote(false);
      }
    } catch {
      setHasMoreRemote(false);
    } finally {
      loadingRef.current = false;
      setLoadingMore(false);
    }
  }, [
    visibleCount,
    combinedPool,
    hasMoreRemote,
    settings?.preferredLanguage,
    settings?.artworkSource,
    userProfile?.preferredLanguage,
    userProfile?.preferredLanguages,
    userProfile?.selectedArtists,
    followedArtists,
    favorites,
    tracks,
  ]);

  useEffect(() => {
    if (!canRevealMore || items.length === 0) return undefined;
    const container = scrollRef.current;
    const sentinel = sentinelRef.current;
    if (!container || !sentinel) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !loadingRef.current) {
          loadMoreColumns();
        }
      },
      { root: container, rootMargin: '0px 220px 0px 0px', threshold: 0.01 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [canRevealMore, items.length, loadMoreColumns]);

  const handleHorizontalScroll = useCallback(() => {
    if (!canRevealMore || loadingRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 220) {
      loadMoreColumns();
    }
  }, [canRevealMore, loadMoreColumns]);

  if (items.length === 0) return null;

  const rowsClass =
    items.length === 1
      ? 'grid-rows-1'
      : items.length === 2
        ? 'grid-rows-2'
        : 'grid-rows-3';

  const openActions = (e, song) => {
    e.stopPropagation();
    if (menuState?.song?.id === song.id) {
      setMenuState(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuHeight = 165;
    const preferTop =
      rect.bottom + menuHeight > window.innerHeight - 80
        ? Math.max(12, rect.top - menuHeight)
        : rect.bottom + 4;
    const right = Math.max(12, window.innerWidth - rect.right);
    setMenuState({ song, top: preferTop, right });
  };

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs sm:text-sm text-neutral-400">
            Jump back into your recent sessions
          </p>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white mt-0.5">
            Continue Listening
          </h2>
        </div>

        <Link
          href="/musics/library?tab=recent"
          className="inline-flex items-center gap-1 text-xs font-bold text-neutral-400 hover:text-white transition shrink-0"
        >
          <span>See all</span>
          <ChevronRight size={14} />
        </Link>
      </div>

      <HorizontalScrollWrapper
        scrollRef={scrollRef}
        onScroll={handleHorizontalScroll}
        hasMore={canRevealMore}
        className={`grid grid-flow-col ${rowsClass} auto-cols-[84vw] sm:auto-cols-[330px] md:auto-cols-[360px] gap-x-4 sm:gap-x-6 gap-y-2.5 overflow-x-auto no-scrollbar smooth-scroll-gpu pb-1`}
      >
        {items.map((song) => {
          const isCurrent = currentTrack?.id === song.id;

          return (
            <div
              key={`cont-${song.id}`}
              className="group relative flex items-center gap-3.5 py-1 pr-1 rounded-lg hover:bg-white/[0.06] transition min-w-0"
            >
              <button
                type="button"
                onClick={() => {
                  if (isCurrent) {
                    togglePlayPause();
                  } else {
                    const sourceHistory =
                      Array.isArray(tracks) && tracks.length > 0 ? tracks : items;
                    const preQueue = sourceHistory
                      .filter((s) => s?.id && String(s.id) !== String(song.id))
                      .slice(0, 6)
                      .reverse();
                    playSong(song, null, {
                      useRadioQueue: true,
                      preQueue,
                      excludeFromRadio: combinedPool,
                    });
                  }
                }}
                className="flex items-center gap-3.5 flex-1 min-w-0 text-left cursor-pointer"
              >
                <div className="relative w-14 h-14 rounded-md overflow-hidden bg-white/[0.06] shrink-0">
                  {song.image ? (
                    <img
                      src={song.image}
                      alt={song.title}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Disc3 size={22} className="text-neutral-500" />
                    </div>
                  )}

                  <span
                    className={`absolute inset-0 bg-black/55 flex items-center justify-center transition-opacity ${
                      isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    {isCurrent && isPlaying ? (
                      <Pause size={18} className="text-[#1ed760] fill-[#1ed760]" />
                    ) : (
                      <Play size={18} className="text-white fill-white ml-0.5" />
                    )}
                  </span>
                </div>

                <div className="flex-1 min-w-0">
                  <p
                    className={`text-sm sm:text-[15px] font-bold truncate ${
                      isCurrent ? 'text-[#1ed760]' : 'text-white'
                    }`}
                  >
                    {song.title}
                  </p>
                  <p className="text-xs sm:text-[13px] text-neutral-400 truncate mt-0.5">
                    {song.primaryArtistsText || song.subtitle || 'Artist'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={(e) => openActions(e, song)}
                className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
                aria-label={`More actions for ${song.title}`}
              >
                <MoreVertical size={18} />
              </button>
            </div>
          );
        })}

        {loadingMore &&
          Array.from({ length: 3 }).map((_, idx) => (
            <div key={`cont-sk-${idx}`} className="flex items-center gap-3.5 py-1 pr-1 animate-pulse">
              <div className="w-14 h-14 rounded-md bg-white/10 shrink-0" />
              <div className="flex-1 space-y-2 min-w-0">
                <div className="h-3.5 w-3/4 rounded bg-white/10" />
                <div className="h-3 w-1/2 rounded bg-white/[0.06]" />
              </div>
            </div>
          ))}

        {canRevealMore && (
          <div ref={sentinelRef} aria-hidden="true" className="w-3 shrink-0" />
        )}
      </HorizontalScrollWrapper>

      {mounted &&
        menuState &&
        createPortal(
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ top: menuState.top, right: menuState.right }}
            className="fixed w-48 bg-[#222222] border border-white/15 rounded-lg shadow-2xl py-1 z-[220] text-xs font-semibold text-neutral-200"
          >
            <button
              type="button"
              onClick={() => {
                playSongNext(menuState.song);
                setMenuState(null);
              }}
              className="w-full px-3 py-2 text-left hover:bg-white/10 flex items-center gap-2.5 cursor-pointer text-[#1ed760]"
            >
              <ListStart size={14} />
              <span>Play next</span>
            </button>
            <button
              type="button"
              onClick={() => {
                addToQueue(menuState.song);
                setMenuState(null);
              }}
              className="w-full px-3 py-2 text-left hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
            >
              <ListPlus size={14} className="text-neutral-300" />
              <span>Add to queue</span>
            </button>
            <button
              type="button"
              onClick={() => {
                toggleFavorite(menuState.song);
                setMenuState(null);
              }}
              className="w-full px-3 py-2 text-left hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
            >
              <Heart
                size={14}
                className={
                  favoriteIds.has(menuState.song.id)
                    ? 'text-rose-400 fill-rose-400'
                    : 'text-neutral-300'
                }
              />
              <span>
                {favoriteIds.has(menuState.song.id) ? 'Remove favorite' : 'Save to favorites'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                openPlaylistPicker(menuState.song);
                setMenuState(null);
              }}
              className="w-full px-3 py-2 text-left hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
            >
              <Plus size={14} className="text-neutral-300" />
              <span>Add to playlist</span>
            </button>
            <button
              type="button"
              onClick={() => {
                openShareModal({
                  kind: 'song',
                  id: menuState.song.id,
                  title: menuState.song.title,
                  subtitle: menuState.song.primaryArtistsText || menuState.song.subtitle || '',
                  image: menuState.song.image || '',
                  albumName: menuState.song.albumName || '',
                  durationSec: menuState.song.durationSec || 0,
                  language: menuState.song.language || '',
                });
                setMenuState(null);
              }}
              className="w-full px-3 py-2 text-left hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
            >
              <Share2 size={14} className="text-[#1ed760]" />
              <span>Share song</span>
            </button>
            <Link
              href={`/musics/song/${encodeURIComponent(menuState.song.id)}`}
              onClick={() => setMenuState(null)}
              className="w-full px-3 py-2 text-left hover:bg-white/10 flex items-center gap-2.5"
            >
              <Disc3 size={14} className="text-neutral-300" />
              <span>Song details</span>
            </Link>
          </div>,
          document.body
        )}
    </section>
  );
}

