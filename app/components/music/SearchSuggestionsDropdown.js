"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Disc3, History, ListMusic, Music2, Search, User } from 'lucide-react';
import { useMusicPlayer } from '../../context/MusicPlayerContext';

const SUGGEST_CACHE = new Map();

export const getSearchHistoryKey = (uid) => (uid ? `gs_music_search_history_v1_${uid}` : '');

export function loadUserSearchHistory(uid) {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const saved = JSON.parse(window.localStorage.getItem(getSearchHistoryKey(uid)) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export function saveUserSearchHistoryItem(uid, term) {
  const clean = String(term || '').trim();
  if (!clean || !uid || typeof window === 'undefined') return [];
  const current = loadUserSearchHistory(uid);
  const next = [clean, ...current.filter((h) => h.toLowerCase() !== clean.toLowerCase())].slice(0, 10);
  try {
    window.localStorage.setItem(getSearchHistoryKey(uid), JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('gs_music_search_history_updated', { detail: { uid, items: next } }));
  } catch {}
  return next;
}

export function clearUserSearchHistory(uid) {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getSearchHistoryKey(uid));
    window.dispatchEvent(new CustomEvent('gs_music_search_history_updated', { detail: { uid, items: [] } }));
  } catch {}
}

export function useSearchAutocomplete({ uid, query, artworkSource = 'jiosaavn', enabled = true }) {
  const [history, setHistory] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [loadingSuggest, setLoadingSuggest] = useState(false);

  useEffect(() => {
    setHistory(loadUserSearchHistory(uid));
    if (typeof window === 'undefined') return undefined;
    const onUpdated = (e) => {
      if (!e?.detail?.uid || e.detail.uid === uid) {
        setHistory(Array.isArray(e?.detail?.items) ? e.detail.items : loadUserSearchHistory(uid));
      }
    };
    window.addEventListener('gs_music_search_history_updated', onUpdated);
    return () => window.removeEventListener('gs_music_search_history_updated', onUpdated);
  }, [uid]);

  const matchingHistory = useMemo(() => {
    const q = (query || '').trim().toLowerCase();
    if (!q) return history.slice(0, 6);
    return history
      .filter((item) => item.toLowerCase().includes(q))
      .sort((a, b) => {
        const aStarts = a.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.toLowerCase().startsWith(q) ? 0 : 1;
        return aStarts - bStarts;
      })
      .slice(0, 4);
  }, [history, query]);

  useEffect(() => {
    if (!enabled) return undefined;
    const clean = (query || '').trim();
    if (clean.length < 2) {
      setSuggestions([]);
      setLoadingSuggest(false);
      return undefined;
    }

    const cacheKey = `${clean.toLowerCase()}::${artworkSource}`;
    if (SUGGEST_CACHE.has(cacheKey)) {
      setSuggestions(SUGGEST_CACHE.get(cacheKey));
      setLoadingSuggest(false);
      return undefined;
    }

    let active = true;
    setLoadingSuggest(true);
    const timer = setTimeout(() => {
      fetch(
        `/api/music/search?q=${encodeURIComponent(clean)}&type=all&limit=5&artworkSource=${encodeURIComponent(
          artworkSource
        )}`
      )
        .then((r) => r.json())
        .then((d) => {
          if (!active || !d?.success) return;
          const items = [];
          const seen = new Set();
          const pushItem = (kind, raw) => {
            if (!raw?.id) return;
            const k = `${kind}:${raw.id}`;
            if (seen.has(k)) return;
            seen.add(k);
            items.push({
              kind,
              id: raw.id,
              title: raw.title || raw.name || '',
              subtitle:
                kind === 'artist'
                  ? 'Artist'
                  : raw.primaryArtistsText || raw.subtitle || (kind === 'album' ? 'Album' : 'Playlist'),
              image: raw.image || '',
              songData: kind === 'song' ? raw : null,
            });
          };

          (d.bestMatches || []).slice(0, 3).forEach((m) => pushItem(m.kind, m));
          (d.artists || []).slice(0, 2).forEach((a) => pushItem('artist', a));
          (d.songs || []).slice(0, 3).forEach((s) => pushItem('song', s));
          (d.albums || []).slice(0, 2).forEach((alb) => pushItem('album', alb));
          (d.playlists || []).slice(0, 1).forEach((pl) => pushItem('playlist', pl));

          const sliced = items.slice(0, 7);
          SUGGEST_CACHE.set(cacheKey, sliced);
          setSuggestions(sliced);
        })
        .catch(() => {
          if (active) setSuggestions([]);
        })
        .finally(() => {
          if (active) setLoadingSuggest(false);
        });
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, artworkSource, enabled]);

  const recordSearch = useCallback(
    (term) => {
      const next = saveUserSearchHistoryItem(uid, term);
      if (next.length > 0) setHistory(next);
    },
    [uid]
  );

  const clearHistory = useCallback(() => {
    clearUserSearchHistory(uid);
    setHistory([]);
  }, [uid]);

  return {
    matchingHistory,
    suggestions,
    loadingSuggest,
    recordSearch,
    clearHistory,
  };
}

export default function SearchSuggestionsDropdown({
  uid,
  query,
  matchingHistory = [],
  suggestions = [],
  loadingSuggest = false,
  onSelectQuery,
  onClearHistory,
  onClose,
}) {
  const router = useRouter();
  const { playSong } = useMusicPlayer();
  const cleanQuery = (query || '').trim();
  const hasContent =
    matchingHistory.length > 0 || suggestions.length > 0 || (cleanQuery.length >= 2 && loadingSuggest);

  if (!hasContent) return null;

  const getHref = (item) => {
    const enc = encodeURIComponent(item.id);
    if (item.kind === 'artist') return `/musics/artist/${enc}`;
    if (item.kind === 'album') return `/musics/album/${enc}`;
    if (item.kind === 'playlist') return `/musics/playlist/${enc}`;
    return `/musics/song/${enc}`;
  };

  const getIcon = (kind) => {
    if (kind === 'artist') return User;
    if (kind === 'album') return Disc3;
    if (kind === 'playlist') return ListMusic;
    return Music2;
  };

  return (
    <div className="absolute top-full left-0 right-0 mt-2 rounded-2xl bg-[#141816] border border-[#1ed760]/30 shadow-[0_24px_60px_rgba(0,0,0,0.92)] p-2 z-[120] max-h-[70vh] overflow-y-auto no-scrollbar">
      {matchingHistory.length > 0 && (
        <div className="mb-1">
          <div className="flex items-center justify-between px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
            <span>{cleanQuery ? 'Matching Recent Searches' : 'Recent Searches'}</span>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onClearHistory?.();
              }}
              className="text-neutral-500 hover:text-[#1ed760] cursor-pointer"
            >
              Clear
            </button>
          </div>
          {matchingHistory.map((item) => (
            <button
              key={`hist-${item}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelectQuery?.(item);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/[0.07] text-left text-xs font-semibold text-neutral-200 cursor-pointer transition"
            >
              <History size={14} className="text-[#1ed760] shrink-0" />
              <span className="truncate">{item}</span>
            </button>
          ))}
        </div>
      )}

      {cleanQuery.length >= 2 && (
        <div className={matchingHistory.length > 0 ? 'pt-1.5 border-t border-white/10' : ''}>
          <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400 flex items-center justify-between">
            <span>Suggestions</span>
            {loadingSuggest && <span className="text-[#1ed760]">Searching...</span>}
          </div>

          {suggestions.map((item) => {
            const FallbackIcon = getIcon(item.kind);
            const isSong = item.kind === 'song' && Boolean(item.songData);
            if (isSong) {
              return (
                <button
                  key={`sug-${item.kind}-${item.id}`}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    saveUserSearchHistoryItem(uid, item.title);
                    onClose?.();
                    playSong(item.songData, null, { useRadioQueue: true });
                  }}
                  className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-[#1ed760]/10 transition group text-left cursor-pointer"
                >
                  <div className="w-9 h-9 bg-[#1f2421] overflow-hidden shrink-0 flex items-center justify-center border border-white/10 rounded-lg">
                    {item.image ? (
                      <img src={item.image} alt={item.title} className="w-full h-full object-cover" />
                    ) : (
                      <FallbackIcon size={15} className="text-neutral-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white truncate group-hover:text-[#1ed760] transition-colors">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-neutral-400 truncate">{item.subtitle}</p>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/[0.06] text-neutral-300 shrink-0">
                    {item.kind}
                  </span>
                </button>
              );
            }
            return (
              <Link
                key={`sug-${item.kind}-${item.id}`}
                href={getHref(item)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  saveUserSearchHistoryItem(uid, item.title);
                  onClose?.();
                  router.push(getHref(item));
                }}
                className="flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-[#1ed760]/10 transition group"
              >
                <div
                  className={`w-9 h-9 bg-[#1f2421] overflow-hidden shrink-0 flex items-center justify-center border border-white/10 ${
                    item.kind === 'artist' ? 'rounded-full' : 'rounded-lg'
                  }`}
                >
                  {item.image ? (
                    <img src={item.image} alt={item.title} className="w-full h-full object-cover" />
                  ) : (
                    <FallbackIcon size={15} className="text-neutral-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white truncate group-hover:text-[#1ed760] transition-colors">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-neutral-400 truncate">{item.subtitle}</p>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/[0.06] text-neutral-300 shrink-0">
                  {item.kind}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onSelectQuery?.(cleanQuery);
            }}
            className="w-full mt-1 flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#1ed760]/10 hover:bg-[#1ed760]/20 text-left text-xs font-bold text-[#1ed760] cursor-pointer transition"
          >
            <Search size={13} className="shrink-0" />
            <span className="truncate">Search all results for &ldquo;{cleanQuery}&rdquo;</span>
          </button>
        </div>
      )}
    </div>
  );
}
