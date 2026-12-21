/**
 * @file app/lib/music/queueAlgorithm.js
 * Smart radio & next-up queue generation algorithm.
 * Builds deduplicated queues from seed track genre/language/artist,
 * user followed/selected artists, and language preferences.
 */

import { decodeHtmlEntities, normalizeTextForMatch } from './matchers';

const TRAILING_VARIANT_REGEX =
  /\s+(?:by|feat\.?|ft\.?|featuring)\s+.*$|\s+(?:(?:female|male|sad|happy|romantic|chill|slowed(?:\s*(?:\+|&|and)?\s*reverb)?|lofi|lo\s*-?\s*fi|unplugged|acoustic|reprise|remix|instrumental|karaoke|cover|live|mashup|medley|duet|solo|extended|original|remastered|new|title|full|official|lyrical|lyrics|audio|video|8d|3d|hindi|bengali|punjabi|tamil|telugu|malayalam|kannada|marathi|bhojpuri|gujarati|odia|english)(?:\s+(?:version|ver|mix|track|song|audio|video|edit|flip|reverb))?)$/i;

function foldIndianPhonetics(normTitle) {
  return String(normTitle || '')
    .toLowerCase()
    .replace(/aa/g, 'a')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/ph/g, 'f')
    .replace(/gh/g, 'g')
    .replace(/kh/g, 'k')
    .replace(/dh/g, 'd')
    .replace(/th/g, 't')
    .replace(/bh/g, 'b')
    .replace(/sh/g, 's')
    .replace(/q/g, 'k')
    .replace(/z/g, 'j')
    .replace(/w/g, 'v')
    .replace(/([a-z0-9])\1+/g, '$1')
    .replace(/\s+/g, '')
    .trim();
}

function levenshteinDistance(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i += 1) {
    const curr = [i];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j += 1) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[n];
}

function normalizedSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshteinDistance(a, b) / maxLen;
}

/**
 * Normalizes a song or title string down to its canonical base song name by stripping
 * parenthetical tags "(Female Version)", "(From ...)", "[Lofi]", dash/pipe/label suffixes,
 * and trailing version/gender/artist descriptors so re-uploads and covers match the original song.
 */
export function getNormalizedTitleKey(songOrTitle) {
  const rawInput =
    typeof songOrTitle === 'string' ? songOrTitle : String(songOrTitle?.title || '');
  const decoded = decodeHtmlEntities(rawInput).trim();
  if (!decoded) return '';

  // 1. Strip parenthetical & bracketed annotations when non-empty base title remains
  let base = decoded;
  const withoutParens = base
    .replace(/\s*[\(\[\{][^\)\]\}]{1,140}[\)\]\}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (withoutParens.replace(/[^\p{L}\p{N}]/gu, '').length >= 2) {
    base = withoutParens;
  }

  // 2. Strip dash/pipe/colon/slash suffixes ("Song - Arijit Singh", "Song | Female", "Song: Reprise")
  const dashSplit = base.split(/\s+[-–—|/~:]+\s*|\s*[-–—|]+\s+/);
  if (dashSplit.length > 1 && dashSplit[0].replace(/[^\p{L}\p{N}]/gu, '').length >= 2) {
    base = dashSplit[0].trim();
  }

  // 3. Repeatedly strip trailing version/gender/format/language qualifiers
  for (let i = 0; i < 4; i += 1) {
    const next = base.replace(TRAILING_VARIANT_REGEX, '').trim();
    if (!next || next === base || next.replace(/[^\p{L}\p{N}]/gu, '').length < 2) break;
    base = next;
  }

  // 4. If a song object includes trailing artist/album/label name directly in title, strip it
  if (typeof songOrTitle === 'object' && songOrTitle) {
    const metaNames = [
      songOrTitle.albumName,
      songOrTitle.label,
      ...(Array.isArray(songOrTitle.artists) ? songOrTitle.artists.map((a) => a?.name) : []),
    ]
      .map((v) => normalizeTextForMatch(v))
      .filter((v) => v && v.length >= 3);

    const candidateNorm = normalizeTextForMatch(base);
    for (const meta of metaNames) {
      if (
        candidateNorm.endsWith(` ${meta}`) &&
        candidateNorm.length - meta.length - 1 >= 3
      ) {
        base = candidateNorm.slice(0, candidateNorm.length - meta.length - 1).trim();
        break;
      }
    }
  }

  const finalNorm = normalizeTextForMatch(base) || normalizeTextForMatch(decoded);
  return finalNorm || decoded.toLowerCase();
}

export function getTitleMatchSignature(songOrTitle) {
  const norm = getNormalizedTitleKey(songOrTitle);
  const compact = norm.replace(/\s+/g, '');
  const phonetic = foldIndianPhonetics(norm);
  return { norm, compact, phonetic };
}

export function areTitlesSameSong(songOrTitleA, songOrTitleB) {
  const sigA = getTitleMatchSignature(songOrTitleA);
  const sigB = getTitleMatchSignature(songOrTitleB);
  if (!sigA.norm || !sigB.norm) return false;
  if (sigA.norm === sigB.norm) return true;
  if (sigA.compact.length >= 4 && sigA.compact === sigB.compact) return true;
  if (sigA.phonetic.length >= 4 && sigA.phonetic === sigB.phonetic) return true;
  if (
    Math.min(sigA.compact.length, sigB.compact.length) >= 7 &&
    (normalizedSimilarity(sigA.compact, sigB.compact) >= 0.87 ||
      normalizedSimilarity(sigA.phonetic, sigB.phonetic) >= 0.88)
  ) {
    return true;
  }
  return false;
}

export function createTitleMatcher(initialItems = []) {
  const normSet = new Set();
  const compactSet = new Set();
  const phoneticSet = new Set();
  const fuzzyPool = [];

  const hasSig = (sig) => {
    if (!sig.norm) return false;
    if (normSet.has(sig.norm)) return true;
    if (sig.compact.length >= 4 && compactSet.has(sig.compact)) return true;
    if (sig.phonetic.length >= 4 && phoneticSet.has(sig.phonetic)) return true;
    if (sig.compact.length >= 7) {
      for (const prev of fuzzyPool) {
        if (prev.compact.length < 7) continue;
        if (Math.abs(prev.compact.length - sig.compact.length) > 4) continue;
        if (
          normalizedSimilarity(prev.compact, sig.compact) >= 0.87 ||
          normalizedSimilarity(prev.phonetic, sig.phonetic) >= 0.88
        ) {
          return true;
        }
      }
    }
    return false;
  };

  const add = (item) => {
    const sig = getTitleMatchSignature(item);
    if (!sig.norm) return;
    normSet.add(sig.norm);
    if (sig.compact.length >= 4) compactSet.add(sig.compact);
    if (sig.phonetic.length >= 4) phoneticSet.add(sig.phonetic);
    if (sig.compact.length >= 7 && fuzzyPool.length < 300) {
      fuzzyPool.push(sig);
    }
  };

  for (const item of Array.isArray(initialItems) ? initialItems : []) {
    add(item);
  }

  return {
    has: (item) => hasSig(getTitleMatchSignature(item)),
    add,
  };
}

export function scoreCandidateTrack(
  candidate,
  {
    seedSong = null,
    followedArtistIds = new Set(),
    followedArtistNames = new Set(),
    preferredLanguages = [],
    sourceTag = 'search',
  } = {}
) {
  if (!candidate || !candidate.id) return -1;

  let score = 10;

  // 1. Source weight
  if (sourceTag === 'reco') score += 22;
  else if (sourceTag === 'followed_artist') score += 18;
  else if (sourceTag === 'seed_artist') score += 16;
  else if (sourceTag === 'genre') score += 14;

  // 2. Language alignment with seed track or user's preferred languages
  const candLang = String(candidate.language || '').toLowerCase();
  const seedLang = String(seedSong?.language || '').toLowerCase();
  const prefLangSet = new Set(preferredLanguages.map((l) => String(l || '').toLowerCase()));

  if (seedLang && candLang && candLang === seedLang) {
    score += 24;
  } else if (candLang && prefLangSet.has(candLang)) {
    score += 18;
  }

  // 3. Genre / album similarity
  const candGenre = String(candidate.genre || '').toLowerCase();
  const seedGenre = String(seedSong?.genre || '').toLowerCase();
  if (seedGenre && candGenre && (candGenre === seedGenre || candGenre.includes(seedGenre) || seedGenre.includes(candGenre))) {
    score += 18;
  }

  // 4. Followed / selected artist boost
  const candArtists = Array.isArray(candidate.artists) ? candidate.artists : [];
  const candArtistText = String(candidate.primaryArtistsText || '').toLowerCase();
  const matchesFollowed =
    candArtists.some(
      (a) =>
        followedArtistIds.has(String(a?.id || '')) ||
        followedArtistNames.has(String(a?.name || '').toLowerCase())
    ) ||
    Array.from(followedArtistNames).some((name) => name && candArtistText.includes(name));

  if (matchesFollowed) {
    score += 24;
  }

  // 5. Shared artist with seed song
  const seedArtistNames = new Set(
    (seedSong?.artists || [])
      .map((a) => String(a?.name || '').toLowerCase())
      .filter(Boolean)
  );
  if (
    seedArtistNames.size > 0 &&
    candArtists.some((a) => seedArtistNames.has(String(a?.name || '').toLowerCase()))
  ) {
    score += 16;
  }

  // 6. Popularity boost + mild jitter for variety
  const playCount = Number(candidate.playCount || 0);
  if (playCount > 0) {
    score += Math.min(20, Math.log10(playCount + 1) * 3.5);
  }
  score += Math.random() * 6;

  return score;
}

/**
 * Deduplicate strictly by ID & normalized title, rank by score,
 * and interleave artists so the same artist doesn't repeat back-to-back.
 */
export function rankAndDeduplicateQueueTracks(
  taggedCandidates = [],
  {
    seedSong = null,
    excludeIds = [],
    excludeTitles = [],
    followedArtists = [],
    preferredLanguages = [],
    limit = 15,
  } = {}
) {
  const seenIds = new Set(excludeIds.map((id) => String(id)));
  const blockedMatcher = createTitleMatcher(excludeTitles);

  if (seedSong?.id) seenIds.add(String(seedSong.id));
  if (seedSong?.title) {
    blockedMatcher.add(seedSong);
  }

  const followedArtistIds = new Set(followedArtists.map((a) => String(a?.id || '')).filter(Boolean));
  const followedArtistNames = new Set(
    followedArtists.map((a) => String(a?.name || '').trim().toLowerCase()).filter(Boolean)
  );

  const uniqueEntries = [];
  for (const entry of taggedCandidates) {
    const song = entry?.song || entry;
    const sourceTag = entry?.sourceTag || 'search';
    if (!song?.id) continue;

    const idStr = String(song.id);
    if (seenIds.has(idStr)) continue;
    if (blockedMatcher.has(song)) continue;

    const sc = scoreCandidateTrack(song, {
      seedSong,
      followedArtistIds,
      followedArtistNames,
      preferredLanguages,
      sourceTag,
    });

    const matchIdx = uniqueEntries.findIndex(
      (item) => String(item.song.id) === idStr || areTitlesSameSong(item.song, song)
    );
    if (matchIdx === -1) {
      uniqueEntries.push({ song, score: sc });
    } else if (sc > uniqueEntries[matchIdx].score) {
      uniqueEntries[matchIdx] = { song, score: sc };
    }
  }

  const ranked = uniqueEntries
    .sort((a, b) => b.score - a.score)
    .map((x) => x.song);

  // Artist-aware interleaving to avoid >1 consecutive song by same primary artist when alternatives exist
  const finalQueue = [];
  const pool = [...ranked];
  let lastArtist = String(seedSong?.artists?.[0]?.name || seedSong?.primaryArtistsText || '')
    .split(',')[0]
    .trim()
    .toLowerCase();

  while (pool.length > 0 && finalQueue.length < limit) {
    let pickIdx = pool.findIndex((s) => {
      const primary = String(s?.artists?.[0]?.name || s?.primaryArtistsText || '')
        .split(',')[0]
        .trim()
        .toLowerCase();
      return !lastArtist || primary !== lastArtist;
    });
    if (pickIdx === -1) pickIdx = 0;

    const [picked] = pool.splice(pickIdx, 1);
    if (!seenIds.has(String(picked.id)) && !blockedMatcher.has(picked)) {
      seenIds.add(String(picked.id));
      blockedMatcher.add(picked);
      finalQueue.push(picked);
      lastArtist = String(picked?.artists?.[0]?.name || picked?.primaryArtistsText || '')
        .split(',')[0]
        .trim()
        .toLowerCase();
    }
  }

  return finalQueue;
}

export async function fetchAlgorithmicQueue({
  seedSong,
  excludeIds = [],
  excludeTitles = [],
  followedArtists = [],
  selectedArtists = [],
  preferredLanguages = ['hindi'],
  artworkSource = 'jiosaavn',
  limit = 15,
} = {}) {
  try {
    const res = await fetch('/api/music/queue/next', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        seedSong,
        excludeIds: excludeIds.slice(-260),
        excludeTitles: excludeTitles.slice(-260),
        followedArtists: followedArtists.slice(0, 20),
        selectedArtists: selectedArtists.slice(0, 20),
        preferredLanguages: preferredLanguages.slice(0, 5),
        artworkSource,
        limit,
      }),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.tracks) ? data.tracks : [];
  } catch {
    return [];
  }
}
