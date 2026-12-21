/**
 * @file app/lib/music/providers/lyrics.js
 * Fetches plain and timestamped LRC synchronized lyrics via LRCLIB + JioSaavn lyrics API.
 */

import { withCache, setCached } from '../cache';
import { getSaavnLyrics } from './jiosaavn';

export function parseLrc(lrcText) {
  if (!lrcText || typeof lrcText !== 'string') return [];
  const lines = lrcText.split(/\r?\n/);
  const parsed = [];

  for (const rawLine of lines) {
    const timeMatches = [...rawLine.matchAll(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g)];
    if (timeMatches.length === 0) continue;
    const text = rawLine.replace(/\[[^\]]+\]/g, '').trim();
    if (!text) continue;

    for (const m of timeMatches) {
      const mins = Number(m[1]);
      const secs = Number(m[2]);
      const msRaw = m[3] || '0';
      const ms = msRaw.length === 3 ? Number(msRaw) / 1000 : Number(msRaw) / 100;
      const timeSec = Number((mins * 60 + secs + ms).toFixed(2));
      parsed.push({ timeSec, text });
    }
  }

  return parsed.sort((a, b) => a.timeSec - b.timeSec);
}

async function fetchLrcLib({ title, artist, album, durationSec }) {
  if (!title) return null;

  const cleanTitle = title.replace(/\s*\([^)]*\)/g, '').trim();
  const cleanArtist = (artist || '').split(',')[0].trim();

  const tryEndpoints = [];
  if (cleanTitle && cleanArtist) {
    const params = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: cleanArtist,
    });
    if (album) params.set('album_name', album.replace(/\s*\([^)]*\)/g, '').trim());
    if (durationSec && durationSec > 10) params.set('duration', String(Math.round(durationSec)));
    tryEndpoints.push(`https://lrclib.net/api/get?${params.toString()}`);
  }

  const searchParams = new URLSearchParams({
    q: `${cleanTitle} ${cleanArtist}`.trim(),
  });
  tryEndpoints.push(`https://lrclib.net/api/search?${searchParams.toString()}`);

  if (cleanTitle && cleanArtist) {
    tryEndpoints.push(
      `https://lrclib.net/api/search?${new URLSearchParams({ q: cleanTitle }).toString()}`
    );
  }

  for (const url of tryEndpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = await res.json();
      const hit = Array.isArray(data) ? data[0] : data;
      if (hit && (hit.syncedLyrics || hit.plainLyrics)) {
        return {
          syncedLyrics: hit.syncedLyrics || '',
          plainLyrics: hit.plainLyrics || '',
          parsedLines: hit.syncedLyrics ? parseLrc(hit.syncedLyrics) : [],
          source: 'lrclib',
        };
      }
    } catch {
      // Try next query strategy
    }
  }
  return null;
}

export async function resolveLyrics({ id, title, artist, album, durationSec, forceRefresh = false }) {
  const key = `lyrics:${id || ''}:${(title || '').toLowerCase()}:${(artist || '').toLowerCase()}`;
  const fetcher = async () => {
    const [lrcResult, saavnResult] = await Promise.all([
      fetchLrcLib({ title, artist, album, durationSec }),
      id && !String(id).startsWith('itunes_') ? getSaavnLyrics(id) : Promise.resolve(null),
    ]);

    if (lrcResult && (lrcResult.parsedLines?.length > 0 || lrcResult.plainLyrics)) {
      return {
        syncedLyrics: lrcResult.syncedLyrics || '',
        plainLyrics: lrcResult.plainLyrics || saavnResult?.plainLyrics || '',
        parsedLines: lrcResult.parsedLines || [],
        copyright: saavnResult?.copyright || '',
        source: lrcResult.parsedLines?.length > 0 ? 'lrclib_synced' : 'lrclib_plain',
        hasSynced: Boolean(lrcResult.parsedLines?.length > 0),
      };
    }

    if (saavnResult?.plainLyrics) {
      return {
        syncedLyrics: '',
        plainLyrics: saavnResult.plainLyrics,
        parsedLines: [],
        copyright: saavnResult.copyright || '',
        source: 'jiosaavn',
        hasSynced: false,
      };
    }

    return {
      syncedLyrics: '',
      plainLyrics: '',
      parsedLines: [],
      copyright: '',
      source: 'none',
      hasSynced: false,
    };
  };

  if (forceRefresh) {
    const fresh = await fetcher();
    setCached(key, fresh, fresh.source === 'none' ? 30 * 1000 : 6 * 60 * 60 * 1000);
    return fresh;
  }

  return withCache(key, 10 * 60 * 1000, fetcher);
}
