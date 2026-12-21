/**
 * @file app/lib/music/providers/jiosaavn.js
 * Primary Music Provider Adapter: JioSaavn.
 *
 * Configuration:
 * - Reads optional `JIOSAAVN_API_BASE_URL` (and comma-separated `JIOSAAVN_API_FALLBACK_URLS`) from env.
 * - Always supports official JioSaavn web JSON API (`https://www.jiosaavn.com/api.php`) directly
 *   with availability checks, strict timeouts, and automatic normalized mapping.
 * - Never hardcodes unverified third-party mirrors into core logic.
 */

import crypto from 'crypto';
import { decodeHtmlEntities } from '../matchers';
import { withCache } from '../cache';
import { decryptDesEcbBase64 } from './desEcb';

const OFFICIAL_JIOSAAVN_API = 'https://www.jiosaavn.com/api.php';
const DES_KEY = Buffer.from('38346591', 'utf8');
const DEFAULT_TIMEOUT_MS = 6500;

function getConfiguredWrapperBases() {
  const candidates = [];
  const primary = (process.env.JIOSAAVN_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (primary && !primary.includes('jiosaavn.com/api.php')) {
    candidates.push(primary);
  }
  const extra = (process.env.JIOSAAVN_API_FALLBACK_URLS || '')
    .split(',')
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter((u) => u && !u.includes('jiosaavn.com/api.php'));
  candidates.push(...extra);
  return Array.from(new Set(candidates));
}

export function upgradeSaavnImage(rawUrl, size = '500x500') {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  if (Array.isArray(rawUrl)) return '';
  return rawUrl
    .replace('http://', 'https://')
    .replace(/-\d+x\d+\.(jpg|jpeg|png|webp)/i, `-${size}.$1`)
    .replace(/_\d+x\d+\.(jpg|jpeg|png|webp)/i, `_${size}.$1`);
}

function extractImageFromField(imageField) {
  if (!imageField) return { small: '', medium: '', large: '' };
  if (typeof imageField === 'string') {
    return {
      small: upgradeSaavnImage(imageField, '150x150'),
      medium: upgradeSaavnImage(imageField, '500x500'),
      large: upgradeSaavnImage(imageField, '500x500'),
    };
  }
  if (Array.isArray(imageField)) {
    const byQuality = (q) =>
      imageField.find((img) => String(img?.quality || '').includes(q))?.link ||
      imageField.find((img) => String(img?.quality || '').includes(q))?.url ||
      '';
    const last = imageField[imageField.length - 1];
    const fallback = last?.link || last?.url || '';
    const large = byQuality('500') || upgradeSaavnImage(fallback, '500x500');
    const medium = byQuality('150') || upgradeSaavnImage(fallback, '150x150') || large;
    const small = byQuality('50') || upgradeSaavnImage(fallback, '50x50') || medium;
    return { small, medium, large };
  }
  return { small: '', medium: '', large: '' };
}

/**
 * Decrypt JioSaavn `encrypted_media_url` locally in Node when available, producing AAC/MP4 CDN URLs
 * at different quality tiers (96 / 160 / 320 kbps). Returns null gracefully if cipher isn't available.
 */
export function decryptSaavnMediaUrl(encryptedUrl, has320 = true) {
  if (!encryptedUrl || typeof encryptedUrl !== 'string') return null;

  let decrypted = '';
  try {
    const decipher = crypto.createDecipheriv('des-ecb', DES_KEY, null);
    decipher.setAutoPadding(true);
    decrypted = decipher.update(encryptedUrl.trim(), 'base64', 'utf8');
    decrypted += decipher.final('utf8');
  } catch {
    decrypted = decryptDesEcbBase64(encryptedUrl, '38346591') || '';
  }

  if (!decrypted || !decrypted.startsWith('http')) return null;

  const cleanHttp = decrypted.trim().replace('http://', 'https://');
  const out = {
    '96kbps': cleanHttp.replace(/_(320|160)\.mp4$/i, '_96.mp4'),
    '160kbps': cleanHttp.replace(/_(320|96)\.mp4$/i, '_160.mp4'),
  };
  if (has320 || /_320\.mp4$/i.test(cleanHttp)) {
    out['320kbps'] = cleanHttp.replace(/_(96|160)\.mp4$/i, '_320.mp4');
  }
  return out;
}

function extractStreamUrls(rawSong) {
  const byQuality = {};

  if (Array.isArray(rawSong?.downloadUrl) && rawSong.downloadUrl.length > 0) {
    for (const item of rawSong.downloadUrl) {
      const link = item?.link || item?.url;
      const quality = String(item?.quality || '').toLowerCase();
      if (link && link.startsWith('http')) {
        if (quality.includes('320')) byQuality['320kbps'] = link;
        else if (quality.includes('160')) byQuality['160kbps'] = link;
        else if (quality.includes('96')) byQuality['96kbps'] = link;
        else if (quality.includes('48')) byQuality['48kbps'] = link;
        else byQuality[quality || 'default'] = link;
      }
    }
  }

  const enc =
    rawSong?.encrypted_media_url ||
    rawSong?.more_info?.encrypted_media_url ||
    '';

  const has320 = Boolean(
    rawSong?.['320kbps'] === true ||
      rawSong?.['320kbps'] === 'true' ||
      rawSong?.more_info?.['320kbps'] === true ||
      rawSong?.more_info?.['320kbps'] === 'true'
  );

  if (Object.keys(byQuality).length === 0 && enc) {
    const decrypted = decryptSaavnMediaUrl(enc, has320);
    if (decrypted) {
      Object.assign(byQuality, decrypted);
    }
  }

  const fallbackPreview =
    rawSong?.media_preview_url ||
    rawSong?.more_info?.vlink ||
    rawSong?.vlink ||
    '';

  const preferred =
    byQuality['320kbps'] ||
    byQuality['160kbps'] ||
    byQuality['96kbps'] ||
    byQuality['48kbps'] ||
    Object.values(byQuality)[0] ||
    fallbackPreview ||
    '';

  const isPreview = Object.keys(byQuality).length === 0 && Boolean(fallbackPreview);

  return { preferred, byQuality, isPreview };
}

function normalizeArtistsField(raw) {
  const results = [];
  const seen = new Set();

  const pushArtist = (name, id = '', image = '', url = '') => {
    const cleanName = decodeHtmlEntities(String(name || '').trim());
    if (!cleanName || seen.has(cleanName.toLowerCase())) return;
    seen.add(cleanName.toLowerCase());
    results.push({
      id: String(id || cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')),
      name: cleanName,
      image: image ? upgradeSaavnImage(image, '150x150') : '',
      url: url || '',
      provider: 'jiosaavn',
    });
  };

  const artistMap = raw?.more_info?.artistMap || raw?.artists;
  if (artistMap && typeof artistMap === 'object' && !Array.isArray(artistMap)) {
    const lists = [
      ...(Array.isArray(artistMap.primary_artists) ? artistMap.primary_artists : []),
      ...(Array.isArray(artistMap.artists) ? artistMap.artists : []),
      ...(Array.isArray(artistMap.featured_artists) ? artistMap.featured_artists : []),
      ...(Array.isArray(artistMap.primary) ? artistMap.primary : []),
    ];
    for (const a of lists) {
      pushArtist(a?.name, a?.id, a?.image, a?.perma_url || a?.url);
    }
  } else if (Array.isArray(raw?.artists?.primary)) {
    for (const a of raw.artists.primary) {
      pushArtist(a?.name, a?.id, extractImageFromField(a?.image).medium, a?.url);
    }
  }

  if (results.length === 0) {
    const rawNames = decodeHtmlEntities(
      raw?.primaryArtists ||
        raw?.more_info?.music ||
        raw?.singers ||
        raw?.subtitle ||
        ''
    );
    const rawIds = String(raw?.primaryArtistsId || '')
      .split(',')
      .map((s) => s.trim());
    rawNames
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((name, idx) => {
        pushArtist(name, rawIds[idx] || '');
      });
  }

  return results;
}

export function extractTokenFromPermaUrl(permaUrl) {
  if (!permaUrl || typeof permaUrl !== 'string') return '';
  const cleaned = permaUrl.split('?')[0].replace(/\/+$/, '');
  const parts = cleaned.split('/').filter(Boolean);
  return parts[parts.length - 1] || '';
}

export function normalizeSaavnSong(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const rawType = String(raw.type || '').toLowerCase();
  if (rawType && rawType !== 'song') return null;

  const permaUrl = String(raw.url || raw.perma_url || '');
  if (permaUrl && (/\/album\//.test(permaUrl) || /\/featured\//.test(permaUrl) || /\/artist\//.test(permaUrl))) {
    return null;
  }

  const id = String(raw.id || '').trim();
  const title = decodeHtmlEntities(raw.name || raw.title || raw.song || '');
  if (!id || !title) return null;

  const images = extractImageFromField(raw.image);
  const artists = normalizeArtistsField(raw);
  const primaryArtistsText =
    artists.map((a) => a.name).join(', ') ||
    decodeHtmlEntities(raw.primaryArtists || raw.more_info?.singers || raw.subtitle || 'Unknown Artist');

  const albumObj = typeof raw.album === 'object' && raw.album ? raw.album : null;
  const albumId = String(albumObj?.id || raw.more_info?.album_id || raw.albumid || '').trim();
  const albumName = decodeHtmlEntities(
    albumObj?.name || raw.more_info?.album || (typeof raw.album === 'string' ? raw.album : '') || title
  );

  const durationSec = Number(raw.duration || raw.more_info?.duration || 0);
  const { preferred, byQuality, isPreview } = extractStreamUrls(raw);
  const releaseDate = String(raw.releaseDate || raw.more_info?.release_date || raw.year || '').trim();
  const year = String(raw.year || releaseDate.slice(0, 4) || '').trim();

  return {
    id,
    provider: 'jiosaavn',
    isrc: raw.isrc || raw.more_info?.isrc || undefined,
    title,
    subtitle: primaryArtistsText,
    albumId,
    albumName,
    primaryArtistsText,
    artists,
    durationSec: Number.isFinite(durationSec) ? durationSec : 0,
    language: String(raw.language || raw.more_info?.language || 'hindi').toLowerCase(),
    releaseDate,
    year,
    genre: decodeHtmlEntities(raw.more_info?.genre || raw.type || ''),
    label: decodeHtmlEntities(raw.label || raw.more_info?.label || ''),
    explicit: Boolean(Number(raw.explicitContent || raw.explicit_content || 0)),
    hasLyrics: Boolean(
      raw.hasLyrics === true ||
        raw.hasLyrics === 'true' ||
        raw.more_info?.has_lyrics === 'true'
    ),
    image: images.large || images.medium || images.small,
    artwork: {
      small: images.small,
      medium: images.medium,
      large: images.large,
      source: 'jiosaavn',
    },
    streamUrl: preferred,
    streamUrlsByQuality: byQuality,
    isPreviewOnly: isPreview,
    permaUrl: raw.url || raw.perma_url || '',
    playCount: Number(raw.playCount || raw.play_count || raw.more_info?.play_count || 0) || undefined,
  };
}

export function normalizeSaavnAlbum(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  const title = decodeHtmlEntities(raw.name || raw.title || '');
  if (!id || !title) return null;

  const images = extractImageFromField(raw.image);
  const artists = normalizeArtistsField(raw);
  const songsRaw = Array.isArray(raw.songs)
    ? raw.songs
    : Array.isArray(raw.list)
      ? raw.list
      : [];
  const tracks = songsRaw.map(normalizeSaavnSong).filter(Boolean);

  const permaUrl = raw.url || raw.perma_url || '';
  return {
    id,
    token: extractTokenFromPermaUrl(permaUrl),
    provider: 'jiosaavn',
    title,
    subtitle:
      artists.map((a) => a.name).join(', ') ||
      decodeHtmlEntities(raw.subtitle || raw.primaryArtists || ''),
    artists,
    image: images.large || images.medium || images.small,
    year: String(raw.year || raw.more_info?.year || '').trim(),
    releaseDate: String(raw.releaseDate || raw.more_info?.release_date || raw.year || '').trim(),
    language: String(raw.language || raw.more_info?.language || '').toLowerCase(),
    songCount: Number(
      raw.songCount ||
        raw.song_count ||
        raw.list_count ||
        raw.count ||
        raw.more_info?.song_count ||
        tracks.length ||
        (String(raw.type || '').toLowerCase() === 'song' ? 1 : 0)
    ),
    playCount: Number(raw.playCount || raw.play_count || 0) || undefined,
    permaUrl,
    tracks,
  };
}

function parseAndCleanBio(rawBio) {
  if (!rawBio) return '';
  let text = '';

  if (Array.isArray(rawBio)) {
    text = rawBio.map((b) => (typeof b === 'string' ? b : b?.text || '')).filter(Boolean).join('\n\n');
  } else if (typeof rawBio === 'string') {
    const trimmed = rawBio.trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          text = parsed.map((b) => (typeof b === 'string' ? b : b?.text || '')).filter(Boolean).join('\n\n');
        } else if (parsed && typeof parsed === 'object') {
          text = parsed.text || '';
        }
      } catch {
        // Fallback when JioSaavn truncates JSON bio mid-string
        const extracted = [];
        const matches = trimmed.matchAll(/"text"\s*:\s*"((?:[^"\\]|\\.)*)(?:"|$)/g);
        for (const m of matches) {
          extracted.push(m[1]);
        }
        text = extracted.length > 0 ? extracted.join('\n\n') : trimmed;
      }
    } else {
      text = trimmed;
    }
  }

  // Decode escaped unicode sequences like \u00c3\u00a9 or \u2019
  text = text.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) =>
    String.fromCharCode(parseInt(hex, 16))
  );
  text = text.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');

  // Fix UTF-8 mojibake encoded via Latin-1 (e.g., ExposÃ© -> Exposé)
  if (/[\u00c2-\u00c3][\u0080-\u00bf]/.test(text)) {
    try {
      const fixed = Buffer.from(text, 'latin1').toString('utf8');
      if (!fixed.includes('\ufffd')) text = fixed;
    } catch {}
  }

  text = text.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
  return decodeHtmlEntities(text).replace(/\n{3,}/g, '\n\n').trim();
}

export function normalizeSaavnArtist(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || raw.artistId || '').trim();
  const name = decodeHtmlEntities(raw.name || raw.title || '');
  if (!name) return null;

  const images = extractImageFromField(raw.image);
  const permaUrl = raw.url || raw.perma_url || '';
  return {
    id: id || extractTokenFromPermaUrl(permaUrl) || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    token: extractTokenFromPermaUrl(permaUrl),
    provider: 'jiosaavn',
    name,
    image: images.large || images.medium || images.small,
    bio: parseAndCleanBio(raw.bio),
    dominantLanguage: String(raw.dominantLanguage || raw.dominantType || '').toLowerCase(),
    availableLanguages: Array.isArray(raw.availableLanguages) ? raw.availableLanguages : [],
    followerCount: Number(raw.followerCount || raw.fan_count || 0) || undefined,
    isVerified: Boolean(raw.isVerified || raw.is_verified),
    permaUrl,
  };
}

export function normalizeSaavnPlaylist(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || raw.listid || '').trim();
  const title = decodeHtmlEntities(raw.name || raw.title || raw.listname || '');
  if (!id || !title) return null;

  const images = extractImageFromField(raw.image);
  const songsRaw = Array.isArray(raw.songs)
    ? raw.songs
    : Array.isArray(raw.list)
      ? raw.list
      : [];
  const tracks = songsRaw.map(normalizeSaavnSong).filter(Boolean);
  const permaUrl = raw.url || raw.perma_url || '';

  return {
    id,
    token: extractTokenFromPermaUrl(permaUrl),
    provider: 'jiosaavn',
    title,
    subtitle: decodeHtmlEntities(raw.subtitle || raw.more_info?.firstname || 'Curated Playlist'),
    image: images.large || images.medium || images.small,
    songCount: Number(
      raw.songCount ||
        raw.song_count ||
        raw.list_count ||
        raw.count ||
        raw.more_info?.song_count ||
        tracks.length ||
        0
    ),
    followerCount: Number(raw.followerCount || raw.follower_count || raw.fan_count || 0) || undefined,
    language: String(raw.language || '').toLowerCase(),
    permaUrl,
    tracks,
  };
}

async function fetchJsonWithTimeout(url, timeoutMs = DEFAULT_TIMEOUT_MS, extraHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json',
        ...extraHeaders,
      },
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const text = await res.text();
    return JSON.parse(text);
  } finally {
    clearTimeout(timer);
  }
}

async function callOfficialSaavn(params = {}, timeoutMs = DEFAULT_TIMEOUT_MS, cookieLang = '') {
  const searchParams = new URLSearchParams({
    _format: 'json',
    _marker: '0',
    cc: 'in',
    includeMetaTags: '1',
    api_version: '4',
  });
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      searchParams.set(k, String(v));
    }
  });
  const langCookieVal = String(cookieLang || params.language || params.entity_language || '')
    .trim()
    .toLowerCase();
  const extraHeaders = langCookieVal ? { Cookie: `L=${encodeURIComponent(langCookieVal)}` } : {};
  const url = `${OFFICIAL_JIOSAAVN_API}?${searchParams.toString()}`;
  return fetchJsonWithTimeout(url, timeoutMs, extraHeaders);
}

async function callWrapperIfConfigured(pathAndQuery, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const bases = getConfiguredWrapperBases();
  for (const base of bases) {
    try {
      const json = await fetchJsonWithTimeout(`${base}${pathAndQuery}`, timeoutMs);
      if (json && (json.status === 'SUCCESS' || json.success === true || json.data)) {
        return json.data || json;
      }
    } catch {
      // Try next configured wrapper or fall back to official JioSaavn endpoint
    }
  }
  return null;
}

export async function checkJioSaavnAvailability() {
  return withCache('provider:health:jiosaavn', 60 * 1000, async () => {
    const start = Date.now();
    try {
      const wrapperData = await callWrapperIfConfigured('/modules?language=hindi', 4000);
      if (wrapperData) {
        return {
          available: true,
          mode: 'configured_wrapper',
          latencyMs: Date.now() - start,
        };
      }
      const data = await callOfficialSaavn({ __call: 'webapi.getLaunchData', language: 'hindi' }, 4500);
      if (data && (Array.isArray(data.new_trending) || Array.isArray(data.charts))) {
        return {
          available: true,
          mode: 'official_api',
          latencyMs: Date.now() - start,
        };
      }
    } catch (err) {
      return {
        available: false,
        mode: 'unavailable',
        error: err.message,
        latencyMs: Date.now() - start,
      };
    }
    return {
      available: false,
      mode: 'unavailable',
      latencyMs: Date.now() - start,
    };
  });
}

export async function searchSaavnSongs(query, { page = 1, limit = 20 } = {}) {
  if (!query || !query.trim()) return { results: [], total: 0 };
  const wrapperData = await callWrapperIfConfigured(
    `/search/songs?query=${encodeURIComponent(query)}&page=${page}&limit=${limit}`
  );
  if (wrapperData?.results) {
    return {
      results: wrapperData.results.map(normalizeSaavnSong).filter(Boolean),
      total: Number(wrapperData.total || wrapperData.results.length || 0),
    };
  }

  const data = await callOfficialSaavn({
    __call: 'search.getResults',
    q: query,
    p: page,
    n: limit,
  });
  const list = Array.isArray(data?.results) ? data.results : [];
  return {
    results: list.map(normalizeSaavnSong).filter(Boolean),
    total: Number(data?.total || list.length || 0),
  };
}

export async function searchSaavnAlbums(query, { page = 1, limit = 15 } = {}) {
  if (!query || !query.trim()) return { results: [], total: 0 };
  const wrapperData = await callWrapperIfConfigured(
    `/search/albums?query=${encodeURIComponent(query)}&page=${page}&limit=${limit}`
  );
  if (wrapperData?.results) {
    return {
      results: wrapperData.results.map(normalizeSaavnAlbum).filter(Boolean),
      total: Number(wrapperData.total || wrapperData.results.length || 0),
    };
  }

  const data = await callOfficialSaavn({
    __call: 'search.getAlbumResults',
    q: query,
    p: page,
    n: limit,
  });
  const list = Array.isArray(data?.results) ? data.results : [];
  return {
    results: list.map(normalizeSaavnAlbum).filter(Boolean),
    total: Number(data?.total || list.length || 0),
  };
}

export async function searchSaavnArtists(query, { page = 1, limit = 12 } = {}) {
  if (!query || !query.trim()) return { results: [], total: 0 };
  const wrapperData = await callWrapperIfConfigured(
    `/search/artists?query=${encodeURIComponent(query)}&page=${page}&limit=${limit}`
  );
  if (wrapperData?.results) {
    return {
      results: wrapperData.results.map(normalizeSaavnArtist).filter(Boolean),
      total: Number(wrapperData.total || wrapperData.results.length || 0),
    };
  }

  const data = await callOfficialSaavn({
    __call: 'search.getArtistResults',
    q: query,
    p: page,
    n: limit,
  });
  const list = Array.isArray(data?.results) ? data.results : [];
  return {
    results: list.map(normalizeSaavnArtist).filter(Boolean),
    total: Number(data?.total || list.length || 0),
  };
}

export async function searchSaavnPlaylists(query, { page = 1, limit = 12 } = {}) {
  if (!query || !query.trim()) return { results: [], total: 0 };
  const wrapperData = await callWrapperIfConfigured(
    `/search/playlists?query=${encodeURIComponent(query)}&page=${page}&limit=${limit}`
  );
  if (wrapperData?.results) {
    return {
      results: wrapperData.results.map(normalizeSaavnPlaylist).filter(Boolean),
      total: Number(wrapperData.total || wrapperData.results.length || 0),
    };
  }

  const data = await callOfficialSaavn({
    __call: 'search.getPlaylistResults',
    q: query,
    p: page,
    n: limit,
  });
  const list = Array.isArray(data?.results) ? data.results : [];
  return {
    results: list.map(normalizeSaavnPlaylist).filter(Boolean),
    total: Number(data?.total || list.length || 0),
  };
}

export async function getSaavnSongById(id) {
  if (!id) return null;
  const wrapperData = await callWrapperIfConfigured(`/songs?id=${encodeURIComponent(id)}`);
  if (Array.isArray(wrapperData) && wrapperData[0]) {
    const song = normalizeSaavnSong(wrapperData[0]);
    if (song) return song;
  }
  const data = await callOfficialSaavn({ __call: 'song.getDetails', pids: id }).catch(() => null);
  const raw = data?.[id] || (Array.isArray(data?.songs) ? data.songs[0] : null);
  const resolved = normalizeSaavnSong(raw);
  if (resolved) return resolved;

  // Fallback: if a numeric album ID (e.g. from cached trending item) was requested, resolve its primary song
  if (/^\d+$/.test(String(id))) {
    const alb = await getSaavnAlbumById(id).catch(() => null);
    if (alb?.tracks?.length > 0) {
      return alb.tracks[0];
    }
  }
  return null;
}

export async function getSaavnSongRecommendations(id, limit = 12) {
  if (!id) return [];
  try {
    const data = await callOfficialSaavn({
      __call: 'reco.getreco',
      pid: id,
      language: 'hindi',
    });
    const list = Array.isArray(data) ? data : Object.values(data || {});
    return list
      .map(normalizeSaavnSong)
      .filter((s) => s && s.id !== id)
      .slice(0, limit);
  } catch {
    return [];
  }
}

export async function getSaavnAlbumById(id) {
  if (!id) return null;
  const wrapperData = await callWrapperIfConfigured(`/albums?id=${encodeURIComponent(id)}`);
  if (wrapperData?.id || wrapperData?.name) {
    return normalizeSaavnAlbum(wrapperData);
  }
  const data = await callOfficialSaavn({ __call: 'content.getAlbumDetails', albumid: id });
  return normalizeSaavnAlbum(data);
}

export async function getSaavnPlaylistById(id) {
  if (!id) return null;
  const wrapperData = await callWrapperIfConfigured(`/playlists?id=${encodeURIComponent(id)}`);
  if (wrapperData?.id || wrapperData?.name) {
    return normalizeSaavnPlaylist(wrapperData);
  }
  const data = await callOfficialSaavn({ __call: 'playlist.getDetails', listid: id });
  return normalizeSaavnPlaylist(data);
}

export async function getSaavnArtistById(id, { page = 1 } = {}) {
  if (!id) return null;
  let artistMeta = null;
  let topSongs = [];
  let topAlbums = [];
  let singles = [];

  const wrapperArtist = await callWrapperIfConfigured(`/artists?id=${encodeURIComponent(id)}`);
  if (wrapperArtist?.name) {
    artistMeta = normalizeSaavnArtist(wrapperArtist);
  }

  const [songsWrap, albumsWrap] = await Promise.all([
    callWrapperIfConfigured(`/artists/${encodeURIComponent(id)}/songs?page=${page}`),
    callWrapperIfConfigured(`/artists/${encodeURIComponent(id)}/albums?page=${page}`),
  ]);

  if (Array.isArray(songsWrap?.results)) {
    topSongs = songsWrap.results.map(normalizeSaavnSong).filter(Boolean);
  }
  if (Array.isArray(albumsWrap?.results)) {
    topAlbums = albumsWrap.results.map(normalizeSaavnAlbum).filter(Boolean);
  }

  // Fallback / enrichment via official JioSaavn artist token or direct webapi
  if (!artistMeta || topSongs.length === 0) {
    try {
      let token = artistMeta?.token || '';
      if (!token && /^\d+$/.test(String(id))) {
        const officialRes = await callOfficialSaavn({
          __call: 'artist.getArtistPageDetails',
          artistId: id,
          n_song: 20,
          n_album: 15,
          page: page - 1,
        });
        if (officialRes && officialRes.artistId) {
          artistMeta = artistMeta || normalizeSaavnArtist(officialRes);
          topSongs = Array.isArray(officialRes.topSongs)
            ? officialRes.topSongs.map(normalizeSaavnSong).filter(Boolean)
            : topSongs;
          topAlbums = Array.isArray(officialRes.topAlbums)
            ? officialRes.topAlbums.map(normalizeSaavnAlbum).filter(Boolean)
            : topAlbums;
          singles = Array.isArray(officialRes.singles)
            ? officialRes.singles.map(normalizeSaavnSong).filter(Boolean)
            : singles;
        }
      }
      if (!artistMeta && !/^\d+$/.test(String(id))) {
        const cleanArtistQuery = decodeURIComponent(id).replace(/-/g, ' ').trim();
        const searchArtist = await searchSaavnArtists(cleanArtistQuery, { limit: 1 });
        if (searchArtist.results[0]) {
          artistMeta = searchArtist.results[0];
        }
      }
    } catch {
      // Handled below via song search fallback if needed
    }
  }

  if (artistMeta && topSongs.length === 0) {
    const fallbackSongs = await searchSaavnSongs(artistMeta.name, { page, limit: 20 });
    topSongs = fallbackSongs.results;
  }
  if (artistMeta && topAlbums.length === 0) {
    const fallbackAlbums = await searchSaavnAlbums(artistMeta.name, { page, limit: 12 });
    topAlbums = fallbackAlbums.results;
  }

  if (!artistMeta) return null;

  return {
    artist: artistMeta,
    topSongs,
    topAlbums,
    singles,
    hasMoreSongs: Boolean(songsWrap ? !songsWrap.lastPage : topSongs.length >= 20),
    hasMoreAlbums: Boolean(albumsWrap ? !albumsWrap.lastPage : topAlbums.length >= 12),
  };
}

export async function getSaavnHomeModules(language = 'hindi') {
  const cleanLang = String(language || 'hindi').trim().toLowerCase();
  const safeLang = encodeURIComponent(cleanLang);

  // Official launch data + trending song chart with JioSaavn `L=<language>` cookie header
  const [launchData, trendingData] = await Promise.all([
    callOfficialSaavn({ __call: 'webapi.getLaunchData', language: safeLang }, DEFAULT_TIMEOUT_MS, cleanLang).catch(() => null),
    callOfficialSaavn(
      {
        __call: 'content.getTrending',
        entity_type: 'song',
        entity_language: safeLang,
      },
      DEFAULT_TIMEOUT_MS,
      cleanLang
    ).catch(() => null),
  ]);

  const rawTrendingList = Array.isArray(trendingData)
    ? trendingData
    : trendingData && typeof trendingData === 'object'
      ? Object.values(trendingData).filter((item) => item && typeof item === 'object' && item.id)
      : [];

  const newTrendingItems = Array.isArray(launchData?.new_trending) ? launchData.new_trending : [];
  const combinedTrendingRaw = [...rawTrendingList, ...newTrendingItems];

  const trendingSongs = [];
  const trendingAlbumIds = [];
  const trendingPlaylists = [];

  for (const item of combinedTrendingRaw) {
    const t = String(item?.type || '').toLowerCase();
    if (t === 'song' || (!t && item?.more_info?.vlink)) {
      const s = normalizeSaavnSong(item);
      if (s && !trendingSongs.some((x) => x.id === s.id)) {
        trendingSongs.push(s);
      }
    } else if (t === 'album' && item?.id) {
      if (!trendingAlbumIds.some((a) => a.id === item.id)) {
        trendingAlbumIds.push(item);
      }
    } else if (t === 'playlist' && item?.id) {
      trendingPlaylists.push(item);
    }
  }

  // Resolve primary tracks from trending singles/albums so every item in Trending Songs has a genuine song PID
  if (trendingSongs.length < 18 && trendingAlbumIds.length > 0) {
    const resolvedAlbums = await Promise.all(
      trendingAlbumIds.slice(0, 8).map((alb) => getSaavnAlbumById(alb.id).catch(() => null))
    );
    for (const alb of resolvedAlbums) {
      const firstTrack = alb?.tracks?.[0];
      if (firstTrack && !trendingSongs.some((x) => x.id === firstTrack.id)) {
        trendingSongs.push(firstTrack);
      }
    }
  }

  const matchesRequestedLang = (item) => {
    if (!item) return false;
    const itemLang = String(item.language || '').trim().toLowerCase();
    if (!itemLang) return true;
    return itemLang === cleanLang;
  };

  // Combine albums cleanly & enforce requested language when metadata indicates a different language
  const allAlbums = [
    ...(Array.isArray(launchData?.new_albums) ? launchData.new_albums : []),
    ...trendingAlbumIds,
  ]
    .map(normalizeSaavnAlbum)
    .filter(Boolean)
    .filter((a, idx, arr) => arr.findIndex((x) => x.id === a.id) === idx);
  let newAlbums = allAlbums.filter(matchesRequestedLang);

  // Fill missing track counts for New Releases albums so the cover badge always displays accurate counts
  const missingCountAlbums = newAlbums.filter((a) => !a.songCount || a.songCount <= 0).slice(0, 14);
  if (missingCountAlbums.length > 0) {
    const details = await Promise.all(
      missingCountAlbums.map((alb) => getSaavnAlbumById(alb.id).catch(() => null))
    );
    const countMap = new Map();
    missingCountAlbums.forEach((alb, idx) => {
      const det = details[idx];
      const resolvedCount = Number(det?.songCount || det?.tracks?.length || 0);
      if (resolvedCount > 0) {
        countMap.set(alb.id, resolvedCount);
      }
    });
    if (countMap.size > 0) {
      newAlbums = newAlbums.map((alb) =>
        countMap.has(alb.id) ? { ...alb, songCount: countMap.get(alb.id) } : alb
      );
    }
  }

  const allPlaylists = [
    ...(Array.isArray(launchData?.top_playlists) ? launchData.top_playlists : []),
    ...(Array.isArray(launchData?.charts) ? launchData.charts : []),
    ...trendingPlaylists,
  ]
    .map(normalizeSaavnPlaylist)
    .filter(Boolean)
    .filter((p, idx, arr) => arr.findIndex((x) => x.id === p.id) === idx);
  const playlists = allPlaylists.filter(matchesRequestedLang);

  return {
    trendingSongs: trendingSongs.filter(matchesRequestedLang).slice(0, 20),
    newAlbums: newAlbums.slice(0, 20),
    playlists: playlists.slice(0, 20),
  };
}

export async function getSaavnLatestReleaseSongs(language = 'hindi') {
  const cleanLang = String(language || 'hindi').trim().toLowerCase();
  const launchData = await callOfficialSaavn(
    { __call: 'webapi.getLaunchData', language: encodeURIComponent(cleanLang) },
    DEFAULT_TIMEOUT_MS,
    cleanLang
  ).catch(() => null);

  const matchesLang = (item) => {
    const itemLang = String(item?.language || '').trim().toLowerCase();
    return !itemLang || itemLang === cleanLang;
  };

  const songs = [];
  const albumSeeds = [];
  const rawNewAlbums = Array.isArray(launchData?.new_albums) ? launchData.new_albums : [];

  for (const item of rawNewAlbums) {
    const t = String(item?.type || '').toLowerCase();
    if (t === 'song' || (!t && item?.more_info?.vlink)) {
      const s = normalizeSaavnSong(item);
      if (s && matchesLang(s) && !songs.some((x) => x.id === s.id)) {
        songs.push(s);
      }
    } else if (t === 'album' && item?.id) {
      if (matchesLang(item) && !albumSeeds.some((a) => a.id === item.id)) {
        albumSeeds.push(item);
      }
    }
  }

  // Pull first tracks from new release albums when fewer than 10 standalone singles appeared
  if (songs.length < 10 && albumSeeds.length > 0) {
    const details = await Promise.all(
      albumSeeds.slice(0, 4).map((alb) => getSaavnAlbumById(alb.id).catch(() => null))
    );
    for (const det of details) {
      for (const tr of (det?.tracks || []).slice(0, 2)) {
        if (tr?.id && matchesLang(tr) && !songs.some((x) => x.id === tr.id)) {
          songs.push(tr);
        }
      }
    }
  }

  return songs.slice(0, 16);
}

export async function getSaavnLyrics(songId) {
  if (!songId) return null;
  try {
    const data = await callOfficialSaavn({
      __call: 'lyrics.getLyrics',
      lyrics_id: songId,
    });
    if (data && data.lyrics) {
      return {
        plainLyrics: decodeHtmlEntities(String(data.lyrics).replace(/<br\s*\/?>/gi, '\n')),
        copyright: decodeHtmlEntities(data.lyrics_copyright || ''),
        source: 'jiosaavn',
      };
    }
  } catch {
    // Lyrics unavailable on JioSaavn for this track
  }
  return null;
}
