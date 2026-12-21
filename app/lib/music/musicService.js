/**
 * @file app/lib/music/musicService.js
 * Centralized Music Service Layer orchestrating JioSaavn (primary) + Apple iTunes (secondary)
 * + LRCLIB (lyrics), strict cross-provider matching, user-preferred artwork resolution,
 * TTL caching, and graceful degradation when any provider is unavailable.
 */

import { withCache } from './cache';
import {
  normalizeTextForMatch,
  resolvePreferredArtwork,
  tokenSimilarity,
} from './matchers';
import {
  createTitleMatcher,
  getNormalizedTitleKey,
  rankAndDeduplicateQueueTracks,
} from './queueAlgorithm';
import {
  checkJioSaavnAvailability,
  getSaavnAlbumById,
  getSaavnArtistById,
  getSaavnHomeModules,
  getSaavnLatestReleaseSongs,
  getSaavnPlaylistById,
  getSaavnSongById,
  getSaavnSongRecommendations,
  searchSaavnAlbums,
  searchSaavnArtists,
  searchSaavnPlaylists,
  searchSaavnSongs,
} from './providers/jiosaavn';
import {
  checkItunesAvailability,
  findVerifiedItunesMatch,
  getItunesAlbumById,
  getItunesArtistById,
  getItunesSongById,
  searchItunesAlbums,
  searchItunesArtists,
  searchItunesSongs,
} from './providers/itunes';
import { resolveLyrics } from './providers/lyrics';
import {
  LANGUAGE_ARTIST_QUERIES,
  MOOD_DISCOVERY_ITEMS,
  POPULAR_INDIAN_ARTISTS_QUERIES,
  SUPPORTED_LANGUAGES,
} from '../../types/music';

/**
 * Enrich a song with verified Apple iTunes match (high-res artwork & eligible 30s preview).
 * Never pairs mismatched artwork: strictly guarded by `findVerifiedItunesMatch`.
 */
export async function enrichSongWithArtworkAndPreview(song, artworkSource = 'jiosaavn', { deepEnrich = false } = {}) {
  if (!song) return null;

  // Avoid extra external lookups unless iTunes artwork was selected OR deep enrichment is requested
  // (e.g., song details page or playback resolution).
  const needsItunesLookup =
    deepEnrich ||
    artworkSource === 'itunes' ||
    !song.image ||
    (!song.streamUrl && !song.itunesPreviewUrl);

  if (!needsItunesLookup || song.provider === 'itunes') {
    const resolved = resolvePreferredArtwork({
      jiosaavnImage: song.provider === 'jiosaavn' ? song.image : '',
      itunesImage: song.provider === 'itunes' ? song.image : '',
      preferredSource: artworkSource,
    });
    return {
      ...song,
      image: resolved.url || song.image || '',
      artwork: {
        ...(song.artwork || {}),
        source: resolved.source,
        large: resolved.url || song.image || '',
      },
    };
  }

  const itunesMatch = await findVerifiedItunesMatch(song).catch(() => null);
  const resolved = resolvePreferredArtwork({
    jiosaavnImage: song.image,
    itunesImage: itunesMatch?.image || '',
    preferredSource: artworkSource,
  });

  const resolvedStream = song.streamUrl || itunesMatch?.itunesPreviewUrl || '';
  const isPreviewOnly = !song.streamUrl
    ? Boolean(itunesMatch?.itunesPreviewUrl)
    : Boolean(song.isPreviewOnly);

  return {
    ...song,
    isrc: song.isrc || itunesMatch?.isrc,
    image: resolved.url || song.image || '',
    artwork: {
      small: (resolved.source === 'itunes' ? itunesMatch?.artwork?.small : song.artwork?.small) || resolved.url || '',
      medium: (resolved.source === 'itunes' ? itunesMatch?.artwork?.medium : song.artwork?.medium) || resolved.url || '',
      large: resolved.url || song.image || '',
      source: resolved.source,
    },
    itunesPreviewUrl: itunesMatch?.itunesPreviewUrl || song.itunesPreviewUrl || '',
    itunesTrackId: itunesMatch?.itunesTrackId || song.itunesTrackId,
    itunesTrackViewUrl: itunesMatch?.itunesTrackViewUrl || song.itunesTrackViewUrl,
    streamUrl: resolvedStream,
    isPreviewOnly,
    genre: song.genre || itunesMatch?.genre || '',
  };
}

export async function enrichSongsList(songs = [], artworkSource = 'jiosaavn', { concurrency = 6, maxEnrich = 20 } = {}) {
  if (!Array.isArray(songs) || songs.length === 0) return [];
  if (artworkSource !== 'itunes') {
    // Only enrich items missing image or stream when using JioSaavn artwork to keep home fast
    const out = [...songs];
    const indicesToEnrich = out
      .map((s, idx) => (!s.image || !s.streamUrl ? idx : -1))
      .filter((idx) => idx !== -1)
      .slice(0, maxEnrich);

    for (let i = 0; i < indicesToEnrich.length; i += concurrency) {
      const slice = indicesToEnrich.slice(i, i + concurrency);
      const enriched = await Promise.all(
        slice.map((idx) => enrichSongWithArtworkAndPreview(out[idx], artworkSource, { deepEnrich: true }))
      );
      slice.forEach((idx, pos) => {
        if (enriched[pos]) out[idx] = enriched[pos];
      });
    }
    return out;
  }

  // User explicitly selected Apple iTunes artwork: enrich visible slice safely in parallel batches
  const out = [...songs];
  const limit = Math.min(out.length, maxEnrich);
  for (let i = 0; i < limit; i += concurrency) {
    const chunk = out.slice(i, i + concurrency);
    const enriched = await Promise.all(
      chunk.map((s) => enrichSongWithArtworkAndPreview(s, 'itunes', { deepEnrich: true }))
    );
    enriched.forEach((item, offset) => {
      if (item) out[i + offset] = item;
    });
  }
  return out;
}

export async function getProvidersStatus() {
  const [jiosaavn, itunes] = await Promise.all([
    checkJioSaavnAvailability(),
    checkItunesAvailability(),
  ]);
  return {
    jiosaavn,
    itunes,
    checkedAt: new Date().toISOString(),
  };
}

export async function getPopularIndianArtists() {
  return withCache('music:popular_artists:v2', 12 * 60 * 60 * 1000, async () => {
    const results = await Promise.all(
      POPULAR_INDIAN_ARTISTS_QUERIES.slice(0, 20).map(async (name) => {
        try {
          const res = await searchSaavnArtists(name, { page: 1, limit: 2 });
          const exact = res.results.find(
            (a) => a.name.toLowerCase() === name.toLowerCase()
          );
          return exact || res.results[0] || null;
        } catch {
          return null;
        }
      })
    );
    const dedup = [];
    const seen = new Set();
    for (const a of results) {
      if (a?.id && !seen.has(a.id)) {
        seen.add(a.id);
        dedup.push(a);
      }
    }
    return dedup;
  });
}

export async function getTopArtistsForPreferences({ languages = ['hindi'], limit = 20 } = {}) {
  const safeLangs = (Array.isArray(languages) ? languages : [languages])
    .map((l) => String(l || 'hindi').toLowerCase().trim())
    .filter(Boolean);
  const key = `music:pref_top_artists:${safeLangs.join(',') || 'hindi'}:${limit}`;

  return withCache(key, 6 * 60 * 60 * 1000, async () => {
    const queryNames = [];
    const seenNames = new Set();
    const pushName = (n) => {
      const k = String(n || '').trim().toLowerCase();
      if (k && !seenNames.has(k)) {
        seenNames.add(k);
        queryNames.push(n.trim());
      }
    };

    safeLangs.forEach((lang) => {
      const list = LANGUAGE_ARTIST_QUERIES[lang];
      if (Array.isArray(list)) list.forEach(pushName);
    });
    POPULAR_INDIAN_ARTISTS_QUERIES.forEach(pushName);

    const candidates = queryNames.slice(0, limit + 6);
    const resolved = await Promise.all(
      candidates.map(async (name) => {
        try {
          const res = await searchSaavnArtists(name, { page: 1, limit: 2 });
          const exact = res.results.find((a) => a.name.toLowerCase() === name.toLowerCase());
          if (exact) return exact;
          if (res.results[0]) return res.results[0];
          const itunesRes = await searchItunesArtists(name, { limit: 1 }).catch(() => []);
          return itunesRes[0] || null;
        } catch {
          return null;
        }
      })
    );

    const out = [];
    const seenIds = new Set();
    for (const a of resolved) {
      if (a?.id && !seenIds.has(String(a.id))) {
        seenIds.add(String(a.id));
        out.push(a);
        if (out.length >= limit) break;
      }
    }
    return out;
  });
}

export async function getMusicHomeFeed({ language = 'hindi', artworkSource = 'jiosaavn' } = {}) {
  const safeLang = (language || 'hindi').toLowerCase().trim();
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';

  return withCache(`music:home:v3:${safeLang}:${safeArt}`, 5 * 60 * 1000, async () => {
    const langSeedArtists = LANGUAGE_ARTIST_QUERIES[safeLang] || [];
    const [providers, saavnModules, popularArtists] = await Promise.all([
      getProvidersStatus(),
      getSaavnHomeModules(safeLang).catch(() => null),
      getPopularIndianArtists().catch(() => []),
    ]);

    let trendingSongs = [...(saavnModules?.trendingSongs || [])];
    let newAlbums = [...(saavnModules?.newAlbums || [])];
    let playlists = [...(saavnModules?.playlists || [])];

    const isMatchingLang = (item) => {
      const itemLang = String(item?.language || '').trim().toLowerCase();
      return !itemLang || itemLang === safeLang;
    };

    // Language-specific enrichment for songs, albums & playlists
    if (trendingSongs.length < 18) {
      const songQuery = langSeedArtists[0]
        ? `${langSeedArtists[0]} ${safeLang}`
        : `top ${safeLang} songs`;
      const [langSearch1, langSearch2] = await Promise.all([
        searchSaavnSongs(`${safeLang} trending songs`, { limit: 20 }).catch(() => ({ results: [] })),
        searchSaavnSongs(songQuery, { limit: 20 }).catch(() => ({ results: [] })),
      ]);
      for (const s of [...(langSearch1.results || []), ...(langSearch2.results || [])]) {
        if (s?.id && isMatchingLang(s) && !trendingSongs.some((t) => t.id === s.id)) {
          trendingSongs.push(s);
        }
      }
      // If language strict filter left few results (e.g. international language on JioSaavn), use artist-seeded or iTunes fallback
      if (trendingSongs.length < 10) {
        const itunesSongs = await searchItunesSongs(
          langSeedArtists.length ? `${langSeedArtists[0]} ${safeLang}` : `top ${safeLang} hits`,
          { limit: 20 }
        ).catch(() => []);
        for (const s of itunesSongs || []) {
          if (s?.id && !trendingSongs.some((t) => t.id === s.id)) {
            trendingSongs.push(s);
          }
        }
      }
    }

    if (newAlbums.length < 18) {
      const albSearch = await searchSaavnAlbums(`new ${safeLang} songs`, { limit: 20 }).catch(() => ({ results: [] }));
      for (const a of albSearch.results || []) {
        if (a?.id && isMatchingLang(a) && !newAlbums.some((x) => x.id === a.id)) {
          newAlbums.push(a);
        }
      }
      if (newAlbums.length < 8) {
        const itunesAlbs = await searchItunesAlbums(
          langSeedArtists.length ? `${langSeedArtists[0]} ${safeLang}` : `${safeLang} hits`,
          { limit: 16 }
        ).catch(() => []);
        for (const a of itunesAlbs || []) {
          if (a?.id && !newAlbums.some((x) => x.id === a.id)) {
            newAlbums.push(a);
          }
        }
      }
    }

    if (playlists.length < 18) {
      const plSearch = await searchSaavnPlaylists(`top ${safeLang} hits`, { limit: 20 }).catch(() => ({ results: [] }));
      for (const p of plSearch.results || []) {
        if (p?.id && isMatchingLang(p) && !playlists.some((x) => x.id === p.id)) {
          playlists.push(p);
        }
      }
    }

    // Complete fallback to iTunes if JioSaavn completely failed
    let fallbackUsed = false;
    if (trendingSongs.length === 0 && newAlbums.length === 0) {
      fallbackUsed = true;
      const [itunesSongs, itunesAlbums] = await Promise.all([
        searchItunesSongs(`${safeLang} top hits`, { limit: 20 }),
        searchItunesAlbums(`${safeLang} hits`, { limit: 16 }),
      ]);
      trendingSongs = itunesSongs;
      newAlbums = itunesAlbums;
    }

    const enrichedTrending = await enrichSongsList(trendingSongs.slice(0, 20), safeArt, { maxEnrich: 20 });

    return {
      language: safeLang,
      artworkSource: safeArt,
      providers,
      fallbackUsed,
      trendingSongs: enrichedTrending,
      newReleases: newAlbums.slice(0, 20),
      recommendedPlaylists: playlists.slice(0, 20),
      popularArtists,
      moods: MOOD_DISCOVERY_ITEMS,
    };
  });
}

export async function searchMusicCatalog({
  query,
  type = 'all',
  language = '',
  page = 1,
  limit = 20,
  artworkSource = 'jiosaavn',
} = {}) {
  const cleanQuery = (query || '').trim();
  if (!cleanQuery) {
    return {
      songs: [],
      albums: [],
      artists: [],
      playlists: [],
      totals: { songs: 0, albums: 0, artists: 0, playlists: 0 },
    };
  }

  const effectiveQuery = language && language !== 'all' ? `${cleanQuery} ${language}` : cleanQuery;
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  const key = `music:search:${type}:${effectiveQuery.toLowerCase()}:p${page}:l${limit}:${safeArt}`;

  return withCache(key, 3 * 60 * 1000, async () => {
    const fetchSongs = type === 'all' || type === 'songs';
    const fetchAlbums = type === 'all' || type === 'albums';
    const fetchArtists = type === 'all' || type === 'artists';
    const fetchPlaylists = type === 'all' || type === 'playlists';

    const [songsRes, albumsRes, artistsRes, playlistsRes] = await Promise.all([
      fetchSongs ? searchSaavnSongs(effectiveQuery, { page, limit }).catch(() => ({ results: [], total: 0 })) : { results: [], total: 0 },
      fetchAlbums ? searchSaavnAlbums(effectiveQuery, { page, limit: Math.min(limit, 15) }).catch(() => ({ results: [], total: 0 })) : { results: [], total: 0 },
      fetchArtists ? searchSaavnArtists(cleanQuery, { page, limit: Math.min(limit, 12) }).catch(() => ({ results: [], total: 0 })) : { results: [], total: 0 },
      fetchPlaylists ? searchSaavnPlaylists(effectiveQuery, { page, limit: Math.min(limit, 12) }).catch(() => ({ results: [], total: 0 })) : { results: [], total: 0 },
    ]);

    let songs = songsRes.results || [];
    let albums = albumsRes.results || [];
    let artists = artistsRes.results || [];
    const playlists = playlistsRes.results || [];

    // Secondary iTunes fallback if JioSaavn yielded nothing
    if (fetchSongs && songs.length === 0) {
      songs = await searchItunesSongs(effectiveQuery, { limit });
    }
    if (fetchAlbums && albums.length === 0) {
      albums = await searchItunesAlbums(effectiveQuery, { limit: Math.min(limit, 15) });
    }
    if (fetchArtists && artists.length === 0) {
      artists = await searchItunesArtists(cleanQuery, { limit: 10 });
    }

    const enrichedSongs = await enrichSongsList(songs, safeArt, { maxEnrich: Math.min(songs.length, 16) });
    const bestMatches = page === 1
      ? rankBestSearchMatches(cleanQuery, {
          songs: enrichedSongs,
          artists,
          albums,
          playlists,
        }).slice(0, 5)
      : [];

    return {
      query: cleanQuery,
      bestMatches,
      songs: enrichedSongs,
      albums,
      artists,
      playlists,
      totals: {
        songs: songsRes.total || enrichedSongs.length,
        albums: albumsRes.total || albums.length,
        artists: artistsRes.total || artists.length,
        playlists: playlistsRes.total || playlists.length,
      },
    };
  });
}

function rankBestSearchMatches(queryText, { songs = [], artists = [], albums = [], playlists = [] }) {
  const qNorm = normalizeTextForMatch(queryText);
  const rawLower = String(queryText || '').trim().toLowerCase();
  if (!qNorm && !rawLower) return [];

  const scoreItem = (item, kind, idx) => {
    const rawName = String(item?.title || item?.name || '').trim();
    const rawLowerName = rawName.toLowerCase();
    const normName = normalizeTextForMatch(rawName);
    const normSub = normalizeTextForMatch(item?.primaryArtistsText || item?.subtitle || '');

    let matchTier = 1;
    let textScore = 0;

    if (rawLowerName === rawLower || (qNorm && normName === qNorm)) {
      matchTier = 5; // Exact match
      textScore = 100;
    } else if (rawLowerName.startsWith(rawLower) || (qNorm && normName.startsWith(qNorm))) {
      matchTier = 4; // Prefix match
      textScore = 82;
    } else if (rawLowerName.includes(rawLower) || (qNorm && normName.includes(qNorm))) {
      matchTier = 3; // Substring match
      textScore = 66;
    } else if (qNorm && (normSub === qNorm || normSub.includes(qNorm))) {
      matchTier = 2; // Artist / subtitle match
      textScore = 52;
    } else {
      matchTier = 1;
      textScore = Math.round(tokenSimilarity(qNorm, normName) * 45);
    }

    const playCount = Number(item?.playCount || 0);
    const followerCount = Number(item?.followerCount || 0);
    const songCount = Number(item?.songCount || 0);
    const popularityMetric =
      kind === 'song'
        ? playCount
        : kind === 'artist'
          ? followerCount + (item?.isVerified ? 500000 : 0) + (idx === 0 ? 50000 : 0)
          : kind === 'playlist'
            ? followerCount || songCount * 5000
            : playCount || songCount * 3000;

    // Combine exactness tier with log-scaled popularity & position fallback
    const popBoost = popularityMetric > 0 ? Math.log10(popularityMetric + 1) * 7 : 0;
    const positionBonus = Math.max(0, 10 - idx) * 0.6;
    const totalScore = textScore + popBoost + positionBonus;

    return {
      kind,
      item,
      matchTier,
      popularityMetric,
      totalScore,
    };
  };

  const candidates = [
    ...artists.slice(0, 6).map((a, i) => scoreItem(a, 'artist', i)),
    ...songs.slice(0, 12).map((s, i) => scoreItem(s, 'song', i)),
    ...albums.slice(0, 6).map((alb, i) => scoreItem(alb, 'album', i)),
    ...playlists.slice(0, 6).map((pl, i) => scoreItem(pl, 'playlist', i)),
  ];

  // If multiple exact matches exist (same matchTier), highest playCount/popularity wins!
  candidates.sort((a, b) => {
    if (b.matchTier !== a.matchTier) return b.matchTier - a.matchTier;
    if (b.popularityMetric !== a.popularityMetric) return b.popularityMetric - a.popularityMetric;
    return b.totalScore - a.totalScore;
  });

  // Deduplicate by kind+id
  const seen = new Set();
  const top = [];
  for (const c of candidates) {
    const k = `${c.kind}:${c.item?.id}`;
    if (!seen.has(k) && c.item?.id) {
      seen.add(k);
      top.push({ kind: c.kind, ...c.item });
      if (top.length >= 5) break;
    }
  }
  return top;
}

export async function getSongDetails(id, { artworkSource = 'jiosaavn' } = {}) {
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  return withCache(`music:song:${id}:${safeArt}`, 10 * 60 * 1000, async () => {
    let song = null;
    if (String(id).startsWith('itunes_')) {
      song = await getItunesSongById(id);
    } else {
      song = await getSaavnSongById(id).catch(() => null);
    }

    if (!song) return null;

    const firstArtist =
      song.artists?.[0]?.name ||
      String(song.primaryArtistsText || '').split(',')[0]?.trim() ||
      '';
    const songLang = (song.language || 'hindi').toLowerCase();
    const playlistQuery = [firstArtist, songLang].filter(Boolean).join(' ') || `top ${songLang} hits`;

    const [enrichedSong, recommendations, primaryPlRes] = await Promise.all([
      enrichSongWithArtworkAndPreview(song, safeArt, { deepEnrich: true }),
      String(id).startsWith('itunes_')
        ? searchItunesSongs(song.primaryArtistsText || song.title, { limit: 14 })
        : getSaavnSongRecommendations(song.id, 14),
      searchSaavnPlaylists(playlistQuery, { limit: 14 }).catch(() => ({ results: [] })),
    ]);

    let relatedPlaylists = primaryPlRes?.results || [];
    if (relatedPlaylists.length < 4) {
      const fallbackPlRes = await searchSaavnPlaylists(`top ${songLang} hits`, { limit: 14 }).catch(
        () => ({ results: [] })
      );
      const seenPl = new Set(relatedPlaylists.map((p) => p.id));
      for (const p of fallbackPlRes?.results || []) {
        if (p?.id && !seenPl.has(p.id)) {
          seenPl.add(p.id);
          relatedPlaylists.push(p);
        }
      }
    }

    let related = await enrichSongsList(
      recommendations.filter((r) => r.id !== song.id).slice(0, 14),
      safeArt,
      { maxEnrich: 14 }
    );

    if (related.length === 0 && firstArtist) {
      const artistSongs = await searchSaavnSongs(firstArtist, { limit: 14 }).catch(() => ({ results: [] }));
      related = await enrichSongsList(
        (artistSongs.results || []).filter((r) => r.id !== song.id).slice(0, 14),
        safeArt,
        { maxEnrich: 14 }
      );
    }

    return {
      song: enrichedSong,
      relatedSongs: related,
      relatedPlaylists: relatedPlaylists.slice(0, 14),
    };
  });
}

export async function getAlbumDetails(id, { artworkSource = 'jiosaavn' } = {}) {
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  return withCache(`music:album:${id}:${safeArt}`, 10 * 60 * 1000, async () => {
    const album = String(id).startsWith('itunes_alb_')
      ? await getItunesAlbumById(id)
      : await getSaavnAlbumById(id).catch(() => null);

    if (!album) return null;

    const enrichedTracks = await enrichSongsList(album.tracks || [], safeArt, {
      maxEnrich: Math.min((album.tracks || []).length, 25),
    });

    const totalDurationSec = enrichedTracks.reduce((acc, t) => acc + (Number(t.durationSec) || 0), 0);

    let albumImage = album.image;
    if (safeArt === 'itunes' && enrichedTracks[0]?.image) {
      albumImage = enrichedTracks[0].image;
    }

    return {
      ...album,
      image: albumImage,
      tracks: enrichedTracks,
      totalDurationSec,
    };
  });
}

function dedupeSongsByNormalizedTitle(songs = []) {
  const byTitle = new Map();
  const seenIds = new Set();

  for (const s of songs) {
    if (!s?.id || seenIds.has(String(s.id))) continue;
    seenIds.add(String(s.id));

    const normTitle = normalizeTextForMatch(s.title) || String(s.title || '').trim().toLowerCase();
    if (!normTitle) continue;

    const existing = byTitle.get(normTitle);
    if (!existing) {
      byTitle.set(normTitle, s);
    } else if (Number(s.playCount || 0) > Number(existing.playCount || 0)) {
      byTitle.set(normTitle, s);
    }
  }

  return Array.from(byTitle.values());
}

export async function getArtistDetails(id, { page = 1, artworkSource = 'jiosaavn' } = {}) {
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  return withCache(`music:artist:${id}:p${page}:${safeArt}`, 10 * 60 * 1000, async () => {
    const profile = String(id).startsWith('itunes_art_')
      ? await getItunesArtistById(id)
      : await getSaavnArtistById(id, { page }).catch(() => null);

    if (!profile) return null;

    const uniqueTopSongs = dedupeSongsByNormalizedTitle(profile.topSongs || []);

    const [enrichedTopSongs, relatedArtists] = await Promise.all([
      enrichSongsList(uniqueTopSongs.slice(0, 20), safeArt, { maxEnrich: 20 }),
      searchSaavnArtists(profile.artist?.dominantLanguage || 'indian singers', { limit: 8 })
        .then((r) => (r.results || []).filter((a) => a.id !== profile.artist.id).slice(0, 8))
        .catch(() => []),
    ]);

    return {
      ...profile,
      topSongs: enrichedTopSongs,
      relatedArtists,
    };
  });
}

export async function getPlaylistDetails(id, { artworkSource = 'jiosaavn' } = {}) {
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  return withCache(`music:playlist:${id}:${safeArt}`, 5 * 60 * 1000, async () => {
    const playlist = await getSaavnPlaylistById(id).catch(() => null);
    if (!playlist) return null;
    const enrichedTracks = await enrichSongsList(playlist.tracks || [], safeArt, {
      maxEnrich: Math.min((playlist.tracks || []).length, 30),
    });

    const existingTrackIds = new Set(enrichedTracks.map((t) => String(t.id)));
    const seedTrack = enrichedTracks[0] || null;
    const seedLang = (playlist.language || seedTrack?.language || 'hindi').toLowerCase();
    const seedArtist =
      seedTrack?.artists?.[0]?.name ||
      String(seedTrack?.primaryArtistsText || '').split(',')[0]?.trim() ||
      '';
    const plSearchQuery =
      [seedArtist || playlist.title?.split(' ').slice(0, 2).join(' '), seedLang]
        .filter(Boolean)
        .join(' ') || `top ${seedLang} hits`;

    const [recoSongsRaw, searchSongsRes, plSearchRes] = await Promise.all([
      seedTrack?.id && !String(seedTrack.id).startsWith('itunes_')
        ? getSaavnSongRecommendations(seedTrack.id, 16).catch(() => [])
        : Promise.resolve([]),
      searchSaavnSongs(seedArtist ? `${seedArtist} ${seedLang}` : `${seedLang} hits`, {
        limit: 16,
      }).catch(() => ({ results: [] })),
      searchSaavnPlaylists(plSearchQuery, { limit: 15 }).catch(() => ({ results: [] })),
    ]);

    const mergedSongsRaw = [];
    const seenSongIds = new Set(existingTrackIds);
    for (const s of [...(recoSongsRaw || []), ...(searchSongsRes?.results || [])]) {
      if (s?.id && !seenSongIds.has(String(s.id))) {
        seenSongIds.add(String(s.id));
        mergedSongsRaw.push(s);
        if (mergedSongsRaw.length >= 16) break;
      }
    }

    let relatedPlaylists = (plSearchRes?.results || []).filter(
      (p) => p?.id && String(p.id) !== String(playlist.id)
    );
    if (relatedPlaylists.length < 6) {
      const fallbackPls = await searchSaavnPlaylists(`top ${seedLang} hits`, { limit: 15 }).catch(
        () => ({ results: [] })
      );
      const seenPlIds = new Set([String(playlist.id), ...relatedPlaylists.map((p) => String(p.id))]);
      for (const p of fallbackPls?.results || []) {
        if (p?.id && !seenPlIds.has(String(p.id))) {
          seenPlIds.add(String(p.id));
          relatedPlaylists.push(p);
        }
      }
    }

    const relatedSongs = await enrichSongsList(mergedSongsRaw, safeArt, {
      maxEnrich: Math.min(mergedSongsRaw.length, 16),
    });

    return {
      ...playlist,
      tracks: enrichedTracks,
      relatedSongs,
      relatedPlaylists: relatedPlaylists.slice(0, 14),
    };
  });
}

export async function getMoodDiscoveryFeed(moodId, { language = 'hindi', artworkSource = 'jiosaavn' } = {}) {
  const mood = MOOD_DISCOVERY_ITEMS.find((m) => m.id === moodId) || MOOD_DISCOVERY_ITEMS[0];
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  const cleanLang = (language || 'hindi').trim().toLowerCase();

  return withCache(`music:mood:v2:${mood.id}:${cleanLang}:${safeArt}`, 10 * 60 * 1000, async () => {
    const keywordList = Array.isArray(mood.playlistKeywords) && mood.playlistKeywords.length > 0
      ? mood.playlistKeywords
      : [mood.query || mood.label];

    const playlistQueries = [];
    for (const kw of keywordList.slice(0, 3)) {
      if (cleanLang && cleanLang !== 'all') {
        playlistQueries.push(`${cleanLang} ${kw}`);
      } else {
        playlistQueries.push(kw);
      }
    }
    if (cleanLang && cleanLang !== 'all') {
      playlistQueries.push(`${keywordList[0]}`);
    }

    const playlistBatches = await Promise.all(
      playlistQueries.map((pq) =>
        searchSaavnPlaylists(pq, { limit: 8 }).catch(() => ({ results: [] }))
      )
    );

    // Deduplicate playlists and prioritize language match + higher song counts
    const playlistMap = new Map();
    playlistBatches.forEach((batch, batchIdx) => {
      for (const pl of batch?.results || []) {
        if (!pl?.id || playlistMap.has(String(pl.id))) continue;
        const plLang = String(pl.language || '').toLowerCase();
        const plTitle = String(pl.title || '').toLowerCase();
        const langScore =
          cleanLang !== 'all' && (plLang === cleanLang || plTitle.includes(cleanLang)) ? 50 : 0;
        const queryOrderBoost = Math.max(0, 20 - batchIdx * 5);
        const countScore = Math.min(25, Number(pl.songCount || 0) / 2);
        playlistMap.set(String(pl.id), {
          ...pl,
          _score: langScore + queryOrderBoost + countScore,
        });
      }
    });

    const rankedPlaylists = Array.from(playlistMap.values()).sort((a, b) => b._score - a._score);
    const curatedPlaylists = rankedPlaylists.slice(0, 12).map(({ _score, ...rest }) => rest);

    // Extract genuine mood/genre tracks from top curated playlists (not song-title search!)
    const detailResults = await Promise.all(
      curatedPlaylists.slice(0, 3).map((pl) => getSaavnPlaylistById(pl.id).catch(() => null))
    );

    const perPlaylistTracks = detailResults
      .map((detail) => (Array.isArray(detail?.tracks) ? detail.tracks : []))
      .filter((arr) => arr.length > 0);

    // Interleave across curated playlists so results showcase varied artists & moods
    const rawTracks = [];
    const seenIds = new Set();
    const seenTitles = new Set();
    const maxLen = Math.max(0, ...perPlaylistTracks.map((arr) => arr.length));

    for (let i = 0; i < maxLen && rawTracks.length < 36; i++) {
      for (let p = 0; p < perPlaylistTracks.length && rawTracks.length < 36; p++) {
        const song = perPlaylistTracks[p][i];
        if (!song?.id) continue;
        const sid = String(song.id);
        const normTitle = normalizeTextForMatch(song.title || '');
        if (seenIds.has(sid) || (normTitle && seenTitles.has(normTitle))) continue;
        seenIds.add(sid);
        if (normTitle) seenTitles.add(normTitle);
        rawTracks.push(song);
      }
    }

    // Prefer songs in requested language when enough tracks exist
    let orderedTracks = rawTracks;
    if (cleanLang && cleanLang !== 'all') {
      const exactLangTracks = rawTracks.filter(
        (s) => !s.language || String(s.language).toLowerCase() === cleanLang
      );
      const otherLangTracks = rawTracks.filter(
        (s) => s.language && String(s.language).toLowerCase() !== cleanLang
      );
      orderedTracks = exactLangTracks.length >= 10
        ? [...exactLangTracks, ...otherLangTracks.slice(0, Math.max(0, 20 - exactLangTracks.length))]
        : rawTracks;
    }

    // Supplement via song recommendations from top mood track if playlist tracks are sparse
    if (orderedTracks.length < 15 && orderedTracks[0]?.id) {
      const recos = await getSaavnSongRecommendations(orderedTracks[0].id, 20).catch(() => []);
      for (const song of recos || []) {
        if (!song?.id) continue;
        const sid = String(song.id);
        const normTitle = normalizeTextForMatch(song.title || '');
        if (seenIds.has(sid) || (normTitle && seenTitles.has(normTitle))) continue;
        seenIds.add(sid);
        if (normTitle) seenTitles.add(normTitle);
        orderedTracks.push(song);
        if (orderedTracks.length >= 25) break;
      }
    }

    // Final fallback for international or rare languages where JioSaavn playlists are sparse
    if (orderedTracks.length < 12) {
      const itunesTerm = cleanLang !== 'all'
        ? `${mood.itunesQuery || mood.query || mood.label} ${cleanLang}`
        : mood.itunesQuery || mood.query || mood.label;
      const itunesSongs = await searchItunesSongs(itunesTerm, { limit: 20 }).catch(() => []);
      for (const song of itunesSongs || []) {
        if (!song?.id) continue;
        const sid = String(song.id);
        const normTitle = normalizeTextForMatch(song.title || '');
        if (seenIds.has(sid) || (normTitle && seenTitles.has(normTitle))) continue;
        seenIds.add(sid);
        if (normTitle) seenTitles.add(normTitle);
        orderedTracks.push(song);
        if (orderedTracks.length >= 24) break;
      }
    }

    const enrichedSongs = await enrichSongsList(orderedTracks.slice(0, 24), safeArt, { maxEnrich: 24 });
    return {
      mood,
      songs: enrichedSongs,
      playlists: curatedPlaylists,
    };
  });
}

export async function getYouMayLikeFeed({
  artists = [],
  language = 'hindi',
  page = 1,
  limit = 12,
  artworkSource = 'jiosaavn',
  excludeIds = [],
  excludeTitles = [],
} = {}) {
  const safeLang = (language || 'hindi').toLowerCase().trim();
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  const safePage = Math.max(1, Number(page || 1));
  const safeLimit = Math.min(24, Math.max(6, Number(limit || 12)));
  const poolFetchLimit = Math.min(48, Math.max(28, safeLimit * 3));

  let artistPool = Array.isArray(artists)
    ? artists.filter((a) => a && (a.id || a.name))
    : [];

  // Deduplicate user's selected/followed artists
  const uniqueUserArtists = [];
  const seenArtists = new Set();
  for (const a of artistPool) {
    const key = String(a.id || a.name).toLowerCase();
    if (!seenArtists.has(key)) {
      seenArtists.add(key);
      uniqueUserArtists.push({
        id: String(a.id || ''),
        name: String(a.name || ''),
        dominantLanguage: String(a.dominantLanguage || '').toLowerCase(),
      });
    }
  }

  const userSig = uniqueUserArtists.map((a) => `${a.id}:${a.name}`).join('|').slice(0, 120);
  const cacheKey = `music:you_may_like:v4:${safeLang}:${userSig}:p${safePage}:l${poolFetchLimit}:${safeArt}`;

  const poolResult = await withCache(cacheKey, 4 * 60 * 1000, async () => {
    // Prioritize user artists matching requested language, then pull top artists for that language
    const langMatchedUserArtists = uniqueUserArtists.filter(
      (a) => a.dominantLanguage && a.dominantLanguage === safeLang
    );
    const otherUserArtists = uniqueUserArtists.filter(
      (a) => !a.dominantLanguage || a.dominantLanguage !== safeLang
    );

    const langTopArtists = await getTopArtistsForPreferences({
      languages: [safeLang],
      limit: 6,
    }).catch(() => []);

    const effectiveArtists = [
      ...langMatchedUserArtists,
      ...otherUserArtists.slice(0, 2),
      ...langTopArtists.map((a) => ({
        id: String(a.id || ''),
        name: String(a.name || ''),
        dominantLanguage: safeLang,
      })),
    ].filter((a, idx, arr) => {
      const k = String(a.id || a.name).toLowerCase();
      return arr.findIndex((x) => String(x.id || x.name).toLowerCase() === k) === idx;
    });

    if (effectiveArtists.length === 0) {
      return { songs: [], page: safePage, hasMore: false };
    }

    const batchSize = Math.min(4, effectiveArtists.length);
    const slots = [];
    for (let i = 0; i < batchSize; i++) {
      const globalIdx = (safePage - 1) * batchSize + i;
      const artist = effectiveArtists[globalIdx % effectiveArtists.length];
      const artistPage = Math.floor(globalIdx / effectiveArtists.length) + 1;
      slots.push({ artist, artistPage });
    }

    const perArtistLists = await Promise.all(
      slots.map(async ({ artist, artistPage }) => {
        try {
          let langTopSongs = [];
          if (artist.id && /^\d+$/.test(artist.id)) {
            const prof = await getSaavnArtistById(artist.id, { page: artistPage }).catch(() => null);
            const profLang = String(prof?.artist?.dominantLanguage || prof?.dominantLanguage || '').toLowerCase();
            if (prof?.topSongs?.length > 0 && (!profLang || profLang === safeLang)) {
              langTopSongs = prof.topSongs.filter(
                (s) => !s.language || String(s.language).toLowerCase() === safeLang
              );
              if (langTopSongs.length >= 6) {
                return langTopSongs;
              }
            }
          }
          if (artist.name) {
            const res = await searchSaavnSongs(`${artist.name} ${safeLang}`, {
              page: artistPage,
              limit: 12,
            }).catch(() => ({ results: [] }));
            const langFiltered = (res.results || []).filter(
              (s) => !s.language || String(s.language).toLowerCase() === safeLang
            );
            const merged = [...langTopSongs, ...langFiltered];
            if (merged.length > 0) return merged;
            if (artistPage === 1) {
              return await searchItunesSongs(`${artist.name} ${safeLang}`, { limit: 8 }).catch(() => []);
            }
          }
          return langTopSongs;
        } catch {
          return [];
        }
      })
    );

    // Interleave round-robin across artists for variety (collect wider pool so post-exclusion leaves full page)
    const interleaved = [];
    const seenSongIds = new Set();
    const poolTitleMatcher = createTitleMatcher();
    const maxLen = Math.max(0, ...perArtistLists.map((list) => list.length));
    for (let row = 0; row < maxLen; row++) {
      for (const list of perArtistLists) {
        const s = list[row];
        if (s?.id && !seenSongIds.has(s.id) && !poolTitleMatcher.has(s)) {
          seenSongIds.add(s.id);
          poolTitleMatcher.add(s);
          interleaved.push(s);
          if (interleaved.length >= poolFetchLimit) break;
        }
      }
      if (interleaved.length >= poolFetchLimit) break;
    }

    // Backfill with popular tracks in requested language if artist queries returned sparse matches
    if (interleaved.length < poolFetchLimit) {
      const langFallback = await searchSaavnSongs(`${safeLang} hits`, {
        page: safePage,
        limit: poolFetchLimit,
      }).catch(() => ({ results: [] }));
      for (const s of langFallback.results || []) {
        if (
          s?.id &&
          !seenSongIds.has(s.id) &&
          !poolTitleMatcher.has(s) &&
          (!s.language || String(s.language).toLowerCase() === safeLang)
        ) {
          seenSongIds.add(s.id);
          poolTitleMatcher.add(s);
          interleaved.push(s);
          if (interleaved.length >= poolFetchLimit) break;
        }
      }
      if (interleaved.length < 8) {
        const itunesBackfill = await searchItunesSongs(`${safeLang} top songs`, {
          limit: safeLimit,
        }).catch(() => []);
        for (const s of itunesBackfill || []) {
          if (s?.id && !seenSongIds.has(s.id) && !poolTitleMatcher.has(s)) {
            seenSongIds.add(s.id);
            poolTitleMatcher.add(s);
            interleaved.push(s);
            if (interleaved.length >= poolFetchLimit) break;
          }
        }
      }
    }

    const enriched = await enrichSongsList(interleaved, safeArt, {
      maxEnrich: Math.min(interleaved.length, poolFetchLimit),
    });

    if (enriched.length === 0) {
      return null;
    }

    return {
      songs: enriched,
      page: safePage,
      hasMore: enriched.length > 0 && safePage < 25,
    };
  });

  // Filter out the user's recently played 75 tracks & any same-named/variant songs outside cache
  const blockedIdSet = new Set((excludeIds || []).map((v) => String(v)).filter(Boolean));
  const blockedTitleMatcher = createTitleMatcher(excludeTitles);
  const filteredSongs = [];
  const postSeenIds = new Set();
  for (const s of poolResult?.songs || []) {
    if (!s?.id) continue;
    const idStr = String(s.id);
    if (blockedIdSet.has(idStr) || postSeenIds.has(idStr)) continue;
    if (blockedTitleMatcher.has(s)) continue;
    postSeenIds.add(idStr);
    blockedTitleMatcher.add(s);
    filteredSongs.push(s);
    if (filteredSongs.length >= safeLimit) break;
  }

  // If the recent-75 exclusion filtered out most/all songs in the cached pool, pull fresh language songs beyond the recent window
  if (filteredSongs.length < safeLimit) {
    const backfillCandidates = [];
    const backfillQueries = [
      `${safeLang} trending`,
      `${safeLang} hits`,
      `${safeLang} romantic`,
      `${safeLang} latest`,
    ];
    for (let qIdx = 0; qIdx < backfillQueries.length; qIdx += 1) {
      if (filteredSongs.length + backfillCandidates.length >= safeLimit) break;
      const res = await searchSaavnSongs(backfillQueries[qIdx], {
        page: safePage + qIdx,
        limit: 16,
      }).catch(() => ({ results: [] }));
      for (const s of res?.results || []) {
        if (!s?.id) continue;
        const idStr = String(s.id);
        if (blockedIdSet.has(idStr) || postSeenIds.has(idStr)) continue;
        if (blockedTitleMatcher.has(s)) continue;
        if (s.language && String(s.language).toLowerCase() !== safeLang) continue;
        postSeenIds.add(idStr);
        blockedTitleMatcher.add(s);
        backfillCandidates.push(s);
        if (filteredSongs.length + backfillCandidates.length >= safeLimit) break;
      }
    }

    if (filteredSongs.length + backfillCandidates.length < 4) {
      const itunesExtra = await searchItunesSongs(`${safeLang} top songs`, {
        limit: safeLimit,
      }).catch(() => []);
      for (const s of itunesExtra || []) {
        if (!s?.id) continue;
        const idStr = String(s.id);
        if (blockedIdSet.has(idStr) || postSeenIds.has(idStr)) continue;
        if (blockedTitleMatcher.has(s)) continue;
        postSeenIds.add(idStr);
        blockedTitleMatcher.add(s);
        backfillCandidates.push(s);
        if (filteredSongs.length + backfillCandidates.length >= safeLimit) break;
      }
    }

    if (backfillCandidates.length > 0) {
      const enrichedBackfill = await enrichSongsList(backfillCandidates, safeArt, {
        maxEnrich: backfillCandidates.length,
      });
      for (const s of enrichedBackfill) {
        if (s?.id) filteredSongs.push(s);
      }
    }
  }

  return {
    songs: filteredSongs.slice(0, safeLimit),
    page: poolResult?.page || safePage,
    hasMore: (Boolean(poolResult?.hasMore) || filteredSongs.length > 0) && safePage < 25,
  };
}

export async function getHomeSectionPage({
  section,
  language = 'hindi',
  page = 1,
  limit = 16,
  artworkSource = 'jiosaavn',
} = {}) {
  const safeLang = (language || 'hindi').toLowerCase();
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  const safePage = Math.max(1, Number(page || 1));
  const safeLimit = Math.min(24, Math.max(8, Number(limit || 16)));
  const cacheKey = `music:home_more:${section}:${safeLang}:p${safePage}:l${safeLimit}:${safeArt}`;

  return withCache(cacheKey, 5 * 60 * 1000, async () => {
    if (section === 'trending') {
      const queries = [
        `${safeLang} trending songs`,
        `${safeLang} top hits`,
        `${safeLang} latest songs`,
        `${safeLang} superhit songs`,
        `${safeLang} popular songs`,
      ];
      const qIdx = (safePage - 1) % queries.length;
      const saavnPage = Math.floor((safePage - 1) / queries.length) + 1;

      const res = await searchSaavnSongs(queries[qIdx], {
        page: saavnPage,
        limit: safeLimit,
      }).catch(() => ({ results: [] }));

      let songs = res.results || [];
      if (songs.length === 0) {
        songs = await searchItunesSongs(`${safeLang} hits`, { limit: safeLimit }).catch(() => []);
      }

      const enriched = await enrichSongsList(songs, safeArt, {
        maxEnrich: Math.min(songs.length, safeLimit),
      });

      return {
        items: enriched,
        page: safePage,
        hasMore: enriched.length > 0 && safePage < 20,
      };
    }

    if (section === 'new_releases') {
      const queries = [
        `new ${safeLang} songs`,
        `${safeLang} latest album`,
        `${safeLang} 2026`,
        `${safeLang} 2025`,
        `${safeLang} new movie songs`,
      ];
      const qIdx = (safePage - 1) % queries.length;
      const saavnPage = Math.floor((safePage - 1) / queries.length) + 1;

      const res = await searchSaavnAlbums(queries[qIdx], {
        page: saavnPage,
        limit: safeLimit,
      }).catch(() => ({ results: [] }));

      let albums = res.results || [];
      if (albums.length === 0 && safePage <= 2) {
        albums = await searchItunesAlbums(`${safeLang} new album`, { limit: safeLimit }).catch(() => []);
      }

      return {
        items: albums,
        page: safePage,
        hasMore: albums.length > 0 && safePage < 20,
      };
    }

    if (section === 'recommended_playlists') {
      const queries = [
        `${safeLang} top playlists`,
        `${safeLang} romantic hits`,
        `${safeLang} party hits`,
        `${safeLang} latest hits`,
        `${safeLang} chill vibes`,
        `${safeLang} evergreen classics`,
        'top bollywood playlists',
      ];
      const qIdx = (safePage - 1) % queries.length;
      const saavnPage = Math.floor((safePage - 1) / queries.length) + 1;

      const res = await searchSaavnPlaylists(queries[qIdx], {
        page: saavnPage,
        limit: safeLimit,
      }).catch(() => ({ results: [] }));

      let playlists = res.results || [];
      if (playlists.length === 0) {
        const altRes = await searchSaavnPlaylists(`${safeLang} hits`, {
          page: safePage,
          limit: safeLimit,
        }).catch(() => ({ results: [] }));
        playlists = altRes.results || [];
      }

      return {
        items: playlists,
        page: safePage,
        hasMore: playlists.length > 0 && safePage < 20,
      };
    }

    if (section === 'popular_artists') {
      // Build an extensive ordered catalog of well-known artists so endless scroll
      // consistently serves real recommended/famous artists without random noise.
      const extraFamous = [
        'Lata Mangeshkar',
        'Kishore Kumar',
        'Mohammed Rafi',
        'Asha Bhosle',
        'Kumar Sanu',
        'Mohit Chauhan',
        'Ankit Tiwari',
        'Amit Trivedi',
        'Salim-Sulaiman',
        'Shankar-Ehsaan-Loy',
        'Rahat Fateh Ali Khan',
        'Shaan',
        'Kailash Kher',
        'Sukhwinder Singh',
        'Sachin-Jigar',
        'Mithoon',
        'Papon',
        'Anuv Jain',
        'Prateek Kuhad',
        'Ritviz',
        'Jasleen Royal',
        'Palak Muchhal',
        'Monali Thakur',
        'K.J. Yesudas',
        'Manna Dey',
        'Lucky Ali',
        'Aditya Rikhari',
        'Zaeden',
        'King',
        'Divine',
      ];

      const initialTopSet = new Set(
        POPULAR_INDIAN_ARTISTS_QUERIES.slice(0, 20).map((n) => n.toLowerCase())
      );
      const seenNames = new Set();
      const curatedNames = [];
      const addArtistName = (name) => {
        const clean = String(name || '').trim();
        const lower = clean.toLowerCase();
        if (!clean || initialTopSet.has(lower) || seenNames.has(lower)) return;
        seenNames.add(lower);
        curatedNames.push(clean);
      };

      (LANGUAGE_ARTIST_QUERIES[safeLang] || []).forEach(addArtistName);
      POPULAR_INDIAN_ARTISTS_QUERIES.slice(20).forEach(addArtistName);
      extraFamous.forEach(addArtistName);
      ['hindi', 'punjabi', 'bengali', 'english', 'tamil', 'telugu', 'marathi', 'malayalam', 'kannada', 'gujarati', 'odia'].forEach((langKey) => {
        (LANGUAGE_ARTIST_QUERIES[langKey] || []).forEach(addArtistName);
      });
      Object.values(LANGUAGE_ARTIST_QUERIES).forEach((list) => {
        if (Array.isArray(list)) list.forEach(addArtistName);
      });

      const pageSize = Math.min(16, Math.max(10, safeLimit));
      const start = Math.max(0, (safePage - 2) * pageSize);
      const sliceNames = curatedNames.slice(start, start + pageSize);

      if (sliceNames.length > 0) {
        const resolved = await Promise.all(
          sliceNames.map(async (name) => {
            try {
              const res = await searchSaavnArtists(name, { page: 1, limit: 2 });
              const exact = res.results.find(
                (a) => a.name.toLowerCase() === name.toLowerCase()
              );
              if (exact) return exact;
              if (res.results[0]) return res.results[0];
              const itunesRes = await searchItunesArtists(name, { limit: 1 }).catch(() => []);
              return itunesRes[0] || null;
            } catch {
              return null;
            }
          })
        );

        const dedup = [];
        const seenIds = new Set();
        for (const a of resolved) {
          if (a?.id && !seenIds.has(String(a.id))) {
            seenIds.add(String(a.id));
            dedup.push(a);
          }
        }
        return {
          items: dedup,
          page: safePage,
          hasMore: start + pageSize < curatedNames.length,
        };
      }

      return { items: [], page: safePage, hasMore: false };
    }

    return { items: [], page: safePage, hasMore: false };
  });
}

export async function generateAlgorithmicNextQueue({
  seedSong = null,
  excludeIds = [],
  excludeTitles = [],
  followedArtists = [],
  selectedArtists = [],
  preferredLanguages = ['hindi'],
  artworkSource = 'jiosaavn',
  limit = 15,
} = {}) {
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  const mergedArtists = [];
  const seenArt = new Set();
  for (const a of [...(followedArtists || []), ...(selectedArtists || [])]) {
    const k = String(a?.id || a?.name || '').toLowerCase();
    if (k && !seenArt.has(k)) {
      seenArt.add(k);
      mergedArtists.push(a);
    }
  }

  const primaryLang = (seedSong?.language || preferredLanguages[0] || 'hindi').toLowerCase();
  const seedArtist =
    seedSong?.artists?.[0]?.name ||
    String(seedSong?.primaryArtistsText || '').split(',')[0]?.trim() ||
    '';

  // Pick up to 2 user followed/selected artists rotated for diversity
  const shuffledUserArtists = [...mergedArtists].sort(() => Math.random() - 0.5).slice(0, 2);

  const tasks = [];

  // 1. Seed song recommendations
  if (seedSong?.id) {
    tasks.push(
      (String(seedSong.id).startsWith('itunes_')
        ? searchItunesSongs(seedArtist || seedSong.title, { limit: 14 })
        : getSaavnSongRecommendations(seedSong.id, 16)
      )
        .then((list) => (list || []).map((song) => ({ song, sourceTag: 'reco' })))
        .catch(() => [])
    );
  }

  // 2. Seed song artist songs
  if (seedArtist) {
    tasks.push(
      searchSaavnSongs(`${seedArtist} ${primaryLang}`, { page: 1, limit: 12 })
        .then((r) => (r.results || []).map((song) => ({ song, sourceTag: 'seed_artist' })))
        .catch(() => [])
    );
  }

  // 3. Genre / language match
  const genreQuery = [seedSong?.genre, primaryLang, 'hits'].filter(Boolean).join(' ');
  tasks.push(
    searchSaavnSongs(genreQuery, { page: Math.floor(Math.random() * 2) + 1, limit: 12 })
      .then((r) => (r.results || []).map((song) => ({ song, sourceTag: 'genre' })))
      .catch(() => [])
  );

  // 4. Followed / selected artist tracks
  for (const art of shuffledUserArtists) {
    if (art?.name) {
      tasks.push(
        searchSaavnSongs(art.name, { page: Math.floor(Math.random() * 2) + 1, limit: 10 })
          .then((r) => (r.results || []).map((song) => ({ song, sourceTag: 'followed_artist' })))
          .catch(() => [])
      );
    }
  }

  const candidateBatches = await Promise.all(tasks);
  let allTagged = candidateBatches.flat();

  // Fallback if providers returned few items
  if (allTagged.length < 6) {
    const fallbackRes = await searchSaavnSongs(`${primaryLang} trending songs`, { limit: 18 }).catch(
      () => ({ results: [] })
    );
    allTagged = [
      ...allTagged,
      ...(fallbackRes.results || []).map((song) => ({ song, sourceTag: 'search' })),
    ];
  }

  const ranked = rankAndDeduplicateQueueTracks(allTagged, {
    seedSong,
    excludeIds,
    excludeTitles,
    followedArtists: mergedArtists,
    preferredLanguages,
    limit,
  });

  return enrichSongsList(ranked, safeArt, { maxEnrich: Math.min(ranked.length, limit) });
}

export async function getRelatedArtistsForSelection({
  artistId = '',
  artistName = '',
  language = 'hindi',
  excludeIds = [],
  limit = 5,
} = {}) {
  const cleanName = String(artistName || '').trim();
  const safeLang = String(language || 'hindi').toLowerCase();
  const cacheKey = `music:related_artists:${artistId || cleanName}:${safeLang}:${limit}`;

  return withCache(cacheKey, 6 * 60 * 60 * 1000, async () => {
    const excludeSet = new Set(excludeIds.map((x) => String(x)));
    if (artistId) excludeSet.add(String(artistId));

    const candidates = [];
    // Strategy 1: fetch songs by this artist & extract co-artists / featured singers
    if (cleanName) {
      const songsRes = await searchSaavnSongs(cleanName, { page: 1, limit: 15 }).catch(() => ({
        results: [],
      }));
      for (const song of songsRes.results || []) {
        for (const a of song.artists || []) {
          if (
            a?.id &&
            a?.name &&
            a.name.toLowerCase() !== cleanName.toLowerCase() &&
            !excludeSet.has(String(a.id))
          ) {
            candidates.push(a);
          }
        }
      }
    }

    // Strategy 2: search same-language singers / artist profile related artists
    const [langSingers, profile] = await Promise.all([
      searchSaavnArtists(`${safeLang} singers`, { page: 1, limit: 15 }).catch(() => ({ results: [] })),
      artistId && /^\d+$/.test(String(artistId))
        ? getSaavnArtistById(artistId, { page: 1 }).catch(() => null)
        : Promise.resolve(null),
    ]);

    const profileLang = profile?.artist?.dominantLanguage || safeLang;
    if (profileLang && profileLang !== safeLang) {
      const profLangRes = await searchSaavnArtists(`${profileLang} singers`, {
        page: 1,
        limit: 12,
      }).catch(() => ({ results: [] }));
      candidates.push(...(profLangRes.results || []));
    }
    candidates.push(...(langSingers.results || []));

    // Deduplicate and hydrate images for co-artists missing high-res images
    const picked = [];
    const seenIds = new Set(excludeSet);
    const seenNames = new Set(cleanName ? [cleanName.toLowerCase()] : []);
    for (const c of candidates) {
      const cid = String(c?.id || '');
      const cname = String(c?.name || '').trim().toLowerCase();
      if (!cid || !cname || seenIds.has(cid) || seenNames.has(cname)) continue;
      seenIds.add(cid);
      seenNames.add(cname);
      picked.push(c);
      if (picked.length >= limit + 4) break;
    }

    // Ensure every returned artist has a proper photo if possible
    const hydrated = await Promise.all(
      picked.slice(0, limit).map(async (art) => {
        if (art.image) return art;
        const res = await searchSaavnArtists(art.name, { page: 1, limit: 1 }).catch(() => ({
          results: [],
        }));
        return res.results?.[0] || art;
      })
    );

    return hydrated.slice(0, limit);
  });
}

export async function getJustArrivedByLanguages({
  languages = ['hindi', 'punjabi', 'bengali', 'english', 'tamil'],
  artworkSource = 'jiosaavn',
} = {}) {
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  const cleanLangs = Array.from(
    new Set(
      (Array.isArray(languages) ? languages : [])
        .map((l) => String(l || '').trim().toLowerCase())
        .filter(Boolean)
    )
  ).slice(0, 5);

  if (cleanLangs.length === 0) return [];

  const cards = await Promise.all(
    cleanLangs.map(async (langId) => {
      const langMeta =
        SUPPORTED_LANGUAGES.find((l) => l.id === langId) || {
          id: langId,
          label: langId.charAt(0).toUpperCase() + langId.slice(1),
        };

      const songs = await withCache(`music:just_arrived:v1:${langId}:${safeArt}`, 10 * 60 * 1000, async () => {
        let collected = await getSaavnLatestReleaseSongs(langId).catch(() => []);
        const titleMatcher = createTitleMatcher(collected);

        if (collected.length < 8) {
          const searchRes = await searchSaavnSongs(`latest ${langId} songs`, {
            page: 1,
            limit: 12,
          }).catch(() => ({ results: [] }));
          for (const s of searchRes.results || []) {
            if (!s?.id || collected.some((x) => x.id === s.id) || titleMatcher.has(s)) continue;
            const sLang = String(s.language || '').toLowerCase();
            if (sLang && sLang !== langId) continue;
            titleMatcher.add(s);
            collected.push(s);
            if (collected.length >= 12) break;
          }
        }

        if (collected.length < 6) {
          const itunesRes = await searchItunesSongs(`new ${langId} music`, { limit: 10 }).catch(() => []);
          for (const s of itunesRes || []) {
            if (!s?.id || collected.some((x) => x.id === s.id) || titleMatcher.has(s)) continue;
            titleMatcher.add(s);
            collected.push(s);
            if (collected.length >= 12) break;
          }
        }

        const deduped = [];
        const finalSeen = new Set();
        const finalTitles = createTitleMatcher();
        for (const s of collected) {
          if (!s?.id || finalSeen.has(String(s.id)) || finalTitles.has(s)) continue;
          finalSeen.add(String(s.id));
          finalTitles.add(s);
          deduped.push(s);
          if (deduped.length >= 12) break;
        }

        return enrichSongsList(deduped, safeArt, { maxEnrich: Math.min(deduped.length, 12) });
      });

      return {
        language: langMeta.id,
        label: langMeta.label,
        nativeLabel: langMeta.nativeLabel || langMeta.label,
        songs: Array.isArray(songs) ? songs : [],
      };
    })
  );

  return cards.filter((c) => c.songs.length > 0);
}

export { resolveLyrics };
