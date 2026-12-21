/**
 * @file app/lib/music/providers/itunes.js
 * Secondary Music Provider Adapter: Apple iTunes Search & Lookup API.
 *
 * Used for:
 * - High-resolution square album/song artwork (`1000x1000bb` / `600x600bb`).
 * - Eligible 30-second AAC/M4A song previews (always clearly marked `isPreviewOnly: true`).
 * - Metadata enrichment & fallback search/album/artist lookups if JioSaavn is degraded.
 */

import { findBestCrossProviderMatch } from '../matchers';
import { withCache } from '../cache';

const ITUNES_BASE = 'https://itunes.apple.com';
const DEFAULT_TIMEOUT_MS = 5500;

export function upgradeItunesArtwork(url, size = 1000) {
  if (!url || typeof url !== 'string') return '';
  return url
    .replace('http://', 'https://')
    .replace(/\d+x\d+bb\.(jpg|jpeg|png|webp)/i, `${size}x${size}bb.$1`);
}

export function normalizeItunesSong(raw) {
  if (!raw || raw.wrapperType !== 'track' || !raw.trackId) return null;

  const highRes = upgradeItunesArtwork(raw.artworkUrl100 || raw.artworkUrl60, 1000);
  const medRes = upgradeItunesArtwork(raw.artworkUrl100 || raw.artworkUrl60, 500);
  const smallRes = upgradeItunesArtwork(raw.artworkUrl100 || raw.artworkUrl60, 150);

  return {
    id: `itunes_${raw.trackId}`,
    itunesTrackId: String(raw.trackId),
    provider: 'itunes',
    isrc: raw.isrc || undefined,
    title: raw.trackName || '',
    subtitle: raw.artistName || 'Unknown Artist',
    albumId: raw.collectionId ? `itunes_alb_${raw.collectionId}` : '',
    albumName: raw.collectionName || raw.trackName || '',
    primaryArtistsText: raw.artistName || 'Unknown Artist',
    artists: raw.artistName
      ? [
          {
            id: raw.artistId ? `itunes_art_${raw.artistId}` : raw.artistName.toLowerCase().replace(/\s+/g, '-'),
            name: raw.artistName,
            provider: 'itunes',
            url: raw.artistViewUrl || '',
          },
        ]
      : [],
    durationSec: Math.round((Number(raw.trackTimeMillis) || 0) / 1000),
    language: 'hindi',
    releaseDate: raw.releaseDate ? String(raw.releaseDate).slice(0, 10) : '',
    year: raw.releaseDate ? String(raw.releaseDate).slice(0, 4) : '',
    genre: raw.primaryGenreName || '',
    label: '',
    explicit: raw.trackExplicitness === 'explicit',
    hasLyrics: false,
    image: highRes || medRes || smallRes,
    artwork: {
      small: smallRes,
      medium: medRes,
      large: highRes,
      source: 'itunes',
    },
    streamUrl: raw.previewUrl || '',
    itunesPreviewUrl: raw.previewUrl || '',
    isPreviewOnly: Boolean(raw.previewUrl),
    itunesTrackViewUrl: raw.trackViewUrl || '',
    permaUrl: raw.trackViewUrl || '',
  };
}

export function normalizeItunesAlbum(raw) {
  if (!raw || !raw.collectionId) return null;
  const highRes = upgradeItunesArtwork(raw.artworkUrl100 || raw.artworkUrl60, 1000);
  return {
    id: `itunes_alb_${raw.collectionId}`,
    provider: 'itunes',
    title: raw.collectionName || '',
    subtitle: raw.artistName || '',
    artists: raw.artistName
      ? [{ id: raw.artistId ? `itunes_art_${raw.artistId}` : raw.artistName, name: raw.artistName, provider: 'itunes' }]
      : [],
    image: highRes,
    year: raw.releaseDate ? String(raw.releaseDate).slice(0, 4) : '',
    releaseDate: raw.releaseDate ? String(raw.releaseDate).slice(0, 10) : '',
    language: '',
    songCount: Number(raw.trackCount || 0),
    genre: raw.primaryGenreName || '',
    permaUrl: raw.collectionViewUrl || '',
    tracks: [],
  };
}

async function fetchItunes(endpoint, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${ITUNES_BASE}${endpoint}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`iTunes HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function checkItunesAvailability() {
  return withCache('provider:health:itunes', 90 * 1000, async () => {
    const start = Date.now();
    try {
      const data = await fetchItunes('/search?term=arijit&media=music&entity=song&limit=1&country=IN', 4500);
      return {
        available: Array.isArray(data?.results),
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      return {
        available: false,
        error: err.message,
        latencyMs: Date.now() - start,
      };
    }
  });
}

export async function searchItunesSongs(query, { limit = 20, country = 'IN' } = {}) {
  if (!query || !query.trim()) return [];
  try {
    const data = await fetchItunes(
      `/search?term=${encodeURIComponent(query)}&media=music&entity=song&country=${country}&limit=${limit}`
    );
    return (Array.isArray(data?.results) ? data.results : [])
      .map(normalizeItunesSong)
      .filter(Boolean);
  } catch {
    return [];
  }
}

export async function searchItunesAlbums(query, { limit = 15, country = 'IN' } = {}) {
  if (!query || !query.trim()) return [];
  try {
    const data = await fetchItunes(
      `/search?term=${encodeURIComponent(query)}&media=music&entity=album&country=${country}&limit=${limit}`
    );
    return (Array.isArray(data?.results) ? data.results : [])
      .map(normalizeItunesAlbum)
      .filter(Boolean);
  } catch {
    return [];
  }
}

export async function searchItunesArtists(query, { limit = 10, country = 'IN' } = {}) {
  if (!query || !query.trim()) return [];
  try {
    const data = await fetchItunes(
      `/search?term=${encodeURIComponent(query)}&media=music&entity=musicArtist&country=${country}&limit=${limit}`
    );
    return (Array.isArray(data?.results) ? data.results : []).map((raw) => ({
      id: `itunes_art_${raw.artistId}`,
      provider: 'itunes',
      name: raw.artistName || '',
      image: '',
      dominantLanguage: '',
      genre: raw.primaryGenreName || '',
      permaUrl: raw.artistLinkUrl || '',
    }));
  } catch {
    return [];
  }
}

export async function getItunesSongById(numericId) {
  const cleanId = String(numericId || '').replace(/^itunes_/, '');
  if (!cleanId) return null;
  try {
    const data = await fetchItunes(`/lookup?id=${encodeURIComponent(cleanId)}&entity=song`);
    const item = Array.isArray(data?.results) ? data.results.find((r) => r.wrapperType === 'track') : null;
    return normalizeItunesSong(item);
  } catch {
    return null;
  }
}

export async function getItunesAlbumById(numericId) {
  const cleanId = String(numericId || '').replace(/^itunes_alb_/, '');
  if (!cleanId) return null;
  try {
    const data = await fetchItunes(`/lookup?id=${encodeURIComponent(cleanId)}&entity=song`);
    const rows = Array.isArray(data?.results) ? data.results : [];
    const col = rows.find((r) => r.wrapperType === 'collection');
    if (!col) return null;
    const album = normalizeItunesAlbum(col);
    album.tracks = rows.filter((r) => r.wrapperType === 'track').map(normalizeItunesSong).filter(Boolean);
    return album;
  } catch {
    return null;
  }
}

export async function getItunesArtistById(numericId) {
  const cleanId = String(numericId || '').replace(/^itunes_art_/, '');
  if (!cleanId) return null;
  try {
    const data = await fetchItunes(`/lookup?id=${encodeURIComponent(cleanId)}&entity=song&limit=20`);
    const rows = Array.isArray(data?.results) ? data.results : [];
    const artRow = rows.find((r) => r.wrapperType === 'artist');
    if (!artRow) return null;
    const tracks = rows.filter((r) => r.wrapperType === 'track').map(normalizeItunesSong).filter(Boolean);
    return {
      artist: {
        id: `itunes_art_${artRow.artistId}`,
        provider: 'itunes',
        name: artRow.artistName || '',
        image: tracks[0]?.image || '',
        bio: '',
        dominantLanguage: '',
        availableLanguages: [],
        permaUrl: artRow.artistLinkUrl || '',
      },
      topSongs: tracks,
      topAlbums: [],
      singles: [],
      hasMoreSongs: false,
      hasMoreAlbums: false,
    };
  } catch {
    return null;
  }
}

/**
 * Safely match a JioSaavn (or generic) song against iTunes to fetch eligible 30s preview & artwork.
 * Uses strict ISRC / title+artist+album+duration scoring to guarantee zero false artwork mismatches.
 */
export async function findVerifiedItunesMatch(song) {
  if (!song || !song.title) return null;
  const firstArtist = song.artists?.[0]?.name || song.primaryArtistsText?.split(',')[0] || '';
  const query = `${song.title} ${firstArtist}`.trim();
  if (!query) return null;

  return withCache(`itunes:match:${query.toLowerCase()}`, 12 * 60 * 60 * 1000, async () => {
    const candidates = await searchItunesSongs(query, { limit: 8 });
    if (!candidates.length) return null;
    const matched = findBestCrossProviderMatch(song, candidates);
    return matched ? matched.match : null;
  });
}
