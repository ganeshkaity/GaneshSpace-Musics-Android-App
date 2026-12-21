"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Flame,
  TrendingUp,
  Sparkles,
  Users,
  ListMusic,
  History,
  Globe,
  Play,
  Shuffle,
  AlertCircle,
  RefreshCw,
  Download,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMusicPlayer } from '../context/MusicPlayerContext';
import { usePwaInstall } from '../context/PwaInstallContext';
import { APP_VERSION, SUPPORTED_LANGUAGES, MOOD_DISCOVERY_ITEMS } from '../types/music';
import AuthGuard from '../components/auth/AuthGuard';
import MusicNavbar from '../components/music/MusicNavbar';
import BrandLogo from '../components/music/BrandLogo';
import CookieConsentBanner from '../components/auth/CookieConsentBanner';
import PushNotificationPrompt from '../components/auth/PushNotificationPrompt';
import SongCard from '../components/music/cards/SongCard';
import AlbumCard from '../components/music/cards/AlbumCard';
import ArtistCircleCard from '../components/music/cards/ArtistCircleCard';
import MusicSection from '../components/music/sections/MusicSection';
import ContinueListeningSection from '../components/music/sections/ContinueListeningSection';
import DailyMixCarousel from '../components/music/sections/DailyMixCarousel';
import YouMayLikeSection from '../components/music/sections/YouMayLikeSection';
import JustArrivedSection from '../components/music/sections/JustArrivedSection';
import {
  MusicArtistRowSkeleton,
  MusicArtistSkeletonItem,
  MusicCarouselSkeleton,
} from '../components/music/sections/MusicSkeletons';

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const HOME_CACHE_STORAGE_KEY = 'gs_musics_home_cache_v3';
const getRecCacheStorageKey = (uid) => `gs_musics_rec_cache_v1_${uid || 'anon'}`;
const getUiStateStorageKey = (uid) => `gs_musics_ui_state_v1_${uid || 'anon'}`;

const HOME_FEED_MEMORY_CACHE = new Map();
const REC_FOR_YOU_MEMORY_CACHE = new Map();
const PERSISTED_UI_STATE_BY_UID = new Map();

function readStorageJson(key) {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStorageJson(key, value) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function getCachedHomeFeed(cacheKey) {
  const now = Date.now();
  const mem = HOME_FEED_MEMORY_CACHE.get(cacheKey);
  if (mem && now - mem.cachedAt < CACHE_TTL_MS) {
    return mem.data;
  }
  const stored = readStorageJson(HOME_CACHE_STORAGE_KEY);
  const entry = stored?.[cacheKey];
  if (entry && entry.data && now - entry.cachedAt < CACHE_TTL_MS) {
    HOME_FEED_MEMORY_CACHE.set(cacheKey, entry);
    return entry.data;
  }
  return null;
}

function setCachedHomeFeed(cacheKey, data) {
  const entry = { data, cachedAt: Date.now() };
  HOME_FEED_MEMORY_CACHE.set(cacheKey, entry);
  const stored = readStorageJson(HOME_CACHE_STORAGE_KEY) || {};
  // Keep only the 6 most recent language/artwork entries to stay well within sessionStorage limits
  const entries = Object.entries(stored)
    .filter(([k]) => k !== cacheKey)
    .slice(-5);
  entries.push([cacheKey, entry]);
  writeStorageJson(HOME_CACHE_STORAGE_KEY, Object.fromEntries(entries));
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('gs_musics_home_feed_updated', { detail: { cacheKey, data } }));
    } catch {}
  }
}

function getCachedRecFeed(uid, cacheKey) {
  if (!uid) return null;
  const now = Date.now();
  const fullKey = `${uid}::${cacheKey}`;
  const mem = REC_FOR_YOU_MEMORY_CACHE.get(fullKey);
  if (mem && now - mem.cachedAt < CACHE_TTL_MS) {
    return mem.tracks;
  }
  const stored = readStorageJson(getRecCacheStorageKey(uid));
  const entry = stored?.[cacheKey];
  if (entry && Array.isArray(entry.tracks) && now - entry.cachedAt < CACHE_TTL_MS) {
    REC_FOR_YOU_MEMORY_CACHE.set(fullKey, entry);
    return entry.tracks;
  }
  return null;
}

function setCachedRecFeed(uid, cacheKey, tracks) {
  if (!uid) return;
  const entry = { tracks, cachedAt: Date.now() };
  REC_FOR_YOU_MEMORY_CACHE.set(`${uid}::${cacheKey}`, entry);
  writeStorageJson(getRecCacheStorageKey(uid), { [cacheKey]: entry });
}

function getPersistedUiState(uid) {
  if (!uid) return null;
  if (PERSISTED_UI_STATE_BY_UID.has(uid)) return PERSISTED_UI_STATE_BY_UID.get(uid);
  const stored = readStorageJson(getUiStateStorageKey(uid));
  if (stored && typeof stored === 'object') {
    PERSISTED_UI_STATE_BY_UID.set(uid, stored);
    return stored;
  }
  return null;
}

function savePersistedUiState(uid, patch) {
  if (!uid) return;
  const next = { ...(getPersistedUiState(uid) || {}), ...patch };
  PERSISTED_UI_STATE_BY_UID.set(uid, next);
  writeStorageJson(getUiStateStorageKey(uid), next);
}

function MusicsHomeContent() {
  const { currentUser, userProfile } = useAuth();
  const uid = currentUser?.uid || '';

  // Hide the page scrollbar on the home page while preserving smooth scrolling
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    document.documentElement.classList.add('gs-hide-page-scrollbar');
    document.body.classList.add('gs-hide-page-scrollbar');
    return () => {
      document.documentElement.classList.remove('gs-hide-page-scrollbar');
      document.body.classList.remove('gs-hide-page-scrollbar');
    };
  }, []);
  const {
    settings,
    recentlyPlayed,
    recentPlaylists,
    favorites,
    playlists,
    smartPlaylists,
    followedArtists,
    playAlbumOrPlaylist,
  } = useMusicPlayer();
  const { isInstalled, installReady } = usePwaInstall();

  const [selectedLang, setSelectedLang] = useState(settings.preferredLanguage || 'hindi');
  const [homeData, setHomeData] = useState(null);
  const [fixedWeeklySongs, setFixedWeeklySongs] = useState([]);
  const [fixedPopularArtists, setFixedPopularArtists] = useState([]);
  const [dailyMixSeedSongs, setDailyMixSeedSongs] = useState([]);
  const [recommendedForYou, setRecommendedForYou] = useState([]);
  const [aotQuote, setAotQuote] = useState(null);
  const [aotQuoteLoaded, setAotQuoteLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [langLoading, setLangLoading] = useState(false);
  const [error, setError] = useState('');
  const [langReady, setLangReady] = useState(false);

  const DEFAULT_SECTION_PAGING = {
    recommended_playlists: { page: 1, hasMore: true, loadingMore: false },
    trending: { page: 1, hasMore: true, loadingMore: false },
    new_releases: { page: 1, hasMore: true, loadingMore: false },
    popular_artists: { page: 1, hasMore: true, loadingMore: false },
  };
  const [sectionPaging, setSectionPaging] = useState(DEFAULT_SECTION_PAGING);
  const sectionFetchingRef = useRef({
    recommended_playlists: false,
    trending: false,
    new_releases: false,
    popular_artists: false,
  });
  const homeDataRef = useRef(null);
  useEffect(() => {
    homeDataRef.current = homeData;
  }, [homeData]);

  const hydratedRef = useRef(false);
  const scrollRestoredRef = useRef(false);
  const prevPreferredLangRef = useRef(settings.preferredLanguage);

  // Restore persisted UI state + cached feed synchronously before first paint (avoids SSR hydration mismatch & reload flash)
  useLayoutEffect(() => {
    const savedUi = getPersistedUiState(uid);
    const initialLang = savedUi?.selectedLang || settings.preferredLanguage || 'hindi';
    if (savedUi?.selectedLang && savedUi.selectedLang !== selectedLang) {
      setSelectedLang(savedUi.selectedLang);
    } else if (!savedUi?.selectedLang && settings.preferredLanguage) {
      setSelectedLang(settings.preferredLanguage);
    }

    const artworkSource = settings.artworkSource || 'jiosaavn';
    const cacheKey = `${initialLang}::${artworkSource}`;
    const cachedHome = getCachedHomeFeed(cacheKey);
    if (cachedHome) {
      setHomeData(cachedHome);
      if (Array.isArray(cachedHome.mostPlayedWeekly) && cachedHome.mostPlayedWeekly.length > 0) {
        setFixedWeeklySongs(cachedHome.mostPlayedWeekly);
      }
      if (Array.isArray(cachedHome.popularArtists) && cachedHome.popularArtists.length > 0) {
        setFixedPopularArtists(cachedHome.popularArtists);
      }
      if (Array.isArray(cachedHome.trendingSongs) && cachedHome.trendingSongs.length > 0) {
        setDailyMixSeedSongs(cachedHome.trendingSongs);
      }
      if (cachedHome.sectionMeta) {
        setSectionPaging(cachedHome.sectionMeta);
      }
      setLoading(false);
    }

    const seedTrack = recentlyPlayed[0] || favorites[0];
    if (seedTrack?.id && uid) {
      const recKey = `${seedTrack.id}::${artworkSource}`;
      const cachedRec = getCachedRecFeed(uid, recKey);
      if (cachedRec) {
        setRecommendedForYou(cachedRec);
      }
    }

    hydratedRef.current = true;
    setLangReady(true);

    if (cachedHome && !scrollRestoredRef.current && typeof savedUi?.scrollY === 'number' && savedUi.scrollY > 0) {
      scrollRestoredRef.current = true;
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedUi.scrollY, behavior: 'auto' });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  // Only override selectedLang if user actively changes preferredLanguage in settings
  useEffect(() => {
    if (
      settings.preferredLanguage &&
      prevPreferredLangRef.current !== settings.preferredLanguage
    ) {
      prevPreferredLangRef.current = settings.preferredLanguage;
      setSelectedLang(settings.preferredLanguage);
      savePersistedUiState(uid, { selectedLang: settings.preferredLanguage });
    }
  }, [settings.preferredLanguage, uid]);

  // Persist language selection & scroll position across navigation
  useEffect(() => {
    if (!hydratedRef.current || !uid) return;
    savePersistedUiState(uid, { selectedLang });
  }, [selectedLang, uid]);

  useEffect(() => {
    if (typeof window === 'undefined' || !uid) return undefined;
    let rafId = null;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        savePersistedUiState(uid, { scrollY: window.scrollY });
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [uid]);

  const fetchHome = useCallback(
    async ({ force = false } = {}) => {
      const artworkSource = settings.artworkSource || 'jiosaavn';
      const cacheKey = `${selectedLang}::${artworkSource}`;

      if (!force) {
        const cached = getCachedHomeFeed(cacheKey);
        if (cached) {
          setHomeData(cached);
          setFixedWeeklySongs((prev) =>
            prev.length > 0 ? prev : cached.mostPlayedWeekly || []
          );
          setFixedPopularArtists((prev) =>
            prev.length > 0 ? prev : cached.popularArtists || []
          );
          setDailyMixSeedSongs((prev) =>
            prev.length > 0 ? prev : cached.trendingSongs || []
          );
          setSectionPaging(
            cached.sectionMeta || {
              trending: { page: 1, hasMore: true, loadingMore: false },
              new_releases: { page: 1, hasMore: true, loadingMore: false },
              popular_artists: { page: 1, hasMore: true, loadingMore: false },
            }
          );
          setError('');
          setLoading(false);
          setLangLoading(false);
          return;
        }
      }

      const isInitialLoad = !homeDataRef.current;
      if (isInitialLoad) setLoading(true);
      else setLangLoading(true);
      setError('');
      sectionFetchingRef.current = { trending: false, new_releases: false, popular_artists: false };
      try {
        const res = await fetch(
          `/api/music/home?language=${encodeURIComponent(selectedLang)}&artworkSource=${encodeURIComponent(
            artworkSource
          )}`
        );
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Could not load music discovery feed.');
        }
        const initialMeta = {
          recommended_playlists: { page: 1, hasMore: (data.recommendedPlaylists || []).length > 0, loadingMore: false },
          trending: { page: 1, hasMore: (data.trendingSongs || []).length > 0, loadingMore: false },
          new_releases: { page: 1, hasMore: (data.newReleases || []).length > 0, loadingMore: false },
          popular_artists: { page: 1, hasMore: (data.popularArtists || []).length > 0, loadingMore: false },
        };
        const payloadWithMeta = { ...data, sectionMeta: initialMeta };
        setCachedHomeFeed(cacheKey, payloadWithMeta);
        setHomeData(payloadWithMeta);
        setFixedWeeklySongs((prev) => (prev.length > 0 ? prev : data.mostPlayedWeekly || []));
        setFixedPopularArtists((prev) => (prev.length > 0 ? prev : data.popularArtists || []));
        setDailyMixSeedSongs((prev) => (prev.length > 0 ? prev : data.trendingSongs || []));
        setSectionPaging(initialMeta);
      } catch (err) {
        setError(err?.message || 'Unable to connect to music providers.');
      } finally {
        setLoading(false);
        setLangLoading(false);
      }
    },
    [selectedLang, settings.artworkSource]
  );

  const loadMoreHomeSection = useCallback(
    async (sectionKey) => {
      if (loading || sectionFetchingRef.current[sectionKey]) return;
      const meta = sectionPaging[sectionKey];
      if (!meta || !meta.hasMore) return;

      sectionFetchingRef.current[sectionKey] = true;
      setSectionPaging((prev) => ({
        ...prev,
        [sectionKey]: { ...prev[sectionKey], loadingMore: true },
      }));

      const artworkSource = settings.artworkSource || 'jiosaavn';
      const queryLang =
        sectionKey === 'popular_artists'
          ? (settings.preferredLanguage || userProfile?.preferredLanguage || 'hindi').toLowerCase()
          : selectedLang;
      const cacheKey = `${selectedLang}::${artworkSource}`;
      const fieldMap = {
        recommended_playlists: 'recommendedPlaylists',
        trending: 'trendingSongs',
        new_releases: 'newReleases',
        popular_artists: 'popularArtists',
      };
      const fieldName = fieldMap[sectionKey];

      try {
        let nextPage = meta.page + 1;
        let freshItems = [];
        let serverHasMore = false;
        const currentSnapshot = homeDataRef.current || {};
        const existingList =
          sectionKey === 'popular_artists' && fixedPopularArtists.length > 0
            ? fixedPopularArtists
            : Array.isArray(currentSnapshot[fieldName])
              ? currentSnapshot[fieldName]
              : [];
        const existingIds = new Set(existingList.map((x) => String(x?.id || '')));

        // Try up to 3 consecutive pages if a page happens to return only already-seen items
        for (let attempt = 0; attempt < 3; attempt++) {
          const res = await fetch(
            `/api/music/home/more?section=${encodeURIComponent(
              sectionKey
            )}&language=${encodeURIComponent(queryLang)}&page=${nextPage}&limit=16&artworkSource=${encodeURIComponent(
              artworkSource
            )}`
          );
          const data = await res.json();
          if (!res.ok || !data?.success) {
            serverHasMore = false;
            break;
          }
          const incoming = Array.isArray(data.items) ? data.items : [];
          freshItems = incoming.filter((item) => item?.id && !existingIds.has(String(item.id)));
          serverHasMore = Boolean(data.hasMore);
          if (freshItems.length > 0 || !serverHasMore) break;
          nextPage += 1;
        }

        const nextSectionMeta = {
          page: nextPage,
          hasMore: serverHasMore && (freshItems.length > 0 || sectionKey === 'popular_artists'),
          loadingMore: false,
        };

        if (sectionKey === 'popular_artists' && freshItems.length > 0) {
          setFixedPopularArtists((prev) => {
            const seen = new Set(prev.map((x) => String(x?.id || '')));
            return [...prev, ...freshItems.filter((x) => !seen.has(String(x.id)))];
          });
        }

        setHomeData((prev) => {
          if (!prev) return prev;
          const prevList = Array.isArray(prev[fieldName]) ? prev[fieldName] : [];
          const seen = new Set(prevList.map((x) => String(x?.id || '')));
          const mergedList = [...prevList, ...freshItems.filter((x) => !seen.has(String(x.id)))];
          const updated = {
            ...prev,
            [fieldName]: mergedList,
            sectionMeta: {
              ...(prev.sectionMeta || sectionPaging),
              [sectionKey]: nextSectionMeta,
            },
          };
          setCachedHomeFeed(cacheKey, updated);
          return updated;
        });

        setSectionPaging((prev) => ({
          ...prev,
          [sectionKey]: nextSectionMeta,
        }));
      } catch {
        setSectionPaging((prev) => ({
          ...prev,
          [sectionKey]: { ...prev[sectionKey], loadingMore: false },
        }));
      } finally {
        sectionFetchingRef.current[sectionKey] = false;
      }
    },
    [loading, sectionPaging, selectedLang, settings.artworkSource, settings.preferredLanguage, userProfile?.preferredLanguage, fixedPopularArtists]
  );

  useEffect(() => {
    if (!langReady) return;
    fetchHome();
  }, [langReady, fetchHome]);

  useEffect(() => {
    let active = true;
    fetch('https://aot-api.vercel.app/quote')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.quote) {
          setAotQuote({
            quote: String(d.quote).trim(),
            author: String(d.author || '').trim(),
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setAotQuoteLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const seedTrackId = recentlyPlayed[0]?.id || favorites[0]?.id || '';

  useEffect(() => {
    if (!seedTrackId) {
      setRecommendedForYou([]);
      return;
    }
    const artworkSource = settings.artworkSource || 'jiosaavn';
    const recKey = `${seedTrackId}::${artworkSource}`;
    const cachedRec = getCachedRecFeed(uid, recKey);
    if (cachedRec) {
      setRecommendedForYou(cachedRec);
      return;
    }

    let active = true;
    fetch(
      `/api/music/song/${encodeURIComponent(seedTrackId)}?artworkSource=${encodeURIComponent(
        artworkSource
      )}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && Array.isArray(d?.relatedSongs)) {
          const sliced = d.relatedSongs.slice(0, 12);
          setCachedRecFeed(uid, recKey, sliced);
          setRecommendedForYou(sliced);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setAotQuoteLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [seedTrackId, settings.artworkSource, uid]);

  const primaryLang = (settings.preferredLanguage || userProfile?.preferredLanguage || 'hindi').toLowerCase();
  const primaryLangLabel =
    SUPPORTED_LANGUAGES.find((l) => l.id === primaryLang)?.label || 'Indian';

  const trendingSongs = homeData?.trendingSongs || [];
  const mostPlayedWeekly = fixedWeeklySongs.length > 0 ? fixedWeeklySongs : (homeData?.mostPlayedWeekly || []);
  const newReleases = homeData?.newReleases || [];
  const popularArtists = fixedPopularArtists.length > 0 ? fixedPopularArtists : (homeData?.popularArtists || []);
  const recommendedPlaylists = homeData?.recommendedPlaylists || [];

  return (
    <div className="min-h-screen bg-[#121212] text-white pb-36 md:pb-24 overflow-x-clip">
      <MusicNavbar />

      {/* A. FULL-WIDTH EDGE-TO-EDGE HERO SLIDING BANNERS (Zero Container Borders) */}
      <section className="w-full relative">
        {homeData?.fallbackUsed && (
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-2">
            <span className="inline-block px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
              iTunes Fallback Active
            </span>
          </div>
        )}

        <DailyMixCarousel
          selectedLang={primaryLang}
          selectedLangLabel={primaryLangLabel}
          trendingSongs={dailyMixSeedSongs.length > 0 ? dailyMixSeedSongs : trendingSongs}
          mostPlayedWeekly={mostPlayedWeekly}
          favorites={favorites}
          recentlyPlayed={recentlyPlayed}
          recommendedForYou={recommendedForYou}
          followedArtists={followedArtists}
          popularArtists={popularArtists}
          userProfile={userProfile}
          artworkSource={settings.artworkSource || 'jiosaavn'}
        />
      </section>

      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-2 sm:pt-3 space-y-9 sm:space-y-10">
        {/* Language Underline Strip */}
        <section>
          <div className="border-b border-white/10 flex items-center gap-5 overflow-x-auto no-scrollbar">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const active = selectedLang === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setSelectedLang(lang.id)}
                  className={`pb-2.5 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 border-b-2 transition cursor-pointer ${
                    active
                      ? 'border-[#1ed760] text-white'
                      : 'border-transparent text-neutral-400 hover:text-white'
                  }`}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>
        </section>

        {error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-rose-200 text-xs sm:text-sm">
              <AlertCircle size={18} className="shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => fetchHome({ force: true })}
              className="px-3.5 py-1.5 rounded-lg bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={13} /> Retry
            </button>
          </div>
        )}

        {/* YOU MAY LIKE (Endless Horizontal Scroll from Followed & Selected Artists) */}
        <YouMayLikeSection selectedLang={selectedLang} />

        {/* H. RECOMMENDED PLAYLISTS */}
        <MusicSection
          title="Recommended Playlists"
          subtitle=""
          icon=""
          enableExpandToggle
          onLoadMore={() => loadMoreHomeSection('recommended_playlists')}
          hasMore={!loading && !langLoading && (sectionPaging.recommended_playlists?.hasMore ?? true)}
          loadingMore={Boolean(sectionPaging.recommended_playlists?.loadingMore)}
        >
          {loading || langLoading ? (
            <MusicCarouselSkeleton count={6} />
          ) : (
            recommendedPlaylists.map((pl) => (
              <AlbumCard key={`pl-${pl.id}`} item={pl} kind="playlist" trackCountPlacement="subtitle" />
            ))
          )}
        </MusicSection>

        {/* B. CONTINUE LISTENING */}
        {recentlyPlayed.length > 0 && (
          <ContinueListeningSection tracks={recentlyPlayed} />
        )}

        {/* C. TRENDING TODAY */}
        <MusicSection
          title={`Trending Today`}
          subtitle=""
          icon=""
          enableExpandToggle
          onLoadMore={() => loadMoreHomeSection('trending')}
          hasMore={!loading && !langLoading && sectionPaging.trending.hasMore}
          loadingMore={sectionPaging.trending.loadingMore}
        >
          {loading || langLoading ? (
            <MusicCarouselSkeleton count={7} />
          ) : trendingSongs.length > 0 ? (
            trendingSongs.map((song, idx) => (
              <SongCard
                key={`trend-${song.id}-${idx}`}
                song={song}
                rank={idx + 1}
                showPlayCount
                queueContext={trendingSongs}
              />
            ))
          ) : (
            <p className="text-xs text-neutral-400 py-6">
              No trending results returned for this language right now.
            </p>
          )}
        </MusicSection>

        {/* D. MOST PLAYED THIS WEEK */}
        <MusicSection
          title="Most Played This Week"
          subtitle=""
          icon=""
          enableExpandToggle={mostPlayedWeekly.length > 0}
        >
          {loading ? (
            <MusicCarouselSkeleton count={5} />
          ) : mostPlayedWeekly.length > 0 ? (
            mostPlayedWeekly.map((song, idx) => (
              <SongCard
                key={`weekly-${song.id}`}
                song={song}
                rank={idx + 1}
                showPlayCount
                playCountPosition="left"
                queueContext={mostPlayedWeekly}
              />
            ))
          ) : (
            <div className="w-full rounded-xl bg-[#181818] border border-white/[0.06] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-white">Weekly Charts Warm-Up</p>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Play any song across GaneshSpace to populate the live weekly Top 20 charts.
                </p>
              </div>
              {trendingSongs[0] && (
                <button
                  type="button"
                  onClick={() => playAlbumOrPlaylist(trendingSongs)}
                  className="px-4 py-2 rounded-lg bg-[#1ed760] text-black font-bold text-xs shrink-0 cursor-pointer"
                >
                  Start Listening
                </button>
              )}
            </div>
          )}
        </MusicSection>

        {/* E. NEW RELEASES */}
        <MusicSection
          title="New Releases"
          subtitle=""
          icon=""
          enableExpandToggle
          onLoadMore={() => loadMoreHomeSection('new_releases')}
          hasMore={!loading && !langLoading && sectionPaging.new_releases.hasMore}
          loadingMore={sectionPaging.new_releases.loadingMore}
        >
          {loading || langLoading ? (
            <MusicCarouselSkeleton count={7} />
          ) : (
            newReleases.map((album) => (
              <AlbumCard key={`new-${album.id}`} item={album} kind="album" trackCountPlacement="cover" />
            ))
          )}
        </MusicSection>

        {/* E2. JUST ARRIVED (5 Language Latest-Release Cards, User's Selected Language First) */}
        <JustArrivedSection />

        {/* F. POPULAR ARTISTS */}
        <MusicSection
          title="Popular Artists"
          subtitle=""
          icon=""
          seeAllHref="/musics/search?type=artists&q=indian%20singers"
          onLoadMore={() => loadMoreHomeSection('popular_artists')}
          hasMore={!loading && sectionPaging.popular_artists.hasMore}
          loadingMore={sectionPaging.popular_artists.loadingMore}
          loadingMoreNodes={
            <>
              <MusicArtistSkeletonItem />
              <MusicArtistSkeletonItem />
              <MusicArtistSkeletonItem />
              <MusicArtistSkeletonItem />
            </>
          }
        >
          {loading ? (
            <MusicArtistRowSkeleton count={8} />
          ) : (
            popularArtists.map((artist) => <ArtistCircleCard key={`art-${artist.id}`} artist={artist} />)
          )}
        </MusicSection>

        {/* G. MOOD & GENRE DISCOVERY (2-Row Horizontal Scroll + See All / Show Row) */}
        <MusicSection
          title="Mood & Genre Discovery"
          enableExpandToggle
          rows={2}
          expandedGridClass="grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3"
        >
          {MOOD_DISCOVERY_ITEMS.map((mood) => (
            <Link
              key={mood.id}
              href={`/musics/mood/${encodeURIComponent(mood.id)}?language=${encodeURIComponent(primaryLang)}`}
              className={`group relative overflow-hidden rounded-xl bg-gradient-to-br ${mood.gradient} border border-white/10 hover:border-white/30 p-4 h-[92px] flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 shadow-md`}
            >
              <span className="text-sm sm:text-base font-black text-white block truncate">
                {mood.label}
              </span>
              <span className="text-[11px] text-white/80 line-clamp-2 leading-snug">
                {mood.subtitle}
              </span>
            </Link>
          ))}
        </MusicSection>

        {/* G2. FIND VIA LANGUAGE (Step 1 Language Cards, 2-Row Horizontal Scroll + See All / Show Row) */}
        <MusicSection
          title="Find Via Language"
          subtitle=""
          enableExpandToggle
          rows={2}
          expandedGridClass="grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3"
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <Link
              key={`home-lang-${lang.id}`}
              href={`/musics/language/${encodeURIComponent(lang.id)}`}
              style={{ background: lang.cardBg }}
              className="group relative overflow-hidden rounded-xl p-3.5 h-[88px] flex items-center justify-between gap-2 text-left border border-white/10 hover:border-white/25 transition-all duration-200 hover:-translate-y-0.5 shadow-md"
            >
              <div className="flex flex-col min-w-0 z-10">
                <span className="text-base font-black text-white leading-tight truncate">
                  {lang.nativeLabel}
                </span>
                <span className="text-[11px] font-semibold text-white/75 mt-0.5 truncate">
                  {lang.label}
                </span>
              </div>
              <span
                aria-hidden="true"
                className="text-3xl sm:text-4xl font-black text-white/25 group-hover:text-white/35 transition select-none shrink-0 leading-none"
              >
                {lang.glyph}
              </span>
            </Link>
          ))}
        </MusicSection>

        {/* RECENT PLAYLISTS YOU'VE LISTENED TO */}
        {recentPlaylists.length > 0 && (
          <MusicSection
            title="Recent Playlists"
            subtitle=""
            icon=""
            seeAllHref="/musics/library?tab=recent_playlists"
          >
            {recentPlaylists.slice(0, 14).map((pl) => (
              <AlbumCard key={`recpl-${pl.id}`} item={pl} kind="playlist" trackCountPlacement="subtitle" />
            ))}
          </MusicSection>
        )}

        {/* I. PERSONALIZED SECTIONS */}
        {favorites.length > 0 && (
          <MusicSection
            title="Your Favorites"
            subtitle=""
            icon=""
            seeAllHref="/musics/library?tab=favorites"
          >
            {favorites.slice(0, 14).map((song) => (
              <SongCard key={`fav-${song.id}`} song={song} queueContext={favorites} />
            ))}
          </MusicSection>
        )}

        {(playlists.length > 0 || smartPlaylists.length > 0) && (
          <MusicSection
            title="Your Playlists"
            subtitle=""
            icon=""
            seeAllHref="/musics/library?tab=playlists"
          >
            {[...playlists.map((p) => ({ ...p, isUserPlaylist: true })), ...smartPlaylists].map(
              (pl) => (
                <AlbumCard
                  key={`mypl-${pl.id}`}
                  item={{ ...pl, isUserPlaylist: true }}
                  kind="playlist"
                />
              )
            )}
          </MusicSection>
        )}

        {recommendedForYou.length > 0 && (
          <MusicSection
            title="Recommended For You"
            subtitle=""
            icon=""
          >
            {recommendedForYou.map((song) => (
              <SongCard key={`rec-${song.id}`} song={song} queueContext={recommendedForYou} />
            ))}
          </MusicSection>
        )}
      </main>

      {/* Professional Black & Green Footer */}
      <footer className="mt-14 border-t border-white/10 bg-[#0b0e0c]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-8 border-b border-white/10">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <BrandLogo size={34} />
                <div>
                  <span className="text-base font-black tracking-tight text-white block">
                    GaneshSpace <span className="text-[#1ed760]">Music</span>
                  </span>
                  <span className="text-[11px] font-mono text-neutral-500">v {APP_VERSION}</span>
                </div>
              </div>
              <p className="text-xs text-neutral-400 leading-relaxed max-w-xs">
                Personalized streaming, lossless artwork matching, synced lyrics, custom playlists,
                and uninterrupted radio playback across devices.
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1ed760]">
                Discover
              </h3>
              <ul className="space-y-2 text-xs text-neutral-400">
                <li>
                  <Link href="/musics" className="hover:text-white transition">
                    Home Feed
                  </Link>
                </li>
                <li>
                  <Link href="/musics/search" className="hover:text-white transition">
                    Explore &amp; Search
                  </Link>
                </li>
                <li>
                  <Link href="/musics/library" className="hover:text-white transition">
                    Your Library
                  </Link>
                </li>
                <li>
                  <Link href="/preferences" className="hover:text-white transition">
                    Languages &amp; Favorite Artists
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1ed760]">
                Account
              </h3>
              <ul className="space-y-2 text-xs text-neutral-400">
                <li>
                  <Link href="/profile" className="hover:text-white transition">
                    Profile Overview
                  </Link>
                </li>
                <li>
                  <Link href="/setting" className="hover:text-white transition">
                    Account &amp; Security Settings
                  </Link>
                </li>
                <li>
                  <Link href="/musics/library?tab=favorites" className="hover:text-white transition">
                    Favorite Tracks
                  </Link>
                </li>
                <li>
                  <Link href="/musics/library?tab=artists" className="hover:text-white transition">
                    Followed Artists
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1ed760]">
                Legal &amp; Support
              </h3>
              <ul className="space-y-2 text-xs text-neutral-400">
                <li>
                  <Link href="/privacy-policy" className="hover:text-white transition">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/data-deletion" className="hover:text-white transition">
                    User Data Deletion
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="hover:text-white transition">
                    Terms &amp; Conditions
                  </Link>
                </li>
                <li>
                  <Link href="/contact-us" className="hover:text-white transition">
                    Contact Us &amp; Feedback
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-neutral-500">
            <p>&copy; 2026 GaneshSpace Music. All rights reserved.</p>
            <div className="flex items-center gap-2 text-neutral-400">
              <span className="w-2 h-2 rounded-full bg-[#1ed760]" aria-hidden="true" />
            </div>
          </div>
        </div>
      </footer>

      {/* Bottom MoeCounter & Random AoT Quote (Container-free, Below Footer) */}
      <section className="border-t border-white/10 bg-[#0b0e0c] px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-3xl mx-auto flex flex-col items-center text-center gap-5">
          <div className="flex flex-col items-center gap-2.5">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#1ed760]/85">
              Total Visits
            </span>
            <img
              src="https://api.sefinek.net/api/v2/moecounter/@ganeshspace-musics-h8k4m2?length=7&theme=default5-green&pixelated=true"
              alt="GaneshSpace Music visitor counter"
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="h-9 sm:h-11 w-auto select-none"
            />
          </div>

          {!aotQuoteLoaded ? (
            <div className="max-w-lg w-full pt-2 border-t border-white/10 flex flex-col items-center gap-2">
              <div className="h-3.5 w-3/4 bg-white/10 animate-pulse" />
              <div className="h-2.5 w-28 bg-[#1ed760]/25 animate-pulse" />
            </div>
          ) : aotQuote ? (
            <blockquote className="max-w-2xl space-y-2 pt-2 border-t border-white/10 w-full">
              <p className="text-xs sm:text-sm italic text-neutral-300 leading-relaxed">
                &ldquo;{aotQuote.quote}&rdquo;
              </p>
              {aotQuote.author && (
                <footer className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1ed760]">
                  &mdash; {aotQuote.author}
                </footer>
              )}
            </blockquote>
          ) : null}
        </div>
      </section>

      {!loading && Boolean(homeData) && (
        <>
          <CookieConsentBanner />
          <PushNotificationPrompt />
        </>
      )}
    </div>
  );
}

export default function MusicsHomePage() {
  return (
    <AuthGuard requireOnboarding={true}>
      <MusicsHomeContent />
    </AuthGuard>
  );
}
