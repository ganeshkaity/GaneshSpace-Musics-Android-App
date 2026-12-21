/**
 * @file app/lib/music/matchers.js
 * Text sanitization, cross-provider track matching (ISRC + normalized title/artist/album/duration),
 * and safe artwork selection between JioSaavn and Apple iTunes without mismatching unrelated songs.
 */

const HTML_ENTITIES = {
  '&quot;': '"',
  '&#034;': '"',
  '&apos;': "'",
  '&#039;': "'",
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&nbsp;': ' ',
};

export function decodeHtmlEntities(input) {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(/&quot;|&#034;|&apos;|&#039;|&amp;|&lt;|&gt;|&nbsp;/g, (m) => HTML_ENTITIES[m] || m)
    .replace(/&#(\d+);/g, (_, code) => {
      const num = Number(code);
      return Number.isFinite(num) ? String.fromCharCode(num) : _;
    })
    .trim();
}

/**
 * Strip featured annotations, "(From ...)", "[Remix]", punctuation for clean matching.
 */
export function normalizeTextForMatch(str) {
  return decodeHtmlEntities(str || '')
    .toLowerCase()
    .replace(/\((from|feat\.?|ft\.?|ost|soundtrack|version|remix|reprise|lofi|unplugged)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/feat\.?|ft\.?/gi, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(str) {
  const norm = normalizeTextForMatch(str);
  return norm ? norm.split(' ').filter(Boolean) : [];
}

export function tokenSimilarity(a, b) {
  const tA = new Set(tokenize(a));
  const tB = new Set(tokenize(b));
  if (tA.size === 0 || tB.size === 0) return 0;
  let intersection = 0;
  for (const tok of tA) {
    if (tB.has(tok)) intersection += 1;
  }
  const union = new Set([...tA, ...tB]).size;
  return union > 0 ? intersection / union : 0;
}

/**
 * Verify if an iTunes candidate track is genuinely the same song as a JioSaavn track
 * (or vice versa) using ISRC first, otherwise strict title + artist + album + duration checks.
 */
export function scoreTrackMatch(sourceSong, candidateSong) {
  if (!sourceSong || !candidateSong) return 0;

  // 1. Exact ISRC match is definitive
  if (
    sourceSong.isrc &&
    candidateSong.isrc &&
    sourceSong.isrc.trim().toUpperCase() === candidateSong.isrc.trim().toUpperCase()
  ) {
    return 1.0;
  }

  const normTitleA = normalizeTextForMatch(sourceSong.title);
  const normTitleB = normalizeTextForMatch(candidateSong.title);
  if (!normTitleA || !normTitleB) return 0;

  let titleScore = 0;
  if (normTitleA === normTitleB) {
    titleScore = 1.0;
  } else if (normTitleA.includes(normTitleB) || normTitleB.includes(normTitleA)) {
    titleScore = 0.85;
  } else {
    titleScore = tokenSimilarity(normTitleA, normTitleB);
  }

  // Must match title strongly before anything else counts
  if (titleScore < 0.6) return 0;

  const artistA = normalizeTextForMatch(sourceSong.primaryArtistsText);
  const artistB = normalizeTextForMatch(candidateSong.primaryArtistsText);
  let artistScore = 0;
  if (artistA && artistB) {
    if (artistA.includes(artistB) || artistB.includes(artistA)) {
      artistScore = 1.0;
    } else {
      artistScore = tokenSimilarity(artistA, artistB);
    }
  }

  // Require at least some artist alignment so covers/unrelated songs with same title never pair
  if (artistA && artistB && artistScore < 0.3) {
    return 0;
  }

  // Album similarity helps disambiguate soundtrack vs acoustic versions
  const albumA = normalizeTextForMatch(sourceSong.albumName);
  const albumB = normalizeTextForMatch(candidateSong.albumName);
  let albumScore = 0.5;
  if (albumA && albumB) {
    albumScore = albumA === albumB || albumA.includes(albumB) || albumB.includes(albumA)
      ? 1.0
      : tokenSimilarity(albumA, albumB);
  }

  // Duration tolerance when both songs have full duration (> 40s, since iTunes search returns full trackTimeMillis!)
  let durationScore = 0.7;
  const durA = Number(sourceSong.durationSec || 0);
  const durB = Number(candidateSong.durationSec || 0);
  if (durA > 40 && durB > 40) {
    const diff = Math.abs(durA - durB);
    if (diff <= 4) durationScore = 1.0;
    else if (diff <= 12) durationScore = 0.8;
    else if (diff <= 25) durationScore = 0.4;
    else return 0; // Too different in length -> likely live/mashup/different track
  }

  return Number(
    (titleScore * 0.45 + artistScore * 0.32 + albumScore * 0.13 + durationScore * 0.10).toFixed(3)
  );
}

export function findBestCrossProviderMatch(targetSong, candidates = []) {
  let best = null;
  let bestScore = 0;
  for (const cand of candidates) {
    const score = scoreTrackMatch(targetSong, cand);
    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }
  // Strict threshold >= 0.70 prevents mismatched artwork
  return bestScore >= 0.7 ? { match: best, score: bestScore } : null;
}

/**
 * Pick final artwork respecting user preference ('jiosaavn' | 'itunes') with automatic fallback.
 */
export function resolvePreferredArtwork({ jiosaavnImage, itunesImage, preferredSource = 'jiosaavn' }) {
  const cleanSaavn = typeof jiosaavnImage === 'string' && jiosaavnImage.startsWith('http') ? jiosaavnImage : '';
  const cleanItunes = typeof itunesImage === 'string' && itunesImage.startsWith('http') ? itunesImage : '';

  if (preferredSource === 'itunes') {
    if (cleanItunes) return { url: cleanItunes, source: 'itunes' };
    if (cleanSaavn) return { url: cleanSaavn, source: 'jiosaavn' };
  } else {
    if (cleanSaavn) return { url: cleanSaavn, source: 'jiosaavn' };
    if (cleanItunes) return { url: cleanItunes, source: 'itunes' };
  }
  return { url: '', source: 'fallback' };
}

export function formatDurationCompact(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatCompactCount(count) {
  const n = Number(count);
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000_000) {
    return `${(n / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  }
  if (n >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (n >= 1_000) {
    return `${(n / 1_000).toFixed(n >= 100_000 ? 0 : 1).replace(/\.0$/, '')}K`;
  }
  return String(Math.round(n));
}
