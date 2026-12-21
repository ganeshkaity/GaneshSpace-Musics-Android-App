"use client";

import { useEffect, useState } from 'react';

const HOME_CACHE_STORAGE_KEY = 'gs_musics_home_cache_v2';
const CACHE_TTL_MS = 15 * 60 * 1000;
const INFLIGHT_HOME_REQUESTS = new Map();

function extractUniqueTitles(trendingSongs = []) {
  if (!Array.isArray(trendingSongs)) return [];
  const seen = new Set();
  const titles = [];
  for (const song of trendingSongs) {
    const raw = typeof song === 'string' ? song : song?.title || song?.name || '';
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    titles.push(clean);
  }
  return titles;
}

function readCachedTrendingTitles(language = 'hindi', artworkSource = 'jiosaavn') {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(HOME_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw);
    if (!stored || typeof stored !== 'object') return null;

    const now = Date.now();
    const preferredKey = `${String(language || 'hindi').toLowerCase()}::${
      artworkSource === 'itunes' ? 'itunes' : 'jiosaavn'
    }`;

    const preferredEntry = stored[preferredKey];
    if (
      preferredEntry?.data &&
      Array.isArray(preferredEntry.data.trendingSongs) &&
      preferredEntry.data.trendingSongs.length > 0 &&
      now - Number(preferredEntry.cachedAt || 0) < CACHE_TTL_MS
    ) {
      return extractUniqueTitles(preferredEntry.data.trendingSongs);
    }

    // Fallback to any fresh cached home entry in sessionStorage
    const freshEntries = Object.values(stored)
      .filter(
        (entry) =>
          entry?.data &&
          Array.isArray(entry.data.trendingSongs) &&
          entry.data.trendingSongs.length > 0 &&
          now - Number(entry.cachedAt || 0) < CACHE_TTL_MS
      )
      .sort((a, b) => Number(b.cachedAt || 0) - Number(a.cachedAt || 0));

    if (freshEntries.length > 0) {
      return extractUniqueTitles(freshEntries[0].data.trendingSongs);
    }
  } catch {}
  return null;
}

async function fetchAndCacheTrendingOnce(language = 'hindi', artworkSource = 'jiosaavn') {
  const safeLang = String(language || 'hindi').toLowerCase();
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  const cacheKey = `${safeLang}::${safeArt}`;

  if (INFLIGHT_HOME_REQUESTS.has(cacheKey)) {
    return INFLIGHT_HOME_REQUESTS.get(cacheKey);
  }

  const promise = fetch(
    `/api/music/home?language=${encodeURIComponent(safeLang)}&artworkSource=${encodeURIComponent(safeArt)}`
  )
    .then((r) => r.json())
    .then((data) => {
      if (!data?.success || !Array.isArray(data?.trendingSongs)) return [];
      if (typeof window !== 'undefined') {
        try {
          const raw = window.sessionStorage.getItem(HOME_CACHE_STORAGE_KEY);
          const stored = raw ? JSON.parse(raw) : {};
          const entries = Object.entries(stored && typeof stored === 'object' ? stored : {})
            .filter(([k]) => k !== cacheKey)
            .slice(-5);
          entries.push([cacheKey, { data, cachedAt: Date.now() }]);
          window.sessionStorage.setItem(HOME_CACHE_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
        } catch {}
      }
      return extractUniqueTitles(data.trendingSongs);
    })
    .catch(() => [])
    .finally(() => {
      INFLIGHT_HOME_REQUESTS.delete(cacheKey);
    });

  INFLIGHT_HOME_REQUESTS.set(cacheKey, promise);
  return promise;
}

export function useTrendingPlaceholderTitles({
  language = 'hindi',
  artworkSource = 'jiosaavn',
  isTyping = false,
  intervalMs = 5500,
} = {}) {
  const [titles, setTitles] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    let active = true;

    const cached = readCachedTrendingTitles(language, artworkSource);
    if (cached && cached.length > 0) {
      setTitles(cached);
      setActiveIndex(0);
    } else {
      fetchAndCacheTrendingOnce(language, artworkSource).then((fetched) => {
        if (!active || !Array.isArray(fetched) || fetched.length === 0) return;
        setTitles(fetched);
        setActiveIndex(0);
      });
    }

    const onHomeFeedUpdated = (e) => {
      const updatedTitles = extractUniqueTitles(e?.detail?.data?.trendingSongs);
      if (updatedTitles.length > 0) {
        setTitles(updatedTitles);
        setActiveIndex(0);
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('gs_musics_home_feed_updated', onHomeFeedUpdated);
    }

    return () => {
      active = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('gs_musics_home_feed_updated', onHomeFeedUpdated);
      }
    };
  }, [language, artworkSource]);

  useEffect(() => {
    if (isTyping || titles.length <= 1) return undefined;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % titles.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [isTyping, titles.length, intervalMs]);

  const currentTitle = titles.length > 0 ? titles[activeIndex % titles.length] : '';

  return {
    titles,
    activeIndex,
    currentTitle,
  };
}
