"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Search,
  Music,
  Disc3,
  Users,
  ListMusic,
  Play,
  Pause,
  Sparkles,
  X,
  Mic,
  ListStart,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMusicPlayer } from '../../context/MusicPlayerContext';
import AuthGuard from '../../components/auth/AuthGuard';
import { MOOD_DISCOVERY_ITEMS, SUPPORTED_LANGUAGES } from '../../types/music';
import { formatCompactCount } from '../../lib/music/matchers';
import MusicNavbar from '../../components/music/MusicNavbar';
import SearchSuggestionsDropdown, { useSearchAutocomplete } from '../../components/music/SearchSuggestionsDropdown';
import VoiceSearchModal from '../../components/music/VoiceSearchModal';
import AnimatedSearchPlaceholder from '../../components/music/AnimatedSearchPlaceholder';
import { useTrendingPlaceholderTitles } from '../../lib/music/useTrendingPlaceholderTitles';
import TrackRow from '../../components/music/cards/TrackRow';
import AlbumCard from '../../components/music/cards/AlbumCard';
import ArtistCircleCard from '../../components/music/cards/ArtistCircleCard';
import { MusicCarouselSkeleton, MusicDetailSkeleton } from '../../components/music/sections/MusicSkeletons';

const SEARCH_TABS = [
  { id: 'all', label: 'All', icon: Search },
  { id: 'songs', label: 'Songs', icon: Music },
  { id: 'artists', label: 'Artists', icon: Users },
  { id: 'albums', label: 'Albums', icon: Disc3 },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
];

const SEARCH_RESULTS_CACHE = new Map();

function getBestMatchHref(item) {
  const enc = encodeURIComponent(item.id);
  if (item.kind === 'artist') return `/musics/artist/${enc}`;
  if (item.kind === 'album') return `/musics/album/${enc}`;
  if (item.kind === 'playlist') return `/musics/playlist/${enc}`;
  return `/musics/song/${enc}`;
}

function getBestMatchMetric(item) {
  if (item.kind === 'song' && item.playCount) {
    return `${formatCompactCount(item.playCount)} plays`;
  }
  if (item.kind === 'artist' && item.followerCount) {
    return `${formatCompactCount(item.followerCount)} followers`;
  }
  if ((item.kind === 'album' || item.kind === 'playlist') && item.songCount) {
    return `${item.songCount} songs`;
  }
  return '';
}

function MusicSearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser } = useAuth();
  const uid = currentUser?.uid || '';
  const {
    settings,
    currentTrack,
    isPlaying,
    playSong,
    playSongNext,
    togglePlayPause,
  } = useMusicPlayer();

  const initialQ = searchParams?.get('q') || '';
  const initialType = searchParams?.get('type') || 'all';
  const initialLang = searchParams?.get('language') || 'all';

  const [query, setQuery] = useState(initialQ);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQ);
  const [activeTab, setActiveTab] = useState(initialType);
  const [language, setLanguage] = useState(initialLang);
  const [page, setPage] = useState(1);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);

  const { currentTitle: trendingPlaceholderTitle, activeIndex: trendingPlaceholderIdx } =
    useTrendingPlaceholderTitles({
      language: settings?.preferredLanguage || 'hindi',
      artworkSource: settings?.artworkSource || 'jiosaavn',
      isTyping: Boolean(query.trim().length > 0),
      intervalMs: 5500,
    });

  const searchInputRef = useRef(null);

  const focusMainSearch = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 60);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onFocusReq = () => focusMainSearch();
    window.addEventListener('gs_focus_search_page_input', onFocusReq);
    return () => window.removeEventListener('gs_focus_search_page_input', onFocusReq);
  }, [focusMainSearch]);

  const {
    matchingHistory,
    suggestions,
    loadingSuggest,
    recordSearch,
    clearHistory,
  } = useSearchAutocomplete({
    uid,
    query,
    artworkSource: settings?.artworkSource || 'jiosaavn',
    enabled: inputFocused,
  });

  useEffect(() => {
    setQuery(initialQ);
    setDebouncedQuery(initialQ);
    if (initialQ) {
      setInputFocused(false);
      searchInputRef.current?.blur();
    }
  }, [initialQ]);

  useEffect(() => {
    if (!debouncedQuery) {
      setResults(null);
      return;
    }

    const artworkSource = settings.artworkSource || 'jiosaavn';
    const cacheKey = `${debouncedQuery.toLowerCase()}::${activeTab}::${language}::p${page}::${artworkSource}`;

    if (page === 1 && SEARCH_RESULTS_CACHE.has(cacheKey)) {
      setResults(SEARCH_RESULTS_CACHE.get(cacheKey));
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    const params = new URLSearchParams({
      q: debouncedQuery,
      type: activeTab,
      language: language === 'all' ? '' : language,
      page: String(page),
      limit: '20',
      artworkSource,
    });

    fetch(`/api/music/search?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active || !d?.success) return;
        if (page === 1) {
          SEARCH_RESULTS_CACHE.set(cacheKey, d);
          setResults(d);
        } else {
          setResults((prev) => ({
            ...d,
            bestMatches: prev?.bestMatches || d.bestMatches || [],
            songs: [...(prev?.songs || []), ...(d.songs || [])],
            albums: [...(prev?.albums || []), ...(d.albums || [])],
            artists: [...(prev?.artists || []), ...(d.artists || [])],
            playlists: [...(prev?.playlists || []), ...(d.playlists || [])],
          }));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedQuery, activeTab, language, page, settings.artworkSource]);

  const bestMatches = (results?.bestMatches || []).slice(0, 5);
  const songs = results?.songs || [];
  const albums = results?.albums || [];
  const artists = results?.artists || [];
  const playlists = results?.playlists || [];

  const topMatch = bestMatches[0] || null;
  const secondaryMatches = bestMatches.slice(1, 5);

  return (
    <div
      className="min-h-screen text-white pb-36 md:pb-24 overflow-x-hidden"
      style={{
        background: 'linear-gradient(180deg, #163326 0%, #121212 340px, #121212 100%)',
      }}
    >
      <MusicNavbar initialQuery={query} onOpenSearchFocus={focusMainSearch} />

      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-6 space-y-8">
        {/* Container-free Sleek Green Search Header */}
        <section className="space-y-5">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#1ed760] flex items-center gap-1.5">
              <Sparkles size={13} />
              Discover &amp; Search
            </p>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              What do you want to listen to?
            </h1>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <form
                className="relative"
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = query.trim();
                  if (clean) {
                    recordSearch(clean);
                    setDebouncedQuery(clean);
                    setPage(1);
                  }
                  setInputFocused(false);
                }}
              >
                <Search
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 z-10 text-[#1ed760] pointer-events-none"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  autoFocus={!initialQ}
                  value={query}
                  onFocus={() => setInputFocused(true)}
                  onBlur={() => setTimeout(() => setInputFocused(false), 180)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (!e.target.value.trim()) router.replace('/musics/search');
                  }}
                  placeholder={
                    trendingPlaceholderTitle ? '' : 'Search songs, artists, albums, playlists...'
                  }
                  className="w-full pl-11 pr-10 py-3.5 rounded-full bg-black/35 hover:bg-black/45 focus:bg-black/60 border border-[#1ed760]/35 focus:border-[#1ed760] shadow-[0_10px_30px_rgba(0,0,0,0.35)] text-sm text-white placeholder-neutral-300/70 focus:outline-none transition-all backdrop-blur-md"
                />
                <AnimatedSearchPlaceholder
                  title={trendingPlaceholderTitle}
                  activeIndex={trendingPlaceholderIdx}
                  visible={!query && Boolean(trendingPlaceholderTitle)}
                  className="left-11 right-10 h-6 text-sm text-neutral-300/70"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setDebouncedQuery('');
                      router.replace('/musics/search');
                      searchInputRef.current?.focus();
                    }}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X size={15} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setInputFocused(false);
                      setVoiceModalOpen(true);
                    }}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-neutral-300 hover:text-[#1ed760] hover:bg-white/10 transition cursor-pointer"
                    title="Voice Search"
                    aria-label="Voice Search"
                  >
                    <Mic size={16} />
                  </button>
                )}
              </form>

              {inputFocused && (
                <SearchSuggestionsDropdown
                  uid={uid}
                  query={query}
                  matchingHistory={matchingHistory}
                  suggestions={suggestions}
                  loadingSuggest={loadingSuggest}
                  onSelectQuery={(text) => {
                    setQuery(text);
                    setDebouncedQuery(text);
                    setPage(1);
                    recordSearch(text);
                    setInputFocused(false);
                  }}
                  onClearHistory={clearHistory}
                  onClose={() => setInputFocused(false)}
                />
              )}
            </div>

            <select
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-48 px-4 py-3 rounded-full bg-black/35 hover:bg-black/45 border border-white/15 focus:border-[#1ed760] text-xs font-bold text-neutral-100 focus:outline-none backdrop-blur-md cursor-pointer"
            >
              <option value="all" className="bg-[#181818]">All Languages</option>
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.id} value={l.id} className="bg-[#181818]">
                  {l.label} ({l.nativeLabel})
                </option>
              ))}
            </select>
          </div>

          {/* Underline Filter Tabs */}
          <div className="flex items-center gap-6 overflow-x-auto no-scrollbar border-b border-white/10">
            {SEARCH_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setPage(1);
                  }}
                  className={`pb-3 text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 border-b-2 transition cursor-pointer ${
                    active
                      ? 'border-[#1ed760] text-[#1ed760]'
                      : 'border-transparent text-neutral-400 hover:text-white'
                  }`}
                >
                  <Icon size={14} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {!debouncedQuery ? (
          <section className="space-y-4">
            <h2 className="text-lg font-black text-white">Browse by Mood &amp; Genre</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {MOOD_DISCOVERY_ITEMS.map((mood) => (
                <Link
                  key={mood.id}
                  href={`/musics/mood/${encodeURIComponent(mood.id)}?language=${encodeURIComponent(language)}`}
                  className={`rounded-xl bg-gradient-to-br ${mood.gradient} border border-white/10 hover:border-[#1ed760]/60 p-4 transition hover:-translate-y-0.5 shadow-md`}
                >
                  <p className="text-sm font-black text-white">{mood.label}</p>
                  <p className="text-[11px] text-white/80 mt-1">{mood.subtitle}</p>
                </Link>
              ))}
            </div>
          </section>
        ) : loading && page === 1 ? (
          <MusicCarouselSkeleton count={6} />
        ) : bestMatches.length === 0 &&
          songs.length === 0 &&
          albums.length === 0 &&
          artists.length === 0 &&
          playlists.length === 0 ? (
          <div className="py-14 text-center space-y-2">
            <p className="text-base font-bold text-white">
              No music matches found for &ldquo;{debouncedQuery}&rdquo;
            </p>
            <p className="text-xs text-neutral-400">
              Try another spelling, artist name, or switch language to All Languages.
            </p>
          </div>
        ) : (
          <div className="space-y-10">
            {/* TOP 5 BEST MATCHES */}
            {bestMatches.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg sm:text-xl font-black tracking-tight text-white flex items-center gap-2">
                    <Sparkles size={18} className="text-[#1ed760]" />
                    Best Matches
                  </h2>
                  <span className="text-[11px] font-bold text-[#1ed760]/90">
                    Most Popular
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                  {/* #1 Top Result Spotlight */}
                  {topMatch && (() => {
                    const isSong = topMatch.kind === 'song';
                    const isArtist = topMatch.kind === 'artist';
                    const isCurrentTop = isSong && currentTrack?.id === topMatch.id;
                    const metric = getBestMatchMetric(topMatch);
                    const href = getBestMatchHref(topMatch);

                    return (
                      <div
                        role={isSong ? 'button' : undefined}
                        tabIndex={isSong ? 0 : undefined}
                        onClick={
                          isSong
                            ? () =>
                                isCurrentTop
                                  ? togglePlayPause()
                                  : playSong(topMatch, null, { useRadioQueue: true })
                            : undefined
                        }
                        onKeyDown={
                          isSong
                            ? (e) => {
                                if (e.target !== e.currentTarget) return;
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  isCurrentTop
                                    ? togglePlayPause()
                                    : playSong(topMatch, null, { useRadioQueue: true });
                                }
                              }
                            : undefined
                        }
                        className={`lg:col-span-5 group relative rounded-2xl bg-[linear-gradient(135deg,#154125_0%,#142e1d_58%,#131c16_100%)] hover:bg-[linear-gradient(135deg,#184b2b_0%,#163521_58%,#152119_100%)] p-5 sm:p-6 flex flex-col justify-between gap-5 transition-colors duration-300 ${
                          isSong ? 'cursor-pointer' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-4">
                          {isSong ? (
                            <div className="w-24 h-24 sm:w-28 sm:h-28 overflow-hidden bg-black/40 shadow-2xl rounded-xl shrink-0">
                              {topMatch.image ? (
                                <img
                                  src={topMatch.image}
                                  alt={topMatch.title || topMatch.name}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                  <Disc3 size={34} className="text-neutral-500" />
                                </div>
                              )}
                            </div>
                          ) : (
                            <Link href={href} className="block shrink-0">
                              <div
                                className={`w-24 h-24 sm:w-28 sm:h-28 overflow-hidden bg-black/40 shadow-2xl ${
                                  isArtist ? 'rounded-full' : 'rounded-xl'
                                }`}
                              >
                                {topMatch.image ? (
                                  <img
                                    src={topMatch.image}
                                    alt={topMatch.title || topMatch.name}
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center">
                                    <Disc3 size={34} className="text-neutral-500" />
                                  </div>
                                )}
                              </div>
                            </Link>
                          )}

                          <span className="px-2.5 py-1 rounded-full bg-[#1ed760]/20 text-[#1ed760] text-[10px] font-black uppercase tracking-wider">
                            #1 {topMatch.kind}
                          </span>
                        </div>

                        <div className="flex items-end justify-between gap-4">
                          <div className="min-w-0 space-y-1">
                            {isSong ? (
                              <span
                                className={`text-xl sm:text-2xl font-black transition truncate block ${
                                  isCurrentTop ? 'text-[#1ed760]' : 'text-white group-hover:text-[#1ed760]'
                                }`}
                              >
                                {topMatch.title || topMatch.name}
                              </span>
                            ) : (
                              <Link
                                href={href}
                                className="text-xl sm:text-2xl font-black text-white group-hover:text-[#1ed760] transition truncate block"
                              >
                                {topMatch.title || topMatch.name}
                              </Link>
                            )}
                            <p className="text-xs sm:text-sm text-neutral-300 truncate">
                              {isArtist
                                ? 'Artist'
                                : topMatch.primaryArtistsText || topMatch.subtitle || topMatch.kind}
                              {metric ? ` • ${metric}` : ''}
                            </p>
                          </div>

                          {isSong ? (
                            <div
                              className="flex items-center gap-2 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => playSongNext(topMatch)}
                                className="w-10 h-10 rounded-full bg-black/45 hover:bg-[#1ed760] border border-white/15 hover:border-[#1ed760] text-white hover:text-black flex items-center justify-center transition cursor-pointer"
                                title="Play Next"
                                aria-label="Play Next"
                              >
                                <ListStart size={16} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  isCurrentTop
                                    ? togglePlayPause()
                                    : playSong(topMatch, null, { useRadioQueue: true })
                                }
                                className="w-12 h-12 rounded-full bg-[#1ed760] hover:scale-105 text-black flex items-center justify-center shadow-[0_10px_28px_rgba(30,215,96,0.4)] transition cursor-pointer shrink-0"
                                title={isCurrentTop && isPlaying ? 'Pause' : 'Play'}
                              >
                                {isCurrentTop && isPlaying ? (
                                  <Pause size={20} fill="currentColor" />
                                ) : (
                                  <Play size={20} fill="currentColor" className="ml-0.5" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <Link
                              href={href}
                              className="px-4 py-2 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black font-black text-xs shrink-0 transition"
                            >
                              Open
                            </Link>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* #2 - #5 Top Matches List (Container-free rows) */}
                  {secondaryMatches.length > 0 && (
                    <div className="lg:col-span-7 flex flex-col justify-center divide-y divide-white/[0.06]">
                      {secondaryMatches.map((item, idx) => {
                        const isSong = item.kind === 'song';
                        const isArtist = item.kind === 'artist';
                        const isCurrentItem = isSong && currentTrack?.id === item.id;
                        const metric = getBestMatchMetric(item);
                        const href = getBestMatchHref(item);

                        return (
                          <div
                            key={`best-${item.kind}-${item.id}`}
                            role={isSong ? 'button' : undefined}
                            tabIndex={isSong ? 0 : undefined}
                            onClick={
                              isSong
                                ? () =>
                                    isCurrentItem
                                      ? togglePlayPause()
                                      : playSong(item, null, { useRadioQueue: true })
                                : undefined
                            }
                            onKeyDown={
                              isSong
                                ? (e) => {
                                    if (e.target !== e.currentTarget) return;
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      isCurrentItem
                                        ? togglePlayPause()
                                        : playSong(item, null, { useRadioQueue: true });
                                    }
                                  }
                                : undefined
                            }
                            className={`group flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-xl hover:bg-white/[0.06] transition ${
                              isSong ? 'cursor-pointer' : ''
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <span className="w-5 text-xs font-black text-[#1ed760] text-center shrink-0">
                                #{idx + 2}
                              </span>
                              {isSong ? (
                                <div className="w-11 h-11 overflow-hidden bg-black/40 rounded-lg shrink-0">
                                  {item.image ? (
                                    <img
                                      src={item.image}
                                      alt={item.title || item.name}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center">
                                      <Disc3 size={18} className="text-neutral-500" />
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <Link href={href} className="shrink-0">
                                  <div
                                    className={`w-11 h-11 overflow-hidden bg-black/40 ${
                                      isArtist ? 'rounded-full' : 'rounded-lg'
                                    }`}
                                  >
                                    {item.image ? (
                                      <img
                                        src={item.image}
                                        alt={item.title || item.name}
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center">
                                        <Disc3 size={18} className="text-neutral-500" />
                                      </div>
                                    )}
                                  </div>
                                </Link>
                              )}
                              <div className="min-w-0 flex-1">
                                {isSong ? (
                                  <span
                                    className={`text-sm font-bold truncate block transition ${
                                      isCurrentItem ? 'text-[#1ed760]' : 'text-white group-hover:text-[#1ed760]'
                                    }`}
                                  >
                                    {item.title || item.name}
                                  </span>
                                ) : (
                                  <Link
                                    href={href}
                                    className={`text-sm font-bold truncate block transition ${
                                      isCurrentItem ? 'text-[#1ed760]' : 'text-white hover:text-[#1ed760]'
                                    }`}
                                  >
                                    {item.title || item.name}
                                  </Link>
                                )}
                                <p className="text-xs text-neutral-400 truncate">
                                  <span className="capitalize text-neutral-300 font-semibold">{item.kind}</span>
                                  {item.primaryArtistsText || item.subtitle
                                    ? ` • ${item.primaryArtistsText || item.subtitle}`
                                    : ''}
                                  {metric ? ` • ${metric}` : ''}
                                </p>
                              </div>
                            </div>

                            {isSong ? (
                              <div
                                className="flex items-center gap-1.5 shrink-0"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => playSongNext(item)}
                                  className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-[#1ed760] text-neutral-300 hover:text-black flex items-center justify-center transition cursor-pointer"
                                  title="Play Next"
                                  aria-label={`Play ${item.title} next`}
                                >
                                  <ListStart size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    isCurrentItem
                                      ? togglePlayPause()
                                      : playSong(item, null, { useRadioQueue: true })
                                  }
                                  className="w-9 h-9 rounded-full bg-[#1ed760]/15 hover:bg-[#1ed760] text-[#1ed760] hover:text-black flex items-center justify-center transition cursor-pointer shrink-0"
                                  title={isCurrentItem && isPlaying ? 'Pause' : 'Play'}
                                >
                                  {isCurrentItem && isPlaying ? (
                                    <Pause size={15} fill="currentColor" />
                                  ) : (
                                    <Play size={15} fill="currentColor" className="ml-0.5" />
                                  )}
                                </button>
                              </div>
                            ) : (
                              <Link
                                href={href}
                                className="px-3 py-1.5 rounded-full bg-white/[0.08] hover:bg-[#1ed760] text-neutral-200 hover:text-black text-[11px] font-bold transition shrink-0"
                              >
                                View
                              </Link>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* ARTISTS */}
            {artists.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-base sm:text-lg font-black text-white">Artists</h2>
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                  {artists.map((a) => (
                    <ArtistCircleCard key={a.id} artist={a} />
                  ))}
                </div>
              </section>
            )}

            {/* SONGS (Container-free sleek rows) */}
            {songs.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-base sm:text-lg font-black text-white px-1 mb-2">Songs</h2>
                <div className="divide-y divide-white/[0.05]">
                  {songs.map((song, idx) => (
                    <TrackRow
                      key={`${song.id}-${idx}`}
                      song={song}
                      index={idx}
                      useRadioQueue
                      clickToPlay
                      compactMenu
                    />
                  ))}
                </div>
                <div className="pt-4 text-center">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-6 py-2.5 rounded-full bg-[#1ed760]/15 hover:bg-[#1ed760]/25 border border-[#1ed760]/40 text-xs font-bold text-[#1ed760] cursor-pointer disabled:opacity-50 transition"
                  >
                    {loading ? 'Loading More...' : 'Load More Results'}
                  </button>
                </div>
              </section>
            )}

            {/* ALBUMS */}
            {albums.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-base sm:text-lg font-black text-white">Albums</h2>
                <div className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar pb-2">
                  {albums.map((alb) => (
                    <AlbumCard key={alb.id} item={alb} kind="album" />
                  ))}
                </div>
              </section>
            )}

            {/* PLAYLISTS */}
            {playlists.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-base sm:text-lg font-black text-white">Playlists</h2>
                <div className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar pb-2">
                  {playlists.map((pl) => (
                    <AlbumCard key={pl.id} item={pl} kind="playlist" />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      <VoiceSearchModal
        isOpen={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        onResult={(spoken) => {
          setQuery(spoken);
          setDebouncedQuery(spoken);
          setPage(1);
          recordSearch(spoken);
          setInputFocused(false);
        }}
      />
    </div>
  );
}

export default function MusicSearchPage() {
  return (
    <AuthGuard requireOnboarding={true}>
      <Suspense fallback={<MusicDetailSkeleton />}>
        <MusicSearchContent />
      </Suspense>
    </AuthGuard>
  );
}
