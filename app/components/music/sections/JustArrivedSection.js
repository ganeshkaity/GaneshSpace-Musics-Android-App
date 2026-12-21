"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Check,
  Disc3,
  Globe,
  Heart,
  Info,
  ListPlus,
  ListStart,
  MoreVertical,
  Pause,
  Play,
  Plus,
  Share2,
  Shuffle,
  X,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import { SUPPORTED_LANGUAGES } from '../../../types/music';
import { buildDeepCardGradient, resolveCoverColor } from '../../../hooks/music/useDominantColor';
import HorizontalScrollWrapper from './HorizontalScrollWrapper';

const JUST_ARRIVED_TTL_MS = 12 * 60 * 1000;
const JUST_ARRIVED_MEM_CACHE = new Map();
const FALLBACK_LANG_POOL = [
  'hindi',
  'punjabi',
  'english',
  'bengali',
  'tamil',
  'telugu',
  'marathi',
  'malayalam',
  'kannada',
  'gujarati',
];

function hueDistance(a, b) {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

function readCache(sig) {
  const mem = JUST_ARRIVED_MEM_CACHE.get(sig);
  if (mem && Date.now() - mem.cachedAt < JUST_ARRIVED_TTL_MS && Array.isArray(mem.cards)) {
    return mem.cards;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(`gs_just_arrived_v1_${sig}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Date.now() - parsed.cachedAt < JUST_ARRIVED_TTL_MS && Array.isArray(parsed.cards)) {
      JUST_ARRIVED_MEM_CACHE.set(sig, parsed);
      return parsed.cards;
    }
  } catch {}
  return null;
}

function writeCache(sig, cards) {
  const entry = { cards, cachedAt: Date.now() };
  JUST_ARRIVED_MEM_CACHE.set(sig, entry);
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(`gs_just_arrived_v1_${sig}`, JSON.stringify(entry));
    } catch {}
  }
}

function JustArrivedSkeletonCard() {
  return (
    <div className="w-[84vw] sm:w-[345px] md:w-[365px] shrink-0 rounded-lg bg-[#181818] p-4 sm:p-5 flex flex-col justify-between gap-4">
      <div className="flex items-center justify-between">
        <div className="h-6 w-24 rounded bg-white/15 animate-pulse" />
        <div className="h-7 w-16 rounded-full bg-white/10 animate-pulse" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={`ja-sk-row-${i}`} className="flex items-center gap-3">
            <div className="w-11 h-11 rounded bg-white/10 animate-pulse shrink-0" />
            <div className="flex-1 space-y-1.5 min-w-0">
              <div className="h-3.5 w-4/5 rounded bg-white/15 animate-pulse" />
              <div className="h-2.5 w-3/5 rounded bg-white/[0.06] animate-pulse" />
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-full bg-white/10 animate-pulse" />
          <div className="w-10 h-10 rounded-full bg-white/10 animate-pulse" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-full bg-white/10 animate-pulse" />
          <div className="w-11 h-11 rounded-full bg-[#1ed760]/30 animate-pulse" />
        </div>
      </div>
    </div>
  );
}

export default function JustArrivedSection() {
  const router = useRouter();
  const { userProfile } = useAuth();
  const {
    currentTrack,
    isPlaying,
    playSong,
    playSongNext,
    togglePlayPause,
    playAlbumOrPlaylist,
    addToQueue,
    favoriteIds,
    toggleFavorite,
    openPlaylistPicker,
    openShareModal,
    settings,
  } = useMusicPlayer();

  const artworkSource = settings?.artworkSource || 'jiosaavn';

  // Always order 5 distinct languages with user's selected primary language FIRST
  const targetLanguages = useMemo(() => {
    const validIds = new Set(SUPPORTED_LANGUAGES.map((l) => l.id));
    const ordered = [];
    const pushLang = (val) => {
      const clean = String(val || '').trim().toLowerCase();
      if (clean && validIds.has(clean) && !ordered.includes(clean)) {
        ordered.push(clean);
      }
    };

    pushLang(userProfile?.preferredLanguage || settings?.preferredLanguage || 'hindi');
    if (Array.isArray(userProfile?.preferredLanguages)) {
      userProfile.preferredLanguages.forEach(pushLang);
    }
    FALLBACK_LANG_POOL.forEach(pushLang);
    SUPPORTED_LANGUAGES.forEach((l) => pushLang(l.id));

    return ordered.slice(0, 5);
  }, [userProfile?.preferredLanguage, userProfile?.preferredLanguages, settings?.preferredLanguage]);

  const cacheSig = useMemo(
    () => `${targetLanguages.join(',')}::${artworkSource}`,
    [targetLanguages, artworkSource]
  );

  const [cards, setCards] = useState(() => readCache(cacheSig) || []);
  const [cardGradients, setCardGradients] = useState({});
  const [loading, setLoading] = useState(() => !readCache(cacheSig));
  const [mounted, setMounted] = useState(false);
  const [songMenu, setSongMenu] = useState(null); // { song, list }
  const [cardMenu, setCardMenu] = useState(null); // { card }
  const [queuedNextId, setQueuedNextId] = useState('');
  const scrollRef = useRef(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!songMenu && !cardMenu) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSongMenu(null);
        setCardMenu(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [songMenu, cardMenu]);

  useLayoutEffect(() => {
    const cached = readCache(cacheSig);
    if (cached && cached.length > 0) {
      setCards(cached);
      setLoading(false);
      return undefined;
    }

    let active = true;
    setLoading(true);
    fetch(
      `/api/music/just-arrived?languages=${encodeURIComponent(
        targetLanguages.join(',')
      )}&artworkSource=${encodeURIComponent(artworkSource)}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.success && Array.isArray(data.cards)) {
          writeCache(cacheSig, data.cards);
          setCards(data.cards);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cacheSig, targetLanguages, artworkSource]);

  // Dynamically extract dominant cover art colors per card & enforce unique non-repeating hues/gradients
  useEffect(() => {
    if (!Array.isArray(cards) || cards.length === 0) {
      setCardGradients({});
      return undefined;
    }

    let active = true;
    Promise.all(
      cards.map(async (card) => {
        const imgs = Array.from(
          new Set((card.songs || []).slice(0, 4).map((s) => s?.image).filter(Boolean))
        );
        const palettes = (await Promise.all(imgs.map((url) => resolveCoverColor(url)))).filter(
          (p) => p && typeof p.hue === 'number'
        );
        return { language: card.language, palettes };
      })
    ).then((perCardResults) => {
      if (!active) return;

      const assignedGradients = {};
      const usedHues = [];
      const usedGradients = new Set();

      perCardResults.forEach(({ language, palettes }, cardIdx) => {
        let picked = palettes[0] || { hue: (cardIdx * 72 + 140) % 360, sat: 46 };

        if (palettes.length > 0) {
          // Prefer a song cover color whose hue is separated from previously assigned cards
          const distinct = palettes.find((p) =>
            usedHues.every((uh) => hueDistance(p.hue, uh) >= 34)
          );
          if (distinct) {
            picked = distinct;
          } else {
            // Maximize minimum distance across candidate covers, then shift if still too close
            let bestCand = palettes[0];
            let bestMinDist = -1;
            for (const p of palettes) {
              const minDist =
                usedHues.length === 0
                  ? 180
                  : Math.min(...usedHues.map((uh) => hueDistance(p.hue, uh)));
              if (minDist > bestMinDist) {
                bestMinDist = minDist;
                bestCand = p;
              }
            }
            let adjustedHue = bestCand.hue;
            if (usedHues.length > 0 && bestMinDist < 34) {
              for (let step = 1; step <= 8; step += 1) {
                const candidateHue = (bestCand.hue + step * 44) % 360;
                if (usedHues.every((uh) => hueDistance(candidateHue, uh) >= 38)) {
                  adjustedHue = candidateHue;
                  break;
                }
              }
            }
            picked = { ...bestCand, hue: adjustedHue };
          }
        } else {
          let fallbackHue = (cardIdx * 72 + 140) % 360;
          while (usedHues.some((uh) => hueDistance(fallbackHue, uh) < 38)) {
            fallbackHue = (fallbackHue + 47) % 360;
          }
          picked = { hue: fallbackHue, sat: 46 };
        }

        let gradient = buildDeepCardGradient(picked);
        let adjustSat = picked.sat || 48;
        while (usedGradients.has(gradient)) {
          picked = { ...picked, hue: (picked.hue + 43) % 360, sat: Math.min(70, adjustSat + 6) };
          adjustSat = picked.sat;
          gradient = buildDeepCardGradient(picked);
        }

        usedHues.push(picked.hue);
        usedGradients.add(gradient);
        assignedGradients[language] = gradient;
      });

      setCardGradients(assignedGradients);
    });

    return () => {
      active = false;
    };
  }, [cards]);

  const handleToggleCardLeadFavorite = (card) => {
    const lead = card?.songs?.[0];
    if (lead) {
      toggleFavorite(lead);
    }
  };

  if (!loading && cards.length === 0) {
    return null;
  }

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
          Just Arrived
        </h2>
      </div>

      <HorizontalScrollWrapper
        scrollRef={scrollRef}
        className="flex gap-2.5 overflow-x-auto no-scrollbar smooth-scroll-gpu -mx-1 px-1"
      >
        {loading
          ? Array.from({ length: 5 }).map((_, idx) => (
              <JustArrivedSkeletonCard key={`ja-init-sk-${idx}`} />
            ))
          : cards.map((card) => {
              const visibleSongs = (card.songs || []).slice(0, 4);
              const isCardPlaying = Boolean(
                currentTrack?.id && (card.songs || []).some((s) => s.id === currentTrack.id)
              );
              const leadSong = card.songs?.[0];
              const isLeadFav = Boolean(leadSong?.id && favoriteIds.has(leadSong.id));
              const cardBg =
                cardGradients[card.language] || 'linear-gradient(180deg, #1b1b1b 0%, #141414 100%)';

              return (
                <div
                  key={`just-arrived-${card.language}`}
                  style={{ background: cardBg }}
                  className="w-[84vw] sm:w-[345px] md:w-[365px] shrink-0 rounded-lg p-4 sm:p-5 flex flex-col justify-between transition-[background] duration-500"
                >
                  {/* Card Header: Language Name + View All */}
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <Link
                      href={`/musics/language/${encodeURIComponent(card.language)}`}
                      className="text-lg sm:text-xl font-black text-white hover:text-[#1ed760] tracking-tight truncate transition-colors"
                    >
                      {card.label}
                    </Link>

                    <Link
                      href={`/musics/language/${encodeURIComponent(card.language)}`}
                      className="px-3.5 py-1 rounded-full bg-white/[0.1] hover:bg-white/[0.18] text-xs font-bold text-white transition shrink-0"
                    >
                      View All
                    </Link>
                  </div>

                  {/* 4 Latest Release Songs */}
                  <div className="space-y-3 flex-1">
                    {visibleSongs.map((song, sIdx) => {
                      const isCurrent = currentTrack?.id === song.id;
                      return (
                        <div
                          key={`ja-${card.language}-${song.id}-${sIdx}`}
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            isCurrent ? togglePlayPause() : playSong(song, card.songs)
                          }
                          onKeyDown={(e) => {
                            if (e.target !== e.currentTarget) return;
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              isCurrent ? togglePlayPause() : playSong(song, card.songs);
                            }
                          }}
                          className="group flex items-center gap-3 cursor-pointer select-none rounded-lg hover:bg-white/[0.05] -mx-1.5 px-1.5 py-1 transition"
                        >
                          <div className="w-11 h-11 rounded overflow-hidden bg-[#181818] shrink-0">
                            {song.image ? (
                              <img
                                src={song.image}
                                alt={song.title}
                                loading="lazy"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-[#1c1c1c]">
                                <Disc3 size={18} className="text-neutral-500" />
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-sm font-bold truncate leading-snug transition-colors ${
                                isCurrent ? 'text-[#1ed760]' : 'text-white group-hover:text-[#1ed760]'
                              }`}
                              title={song.title}
                            >
                              {song.title}
                            </p>
                            <p
                              className="text-xs text-neutral-400 truncate mt-0.5 leading-snug"
                              title={song.primaryArtistsText}
                            >
                              {song.primaryArtistsText || song.subtitle || 'Unknown Artist'}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSongMenu({ song, list: card.songs });
                            }}
                            className="p-1.5 -mr-1 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
                            title="Song options"
                            aria-label={`Options for ${song.title}`}
                          >
                            <MoreVertical size={16} />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Bottom Circular Action Bar */}
                  <div className="flex items-center justify-between pt-5">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleToggleCardLeadFavorite(card)}
                        className={`w-10 h-10 rounded-full bg-white/[0.09] hover:bg-white/[0.18] flex items-center justify-center transition cursor-pointer ${
                          isLeadFav ? 'text-[#1ed760]' : 'text-white'
                        }`}
                        title={isLeadFav ? 'Remove from Favorites' : 'Favorite top track'}
                        aria-label={`Favorite ${card.label} latest release`}
                      >
                        <Heart size={17} fill={isLeadFav ? 'currentColor' : 'none'} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setCardMenu(card)}
                        className="w-10 h-10 rounded-full bg-white/[0.09] hover:bg-white/[0.18] text-white flex items-center justify-center transition cursor-pointer"
                        title={`${card.label} options`}
                        aria-label={`More options for ${card.label}`}
                      >
                        <MoreVertical size={17} />
                      </button>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => playAlbumOrPlaylist(card.songs, { shuffleStart: true })}
                        className="w-10 h-10 rounded-full bg-white/[0.09] hover:bg-white/[0.18] text-white hover:text-[#1ed760] flex items-center justify-center transition cursor-pointer"
                        title={`Shuffle ${card.label} releases`}
                        aria-label={`Shuffle ${card.label} latest releases`}
                      >
                        <Shuffle size={17} />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (isCardPlaying) {
                            togglePlayPause();
                          } else {
                            playAlbumOrPlaylist(card.songs);
                          }
                        }}
                        className="w-11 h-11 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black flex items-center justify-center shadow-[0_4px_12px_rgba(30,215,96,0.28)] transition active:scale-95 cursor-pointer"
                        title={isCardPlaying && isPlaying ? 'Pause' : `Play ${card.label} releases`}
                        aria-label={isCardPlaying && isPlaying ? 'Pause' : `Play ${card.label} latest releases`}
                      >
                        {isCardPlaying && isPlaying ? (
                          <Pause size={18} fill="currentColor" />
                        ) : (
                          <Play size={18} fill="currentColor" className="ml-0.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
      </HorizontalScrollWrapper>

      {/* Song 3-Dot Options Modal */}
      {mounted &&
        songMenu?.song &&
        createPortal(
          <div
            className="fixed inset-0 z-[230] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setSongMenu(null)}
          >
            <div
              className="w-full sm:max-w-sm bg-[#181818] border border-white/15 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 p-4 border-b border-white/10">
                <div className="w-11 h-11 rounded-md overflow-hidden bg-[#111] shrink-0">
                  {songMenu.song.image ? (
                    <img
                      src={songMenu.song.image}
                      alt={songMenu.song.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Disc3 size={20} className="m-auto mt-2.5 text-neutral-500" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white truncate">{songMenu.song.title}</p>
                  <p className="text-xs text-neutral-400 truncate">
                    {songMenu.song.primaryArtistsText || songMenu.song.subtitle || 'Unknown Artist'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSongMenu(null)}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                  aria-label="Close options"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-2 space-y-0.5 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    const isCur = currentTrack?.id === songMenu.song.id;
                    isCur ? togglePlayPause() : playSong(songMenu.song, songMenu.list);
                    setSongMenu(null);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                >
                  {currentTrack?.id === songMenu.song.id && isPlaying ? (
                    <Pause size={17} className="text-[#1ed760]" />
                  ) : (
                    <Play size={17} className="text-[#1ed760]" />
                  )}
                  <span>
                    {currentTrack?.id === songMenu.song.id && isPlaying ? 'Pause' : 'Play now'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playSongNext(songMenu.song);
                    setQueuedNextId(songMenu.song.id);
                    setTimeout(() => setQueuedNextId(''), 1400);
                    setSongMenu(null);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                >
                  {queuedNextId === songMenu.song.id ? (
                    <Check size={17} className="text-[#1ed760]" />
                  ) : (
                    <ListStart size={17} className="text-neutral-300" />
                  )}
                  <span>Play next</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    toggleFavorite(songMenu.song);
                    setSongMenu(null);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                >
                  <Heart
                    size={17}
                    className={
                      favoriteIds.has(songMenu.song.id) ? 'text-[#1ed760]' : 'text-neutral-300'
                    }
                    fill={favoriteIds.has(songMenu.song.id) ? 'currentColor' : 'none'}
                  />
                  <span>
                    {favoriteIds.has(songMenu.song.id)
                      ? 'Remove from Favorites'
                      : 'Add to Favorites'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = songMenu.song;
                    setSongMenu(null);
                    openPlaylistPicker(target);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                >
                  <Plus size={17} className="text-neutral-300" />
                  <span>Add to playlist</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = songMenu.song;
                    setSongMenu(null);
                    openShareModal({
                      kind: 'song',
                      id: target.id,
                      title: target.title,
                      subtitle: target.primaryArtistsText || target.subtitle || '',
                      image: target.image || '',
                      albumName: target.albumName || '',
                      durationSec: target.durationSec || 0,
                      language: target.language || '',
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
                    const targetId = songMenu.song.id;
                    setSongMenu(null);
                    router.push(`/musics/song/${encodeURIComponent(targetId)}`);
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

      {/* Language Card 3-Dot Options Modal */}
      {mounted &&
        cardMenu &&
        createPortal(
          <div
            className="fixed inset-0 z-[230] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setCardMenu(null)}
          >
            <div
              className="w-full sm:max-w-sm bg-[#181818] border border-white/15 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between p-4 border-b border-white/10">
                <div>
                  <p className="text-sm font-black text-white">{cardMenu.label} Just Arrived</p>
                  <p className="text-xs text-neutral-400">
                    {cardMenu.songs?.length || 0} latest releases
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCardMenu(null)}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                  aria-label="Close options"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-2 space-y-0.5 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    playAlbumOrPlaylist(cardMenu.songs);
                    setCardMenu(null);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                >
                  <Play size={17} className="text-[#1ed760]" />
                  <span>Play all</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playAlbumOrPlaylist(cardMenu.songs, { shuffleStart: true });
                    setCardMenu(null);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                >
                  <Shuffle size={17} className="text-neutral-300" />
                  <span>Shuffle all</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    addToQueue(cardMenu.songs);
                    setCardMenu(null);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                >
                  <ListPlus size={17} className="text-neutral-300" />
                  <span>Add all to queue</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const card = cardMenu;
                    setCardMenu(null);
                    openShareModal({
                      kind: 'playlist',
                      id: card.language,
                      title: `${card.label} Just Arrived`,
                      subtitle: `Latest ${card.label} releases`,
                      image: card.songs?.[0]?.image || '',
                      url: `/musics/language/${encodeURIComponent(card.language)}`,
                      tracks: (card.songs || []).slice(0, 4),
                    });
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                >
                  <Share2 size={17} className="text-[#1ed760]" />
                  <span>Share {cardMenu.label} card</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = cardMenu.language;
                    setCardMenu(null);
                    router.push(`/musics/language/${encodeURIComponent(target)}`);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold transition cursor-pointer"
                >
                  <Globe size={17} className="text-[#1ed760]" />
                  <span>Open {cardMenu.label} releases</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
}
