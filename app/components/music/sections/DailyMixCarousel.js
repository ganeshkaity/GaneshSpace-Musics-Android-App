"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Disc3, ListMusic, Loader2, Play, Shuffle, X } from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import { fetchAlgorithmicQueue } from '../../../lib/music/queueAlgorithm';
import { formatDurationCompact } from '../../../lib/music/matchers';

const AUTO_SLIDE_MS = 10000;
const TRANSITION_MS = 450;

// Module-level session caches persist banner backdrops & slide index across SPA navigation
// and automatically clear on a full browser page refresh.
const HERO_BACKDROP_SESSION_CACHE = new Map();
const HERO_ACTIVE_SLIDE_MEM = new Map();
// Module-level image quality verdict cache: url -> 'good' | 'bad' | 'pending'
const IMAGE_QUALITY_VERDICT_CACHE = new Map();
const IMAGE_PROBE_PROMISES = new Map();
const PRELOADED_IMG_ELEMENTS = new Map();
const IMAGE_QUALITY_MIN_PX = 240;

// Whitelisted hero artists (normalized key -> aliases)
const HERO_ARTIST_WHITELIST = [
  { key: 'arijit singh', aliases: ['arijit singh'] },
  { key: 'shreya ghoshal', aliases: ['shreya ghoshal', 'shreya ghosal'] },
  { key: 'jubin nautiyal', aliases: ['jubin nautiyal'] },
  { key: 'sunidhi chauhan', aliases: ['sunidhi chauhan'] },
  { key: 'anirudh ravichander', aliases: ['anirudh ravichander', 'anirudh'] },
  { key: 'alka yagnik', aliases: ['alka yagnik'] },
  { key: 'udit narayan', aliases: ['udit narayan'] },
  { key: 'yo yo honey singh', aliases: ['yo yo honey singh', 'honey singh'] },
  { key: 'shankar mahadevan', aliases: ['shankar mahadevan'] },
  { key: 'lata mangeshkar', aliases: ['lata mangeshkar'] },
  { key: 'asha bhosle', aliases: ['asha bhosle'] },
  { key: 'kumar sanu', aliases: ['kumar sanu'] },
  { key: 'shaan', aliases: ['shaan'] },
  { key: 'palak muchhal', aliases: ['palak muchhal'] },
  { key: 'divine', aliases: ['divine'] },
  { key: 'gippy grewal', aliases: ['gippy grewal'] },
  { key: 'sonu nigam', aliases: ['sonu nigam'] },
  { key: 'a r rahman', aliases: ['a r rahman', 'ar rahman'] },
  { key: 'diljit dosanjh', aliases: ['diljit dosanjh'] },
  { key: 'badshah', aliases: ['badshah'] },
  { key: 'neha kakkar', aliases: ['neha kakkar'] },
  { key: 'kk', aliases: ['kk', 'k k'] },
  { key: 'darshan raval', aliases: ['darshan raval'] },
];

const HERO_WHITELIST_ALIAS_MAP = new Map();
for (const entry of HERO_ARTIST_WHITELIST) {
  for (const alias of entry.aliases) {
    HERO_WHITELIST_ALIAS_MAP.set(alias, entry.key);
  }
}

function normalizeHeroArtistKey(rawName) {
  const cleaned = String(rawName || '')
    .toLowerCase()
    .replace(/\./g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return HERO_WHITELIST_ALIAS_MAP.get(cleaned) || '';
}

const HERO_EXTRA_ARTISTS_MEM = new Map();
const HERO_EXTRA_FETCHED_NAMES = new Set();

const VIBE_MATCHERS = [
  { label: 'Romantic', regex: /\b(love|ishq|dil|pyaar|pyar|romantic|mohabbat|jaan|heart|tera|mere)\b/i },
  { label: 'Sad & Soulful', regex: /\b(sad|dard|bewafa|udaas|heartbreak|tanha|alone|cry|breakup|broken)\b/i },
  { label: 'Lo-Fi & Chill', regex: /\b(lofi|lo-fi|slowed|reverb|chill|unplugged|acoustic|night|sleep)\b/i },
  { label: 'Party & Dance', regex: /\b(party|dance|club|dj|remix|bhangra|bass|swag|nach|nachle|beat)\b/i },
  { label: 'Sufi & Devotional', regex: /\b(sufi|qawwali|maula|bhakti|aarti|chalisa|mantra|shiva|krishna|ram|ganesh|allah)\b/i },
  { label: 'Hip-Hop & Rap', regex: /\b(rap|hip hop|hip-hop|drill|trap|freestyle|cypher|gang)\b/i },
];

function inferTrackVibe(song) {
  if (!song) return '';
  const explicitGenre = String(song.genre || '').trim();
  if (explicitGenre && !/^music|indian|bollywood|pop$/i.test(explicitGenre)) {
    return explicitGenre;
  }
  const text = `${song.title || ''} ${song.albumName || ''} ${song.subtitle || ''}`;
  for (const m of VIBE_MATCHERS) {
    if (m.regex.test(text)) return m.label;
  }
  return explicitGenre || '';
}

function dedupeById(list = []) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

function toHighResImageUrl(url) {
  const raw = String(url || '').trim();
  if (!raw || !raw.startsWith('http')) return '';
  return raw
    .replace(/([-_])(?:50x50|150x150|250x250)\.(jpg|jpeg|png|webp)$/i, '$1500x500.$2')
    .replace(/\/(60|100)x\1bb\.(jpg|jpeg|png|webp)$/i, '/600x600bb.$2');
}

function isUsableArtistPhoto(url) {
  const clean = toHighResImageUrl(url);
  if (!clean) return false;
  if (
    /artist-default|\/_i\/|default[-_]|placeholder|silhouette|no[-_]?image|musics_logo|avatar|blank|50x50|100x100|150x150|\.svg(?:\?|$)/i.test(
      clean
    )
  ) {
    return false;
  }
  // Reject song/album/playlist covers: Saavn artist portraits live under /artists/, and mzstatic only returns album covers
  if (/saavncdn\.com|jiosaavn\.com/i.test(clean) && !/\/artists\//i.test(clean)) {
    return false;
  }
  if (/mzstatic\.com/i.test(clean)) {
    return false;
  }
  if (IMAGE_QUALITY_VERDICT_CACHE.get(clean) === 'bad') {
    return false;
  }
  return true;
}

function isHighQualityLoadedImage(imgEl) {
  if (!imgEl) return false;
  const w = Number(imgEl.naturalWidth || 0);
  const h = Number(imgEl.naturalHeight || 0);
  if (w < IMAGE_QUALITY_MIN_PX || h < IMAGE_QUALITY_MIN_PX) return false;
  const ratio = w / h;
  if (!Number.isFinite(ratio) || ratio < 0.45 || ratio > 2.2) return false;
  return true;
}

function probeAndPreloadImageUrl(url) {
  const clean = toHighResImageUrl(url);
  if (!clean || typeof window === 'undefined') return Promise.resolve('bad');
  const existing = IMAGE_QUALITY_VERDICT_CACHE.get(clean);
  if (existing === 'good' || existing === 'bad') {
    return Promise.resolve(existing);
  }
  if (IMAGE_PROBE_PROMISES.has(clean)) {
    return IMAGE_PROBE_PROMISES.get(clean);
  }
  IMAGE_QUALITY_VERDICT_CACHE.set(clean, 'pending');
  const promise = new Promise((resolve) => {
    const finishBad = () => {
      IMAGE_QUALITY_VERDICT_CACHE.set(clean, 'bad');
      for (const [k, v] of HERO_BACKDROP_SESSION_CACHE.entries()) {
        if (v?.image === clean) HERO_BACKDROP_SESSION_CACHE.delete(k);
      }
      IMAGE_PROBE_PROMISES.delete(clean);
      resolve('bad');
    };
    const probe = new window.Image();
    probe.decoding = 'sync';
    probe.referrerPolicy = 'no-referrer';
    probe.onload = () => {
      const finalize = () => {
        const ok = isHighQualityLoadedImage(probe);
        if (ok) {
          PRELOADED_IMG_ELEMENTS.set(clean, probe);
          IMAGE_QUALITY_VERDICT_CACHE.set(clean, 'good');
          IMAGE_PROBE_PROMISES.delete(clean);
          resolve('good');
        } else {
          finishBad();
        }
      };
      if (typeof probe.decode === 'function') {
        probe.decode().then(finalize, finalize);
      } else {
        finalize();
      }
    };
    probe.onerror = finishBad;
    probe.src = clean;
  });
  IMAGE_PROBE_PROMISES.set(clean, promise);
  return promise;
}

export default function DailyMixCarousel({
  selectedLang = 'hindi',
  selectedLangLabel = 'Indian',
  trendingSongs = [],
  mostPlayedWeekly = [],
  favorites = [],
  recentlyPlayed = [],
  recommendedForYou = [],
  followedArtists = [],
  popularArtists = [],
  userProfile = null,
  artworkSource = 'jiosaavn',
}) {
  const router = useRouter();
  const { currentTrack, isPlaying, playAlbumOrPlaylist, playSong, togglePlayPause } = useMusicPlayer();

  const [trackIndex, setTrackIndex] = useState(
    () => HERO_ACTIVE_SLIDE_MEM.get(selectedLang) ?? 1
  );
  const [animateTransition, setAnimateTransition] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [loadingCardId, setLoadingCardId] = useState('');

  const [mounted, setMounted] = useState(false);
  const [qualityTick, setQualityTick] = useState(0);
  const [queueModalCard, setQueueModalCard] = useState(null);
  const [queueModalTracks, setQueueModalTracks] = useState([]);
  const [queueModalLoading, setQueueModalLoading] = useState(false);
  const modalQueueCacheRef = useRef(new Map());
  const mountedRef = useRef(false);

  useEffect(() => {
    setMounted(true);
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const pointerRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    dx: 0,
    horizontalLocked: false,
    didDrag: false,
  });

  const userArtists = useMemo(() => {
    const combined = [
      ...(Array.isArray(followedArtists) ? followedArtists : []),
      ...(Array.isArray(userProfile?.selectedArtists) ? userProfile.selectedArtists : []),
    ];
    const seen = new Set();
    return combined.filter((a) => {
      const name = (a?.name || '').trim().toLowerCase();
      if (!name || seen.has(name)) return false;
      seen.add(name);
      return true;
    });
  }, [followedArtists, userProfile?.selectedArtists]);

  const rawCards = useMemo(() => {
    const artistNames = userArtists.map((a) => a.name).filter(Boolean);
    const artistSet = new Set(artistNames.map((n) => n.toLowerCase()));

    // Card 1: Always Green
    const card1Tracks = dedupeById([...trendingSongs, ...mostPlayedWeekly]).slice(0, 20);

    // Card 2: Artist & Taste Algorithmic Mix (Indigo / Sky)
    const artistMatched = dedupeById([
      ...recentlyPlayed,
      ...favorites,
      ...recommendedForYou,
      ...trendingSongs,
      ...mostPlayedWeekly,
    ]).filter((song) => {
      if (artistSet.size === 0) return true;
      const text = `${song.primaryArtistsText || ''} ${song.subtitle || ''}`.toLowerCase();
      return Array.from(artistSet).some((name) => text.includes(name));
    });
    const card2Tracks = (artistMatched.length >= 4
      ? artistMatched
      : dedupeById([...recommendedForYou, ...recentlyPlayed, ...trendingSongs])
    ).slice(0, 20);

    const card2Title =
      artistNames.length >= 2
        ? `${artistNames[0]} & ${artistNames[1]} Radio`
        : artistNames.length === 1
          ? `${artistNames[0]} Mix`
          : `${selectedLangLabel} Taste Radio`;

    // Card 3: Favorites & Similar Vibes / Weekly Hot (Warm Amber)
    const card3Tracks = dedupeById([
      ...favorites,
      ...recommendedForYou,
      ...mostPlayedWeekly,
      ...trendingSongs,
    ]).slice(0, 20);

    const card3HasFavs = favorites.length > 0;
    const card3Title = card3HasFavs ? 'Liked & Similar Vibes' : 'Most Played This Week';
    const card3Subtitle = card3HasFavs && favorites[0]?.title
      ? `Blended around "${favorites[0].title}" and tracks matched to your taste.`
      : `Top replayed ${selectedLangLabel.toLowerCase()} tracks right now.`;

    // Card 4: Discovery / Fresh Mix (Deep Violet / Fuchsia)
    const discoveryPool = dedupeById([
      ...recommendedForYou.slice().reverse(),
      ...mostPlayedWeekly.slice().reverse(),
      ...trendingSongs.slice().reverse(),
    ]);

    // Extract genre, vibe, language & heavy-rotation artists from user's recently played history
    const recentPool = dedupeById(recentlyPlayed);
    const vibeCounts = new Map();
    const vibeTracks = new Map();
    const recentLangCounts = new Map();
    const recentArtistCounts = new Map();
    const recentArtistTracks = new Map();

    for (const s of recentPool) {
      const vibe = inferTrackVibe(s);
      if (vibe) {
        vibeCounts.set(vibe, (vibeCounts.get(vibe) || 0) + 1);
        if (!vibeTracks.has(vibe)) vibeTracks.set(vibe, []);
        vibeTracks.get(vibe).push(s);
      }
      const sLang = String(s?.language || '').trim().toLowerCase();
      if (sLang) {
        recentLangCounts.set(sLang, (recentLangCounts.get(sLang) || 0) + 1);
      }
      const rawArt = Array.isArray(s?.artists) && s.artists.length > 0
        ? s.artists.map((a) => a?.name).filter(Boolean)
        : String(s?.primaryArtistsText || '').split(',').map((n) => n.trim()).filter(Boolean);
      for (const aName of rawArt) {
        recentArtistCounts.set(aName, (recentArtistCounts.get(aName) || 0) + 1);
        if (!recentArtistTracks.has(aName)) recentArtistTracks.set(aName, []);
        recentArtistTracks.get(aName).push(s);
      }
    }

    const sortedVibes = Array.from(vibeCounts.entries()).sort((a, b) => b[1] - a[1]);
    const sortedLangs = Array.from(recentLangCounts.entries()).sort((a, b) => b[1] - a[1]);
    const sortedRecentArtists = Array.from(recentArtistCounts.entries()).sort((a, b) => b[1] - a[1]);

    const topGenre = sortedVibes[0]?.[0] || '';
    const secondGenre = sortedVibes[1]?.[0] || '';
    const recentPrimaryLang = sortedLangs[0]?.[0] || selectedLang;
    const recentSecondaryLang =
      sortedLangs.find(([l]) => l !== recentPrimaryLang)?.[0] || '';

    const capLabel = (str) =>
      String(str || '').replace(/\b\w/g, (c) => c.toUpperCase());

    // Banner 5: Dominant Recently Played Genre / Vibe Mix (Teal / Emerald)
    const banner5Title = topGenre
      ? `${capLabel(topGenre)} Taste Mix`
      : `${capLabel(recentPrimaryLang)} Mood Mix`;
    const banner5Seeds = topGenre
      ? vibeTracks.get(topGenre) || recentPool.slice(0, 6)
      : recentPool.slice(0, 6);
    const banner5Tracks = dedupeById([...banner5Seeds, ...recommendedForYou, ...trendingSongs]).slice(0, 20);

    // Banner 6: Latest Song Genre Radio ("Because You Listened to ...") (Rose / Crimson)
    const anchorSong1 = recentPool[0] || favorites[0] || trendingSongs[0] || null;
    const banner6Title = anchorSong1?.title
      ? `Vibes Like ${anchorSong1.title}`
      : 'Your Listening Radio';
    const banner6Subtitle = anchorSong1?.primaryArtistsText
      ? `Tailored around ${anchorSong1.title} by ${anchorSong1.primaryArtistsText}.`
      : 'Seamless tracks matched to what you just streamed.';
    const banner6Tracks = dedupeById([
      ...(anchorSong1 ? [anchorSong1] : []),
      ...recommendedForYou,
      ...trendingSongs,
    ]).slice(0, 20);

    // Banner 7: Heavy-Rotation Artists From Recently Played (Cyan / Blue)
    const topRecArt1 = sortedRecentArtists[0]?.[0] || artistNames[0] || '';
    const topRecArt2 = sortedRecentArtists[1]?.[0] || artistNames[1] || '';
    const banner7Title =
      topRecArt1 && topRecArt2
        ? `${topRecArt1} & ${topRecArt2}`
        : topRecArt1
          ? `${topRecArt1} Session`
          : 'Recent Artists Blend';
    const banner7Seeds = dedupeById([
      ...(recentArtistTracks.get(topRecArt1) || []),
      ...(recentArtistTracks.get(topRecArt2) || []),
      ...recentPool.slice(0, 5),
    ]);
    const banner7Tracks = dedupeById([...banner7Seeds, ...recommendedForYou, ...mostPlayedWeekly]).slice(0, 20);

    // Banner 8: Secondary Recent Genre / Language Blend (Slate / Indigo)
    const banner8Title = secondGenre
      ? `${capLabel(secondGenre)} Mix`
      : recentSecondaryLang
        ? `${capLabel(recentSecondaryLang)} Crossover Mix`
        : `${selectedLangLabel} Acoustic & Soul`;
    const banner8Seeds = secondGenre
      ? vibeTracks.get(secondGenre) || []
      : recentSecondaryLang
        ? recentPool.filter((s) => String(s?.language || '').toLowerCase() === recentSecondaryLang)
        : recentPool.slice(2, 8);
    const banner8Tracks = dedupeById([...banner8Seeds, ...mostPlayedWeekly, ...trendingSongs]).slice(0, 20);

    // Banner 9: Deep Recent Taste Rewind (Orange / Coral)
    const anchorSong2 = recentPool[2] || recentPool[1] || favorites[1] || trendingSongs[2] || null;
    const banner9Title = 'Recent Taste Rewind';
    const banner9Subtitle = recentPool.length >= 2
      ? `Mixed from your recent listens, genre DNA, and ${capLabel(recentPrimaryLang)} favorites.`
      : 'Curated mix of classics and recommendations tuned to your stream.';
    const banner9Tracks = dedupeById([
      ...recentPool.slice(1, 8),
      ...favorites.slice(0, 6),
      ...recommendedForYou,
      ...trendingSongs,
    ]).slice(0, 20);

    return [
      {
        id: 'recent-artists-session',
        badge: 'Heavy Rotation',
        title: banner7Title,
        titleArtistNames: [topRecArt1, topRecArt2].filter(Boolean),
        subtitle: 'Non-stop mix of artists you played most in recent sessions.',
        tracks: banner7Tracks,
        seedSong: banner7Seeds[0] || anchorSong1,
        mixLanguage: recentPrimaryLang,
        forceAlgoFill: true,
        cardGradient: 'from-[#112d4a] via-[#0b1f33] to-[#06121f] border-cyan-400/25',
        badgeClass: 'bg-cyan-400/15 text-cyan-300',
        buttonClass: 'bg-cyan-400 hover:bg-cyan-300 text-black',
        shuffleClass: 'hover:text-cyan-300',
        dotActiveClass: 'bg-cyan-400',
        secondaryHref: '/musics/library?tab=artists',
        secondaryLabel: 'Artists',
      },
      {
        id: 'artist-taste-mix',
        badge: 'For Your Taste',
        title: card2Title,
        titleArtistNames: artistNames.slice(0, 2),
        subtitle: artistNames.length
          ? 'Curated from your selected & followed artists.'
          : 'Algorithmic queue tailored to your recent plays.',
        tracks: card2Tracks,
        cardGradient: 'from-[#1a264d] via-[#131b38] to-[#0b1024] border-sky-400/25',
        badgeClass: 'bg-sky-400/15 text-sky-300',
        buttonClass: 'bg-sky-400 hover:bg-sky-300 text-black',
        shuffleClass: 'hover:text-sky-300',
        dotActiveClass: 'bg-sky-400',
        secondaryHref: '/preferences',
        secondaryLabel: 'Tune Artists',
      },
      {
        id: 'favorites-vibes-mix',
        badge: card3HasFavs ? 'Your Archive Mix' : 'Weekly Chart Mix',
        title: card3Title,
        subtitle: card3Subtitle,
        tracks: card3Tracks,
        cardGradient: 'from-[#3f2312] via-[#2b170c] to-[#1a0e07] border-amber-400/25',
        badgeClass: 'bg-amber-400/15 text-amber-300',
        buttonClass: 'bg-amber-400 hover:bg-amber-300 text-black',
        shuffleClass: 'hover:text-amber-300',
        dotActiveClass: 'bg-amber-400',
        secondaryHref: '/musics/library?tab=favorites',
        secondaryLabel: 'Favorites',
      },
      {
        id: 'discovery-night-mix',
        badge: 'Endless Discovery',
        title: `Fresh ${selectedLangLabel} Discovery`,
        subtitle: 'Fresh radio picks and deep cuts tuned to your mood.',
        tracks: discoveryPool,
        forceAlgoFill: true,
        cardGradient: 'from-[#34163d] via-[#230e2a] to-[#140818] border-fuchsia-400/25',
        badgeClass: 'bg-fuchsia-400/15 text-fuchsia-300',
        buttonClass: 'bg-fuchsia-400 hover:bg-fuchsia-300 text-black',
        shuffleClass: 'hover:text-fuchsia-300',
        dotActiveClass: 'bg-fuchsia-400',
        secondaryHref: '/musics/search',
        secondaryLabel: 'Explore',
      },
      {
        id: 'recent-top-genre-mix',
        badge: 'Recent Genre Mix',
        title: banner5Title,
        subtitle: topGenre
          ? `Inspired by the ${topGenre.toLowerCase()} vibes in your recent listening.`
          : 'Built from the dominant sound of your recent listening.',
        tracks: banner5Tracks,
        seedSong: banner5Seeds[0] || anchorSong1,
        mixLanguage: recentPrimaryLang,
        forceAlgoFill: true,
        cardGradient: 'from-[#10393b] via-[#0c2729] to-[#07181a] border-teal-400/25',
        badgeClass: 'bg-teal-400/15 text-teal-300',
        buttonClass: 'bg-teal-400 hover:bg-teal-300 text-black',
        shuffleClass: 'hover:text-teal-300',
        dotActiveClass: 'bg-teal-400',
        secondaryHref: '/musics/library?tab=recent',
        secondaryLabel: 'Recent',
      },
      {
        id: 'recent-inspired-radio',
        badge: 'Recent Song Radio',
        title: banner6Title,
        subtitle: banner6Subtitle,
        tracks: banner6Tracks,
        seedSong: anchorSong1,
        mixLanguage: anchorSong1?.language || recentPrimaryLang,
        forceAlgoFill: true,
        cardGradient: 'from-[#451526] via-[#2e0e19] to-[#1b070e] border-rose-400/25',
        badgeClass: 'bg-rose-400/15 text-rose-300',
        buttonClass: 'bg-rose-400 hover:bg-rose-300 text-black',
        shuffleClass: 'hover:text-rose-300',
        dotActiveClass: 'bg-rose-400',
        secondaryHref: anchorSong1?.id ? `/musics/song/${encodeURIComponent(anchorSong1.id)}` : '/musics/search',
        secondaryLabel: 'Track Info',
      },
      {
        id: 'daily-top-20',
        badge: 'Your Daily Mix',
        title: `Top 20 ${selectedLangLabel} Hits`,
        subtitle: `Trending across ${selectedLangLabel.toLowerCase()} music today.`,
        tracks: card1Tracks,
        cardGradient: 'from-[#123828] via-[#0e2a1e] to-[#0a1d15] border-[#1ed760]/25',
        badgeClass: 'bg-[#1ed760]/15 text-[#1ed760]',
        buttonClass: 'bg-[#1ed760] hover:bg-[#1fdf64] text-black',
        shuffleClass: 'hover:text-[#1ed760]',
        dotActiveClass: 'bg-[#1ed760]',
        secondaryHref: '/musics/library',
        secondaryLabel: 'Library',
      },
      {
        id: 'recent-secondary-vibe',
        badge: 'Taste Blend',
        title: banner8Title,
        subtitle: 'Fresh genre & mood picks complementing your recently streamed songs.',
        tracks: banner8Tracks,
        seedSong: banner8Seeds[0] || anchorSong2,
        mixLanguage: recentSecondaryLang || recentPrimaryLang,
        forceAlgoFill: true,
        cardGradient: 'from-[#281e4a] via-[#1b1433] to-[#100b21] border-indigo-400/25',
        badgeClass: 'bg-indigo-400/15 text-indigo-300',
        buttonClass: 'bg-indigo-400 hover:bg-indigo-300 text-black',
        shuffleClass: 'hover:text-indigo-300',
        dotActiveClass: 'bg-indigo-400',
        secondaryHref: '/musics/search',
        secondaryLabel: 'Browse',
      },
      {
        id: 'recent-taste-rewind',
        badge: 'Listening Rewind',
        title: banner9Title,
        subtitle: banner9Subtitle,
        tracks: banner9Tracks,
        seedSong: anchorSong2 || anchorSong1,
        mixLanguage: recentPrimaryLang,
        forceAlgoFill: true,
        cardGradient: 'from-[#421f11] via-[#2c150b] to-[#190b05] border-orange-400/25',
        badgeClass: 'bg-orange-400/15 text-orange-300',
        buttonClass: 'bg-orange-400 hover:bg-orange-300 text-black',
        shuffleClass: 'hover:text-orange-300',
        dotActiveClass: 'bg-orange-400',
        secondaryHref: '/musics/library?tab=recent',
        secondaryLabel: 'History',
      },
    ];
  }, [
    userArtists,
    trendingSongs,
    mostPlayedWeekly,
    recentlyPlayed,
    favorites,
    recommendedForYou,
    selectedLang,
    selectedLangLabel,
  ]);

  // Attach verified popular artist portraits strictly from the 24-artist hero whitelist
  // (matching named artists on "For Your Taste" & "Heavy Rotation", evicting other cards if needed, locked until page refresh)
  const cards = useMemo(() => {
    const popularPool = [];
    const artistDirectory = new Map(); // canonical whitelist key -> { id, key, name, image }

    const registerArtist = (art) => {
      const rawName = String(art?.name || '').trim();
      const canonicalKey = normalizeHeroArtistKey(rawName);
      if (!canonicalKey) return;
      const img = toHighResImageUrl(art?.image || '');
      if (!isUsableArtistPhoto(img)) return;
      const entry = { id: String(art?.id || canonicalKey), key: canonicalKey, name: rawName, image: img };
      if (!artistDirectory.has(canonicalKey)) {
        artistDirectory.set(canonicalKey, entry);
        popularPool.push(entry);
      }
    };

    for (const art of Array.isArray(popularArtists) ? popularArtists : []) {
      registerArtist(art);
    }
    for (const art of HERO_EXTRA_ARTISTS_MEM.values()) {
      registerArtist(art);
    }
    for (const art of userArtists) {
      registerArtist(art);
    }
    for (const s of [...recentlyPlayed, ...favorites, ...recommendedForYou, ...trendingSongs, ...mostPlayedWeekly]) {
      for (const a of Array.isArray(s?.artists) ? s.artists : []) {
        registerArtist(a);
      }
    }

    const assignedByCardId = new Map();
    const usedByCanonKey = new Map(); // canonicalKey -> card.id

    // Seed valid non-conflicting session locks first (evict any URL not in whitelist or failed quality check)
    for (const card of rawCards) {
      const locked = HERO_BACKDROP_SESSION_CACHE.get(`${selectedLang}::${card.id}`);
      if (!locked?.image || !locked?.artistName) continue;
      const lockedKey = normalizeHeroArtistKey(locked.artistName);
      if (!lockedKey || !isUsableArtistPhoto(locked.image)) {
        HERO_BACKDROP_SESSION_CACHE.delete(`${selectedLang}::${card.id}`);
        continue;
      }
      if (Array.isArray(card.titleArtistNames) && card.titleArtistNames.length > 0) {
        const titleKeys = card.titleArtistNames.map(normalizeHeroArtistKey).filter(Boolean);
        if (titleKeys.length > 0 && !titleKeys.includes(lockedKey)) {
          continue;
        }
      }
      if (!usedByCanonKey.has(lockedKey)) {
        assignedByCardId.set(card.id, { key: lockedKey, image: locked.image, name: locked.artistName });
        usedByCanonKey.set(lockedKey, card.id);
      }
    }

    // Pass 1: Assign priority named-artist banners ("Heavy Rotation" & "For Your Taste")
    const priorityCards = rawCards.filter(
      (c) => Array.isArray(c.titleArtistNames) && c.titleArtistNames.length > 0
    );
    const priorityIdSet = new Set(priorityCards.map((c) => c.id));

    for (const card of priorityCards) {
      const titleKeys = card.titleArtistNames.map(normalizeHeroArtistKey).filter(Boolean);
      const existing = assignedByCardId.get(card.id);
      if (existing && (titleKeys.length === 0 || titleKeys.includes(existing.key))) {
        continue;
      }

      const candidates = titleKeys.map((k) => artistDirectory.get(k)).filter(Boolean);
      if (candidates.length === 0) continue;

      // Prefer a named whitelisted artist NOT already displayed on another card
      let picked = candidates.find((cand) => {
        const holderId = usedByCanonKey.get(cand.key);
        return !holderId || holderId === card.id;
      });

      // If all named artists are already used by other cards, evict a non-priority card so this banner gets its artist
      if (!picked) {
        const evictableCand =
          candidates.find((cand) => {
            const holderId = usedByCanonKey.get(cand.key);
            return holderId && !priorityIdSet.has(holderId);
          }) || candidates[0];

        const prevHolderId = usedByCanonKey.get(evictableCand.key);
        if (prevHolderId && prevHolderId !== card.id) {
          assignedByCardId.delete(prevHolderId);
          HERO_BACKDROP_SESSION_CACHE.delete(`${selectedLang}::${prevHolderId}`);
        }
        picked = evictableCand;
      }

      if (picked) {
        assignedByCardId.set(card.id, { key: picked.key, image: picked.image, name: picked.name });
        usedByCanonKey.set(picked.key, card.id);
        HERO_BACKDROP_SESSION_CACHE.set(`${selectedLang}::${card.id}`, {
          image: picked.image,
          artistName: picked.name,
        });
      }
    }

    // Pass 2: Assign remaining cards from whitelisted artists without colliding
    let poolCursor = 0;
    for (let idx = 0; idx < rawCards.length; idx += 1) {
      const card = rawCards[idx];
      if (assignedByCardId.has(card.id)) continue;

      let chosenArtist = null;

      // Match a whitelisted artist featured inside this mix first
      const trackCandidates = [
        card.seedSong,
        ...(Array.isArray(card.tracks) ? card.tracks.slice(0, 10) : []),
      ].filter(Boolean);
      for (const tr of trackCandidates) {
        const trArtists =
          Array.isArray(tr.artists) && tr.artists.length > 0
            ? tr.artists.map((a) => a?.name).filter(Boolean)
            : String(tr.primaryArtistsText || '')
                .split(',')
                .map((n) => n.trim())
                .filter(Boolean);
        for (const aName of trArtists) {
          const canonKey = normalizeHeroArtistKey(aName);
          const match = canonKey ? artistDirectory.get(canonKey) : null;
          if (match && !usedByCanonKey.has(match.key)) {
            chosenArtist = match;
            break;
          }
        }
        if (chosenArtist) break;
      }

      // Otherwise rotate through popularPool (whitelisted artists) for a unique prominent portrait
      if (!chosenArtist && popularPool.length > 0) {
        for (let step = 0; step < popularPool.length; step += 1) {
          const cand = popularPool[(poolCursor + step) % popularPool.length];
          if (!usedByCanonKey.has(cand.key)) {
            chosenArtist = cand;
            poolCursor = (poolCursor + step + 1) % popularPool.length;
            break;
          }
        }
        if (!chosenArtist) {
          chosenArtist = popularPool[idx % popularPool.length];
        }
      }

      if (chosenArtist) {
        assignedByCardId.set(card.id, {
          key: chosenArtist.key,
          image: chosenArtist.image,
          name: chosenArtist.name,
        });
        usedByCanonKey.set(chosenArtist.key, card.id);
        HERO_BACKDROP_SESSION_CACHE.set(`${selectedLang}::${card.id}`, {
          image: chosenArtist.image,
          artistName: chosenArtist.name,
        });
      }
    }

    return rawCards.map((card) => {
      const assigned = assignedByCardId.get(card.id);
      return {
        ...card,
        backdropImage: assigned?.image || '',
        backdropArtistName: assigned?.name || '',
      };
    });
  }, [
    rawCards,
    popularArtists,
    userArtists,
    selectedLang,
    recentlyPlayed,
    favorites,
    recommendedForYou,
    trendingSongs,
    mostPlayedWeekly,
    qualityTick,
  ]);

  // Fetch portraits for any whitelisted artists missing from initial popularArtists (without truncating or dropping updates on re-render)
  useEffect(() => {
    const existingKeys = new Set();
    for (const art of [
      ...(Array.isArray(popularArtists) ? popularArtists : []),
      ...HERO_EXTRA_ARTISTS_MEM.values(),
      ...userArtists,
    ]) {
      const k = normalizeHeroArtistKey(art?.name);
      if (k && isUsableArtistPhoto(art?.image)) existingKeys.add(k);
    }

    const needed = [];
    const seenNeeded = new Set();
    const queueArtist = (k, queryName) => {
      if (!k || seenNeeded.has(k) || existingKeys.has(k) || HERO_EXTRA_FETCHED_NAMES.has(k)) return;
      seenNeeded.add(k);
      needed.push({ key: k, queryName });
    };

    // Prioritize whitelisted artists named in priority banners first
    for (const card of rawCards) {
      for (const n of card.titleArtistNames || []) {
        queueArtist(normalizeHeroArtistKey(n), n);
      }
    }
    // Also populate all remaining whitelisted artists so every banner slide has a crisp portrait immediately
    for (const entry of HERO_ARTIST_WHITELIST) {
      queueArtist(entry.key, entry.aliases[0]);
    }

    if (needed.length === 0) return undefined;

    (async () => {
      for (let i = 0; i < needed.length; i += 8) {
        const chunk = needed.slice(i, i + 8);
        const hits = await Promise.all(
          chunk.map(async ({ key, queryName }) => {
            HERO_EXTRA_FETCHED_NAMES.add(key);
            try {
              const res = await fetch(
                `/api/music/search?q=${encodeURIComponent(queryName)}&type=artist&limit=3`
              );
              if (!res.ok) {
                HERO_EXTRA_FETCHED_NAMES.delete(key);
                return false;
              }
              const data = await res.json();
              const list = Array.isArray(data?.artists) ? data.artists : [];
              const match = list.find(
                (a) => normalizeHeroArtistKey(a?.name) === key && isUsableArtistPhoto(a?.image)
              );
              if (match) {
                const hiRes = toHighResImageUrl(match.image);
                HERO_EXTRA_ARTISTS_MEM.set(key, {
                  id: String(match.id || key),
                  name: match.name,
                  image: hiRes,
                });
                probeAndPreloadImageUrl(hiRes).then(() => {
                  if (mountedRef.current) setQualityTick((t) => t + 1);
                });
                return true;
              }
            } catch {
              HERO_EXTRA_FETCHED_NAMES.delete(key);
            }
            return false;
          })
        );
        if (mountedRef.current && hits.some(Boolean)) {
          setQualityTick((t) => t + 1);
        }
      }
    })();

    return undefined;
  }, [rawCards, popularArtists, userArtists]);

  const markBackdropBad = useCallback(
    (cardId, badUrl) => {
      const cleanUrl = toHighResImageUrl(badUrl);
      if (!cleanUrl) return;
      const prevVerdict = IMAGE_QUALITY_VERDICT_CACHE.get(cleanUrl);
      IMAGE_QUALITY_VERDICT_CACHE.set(cleanUrl, 'bad');
      if (cardId) {
        HERO_BACKDROP_SESSION_CACHE.delete(`${selectedLang}::${cardId}`);
      }
      if (prevVerdict !== 'bad' && mountedRef.current) {
        setQualityTick((t) => t + 1);
      }
    },
    [selectedLang]
  );

  const handleBackdropLoad = useCallback(
    (cardId, url, imgEl) => {
      const cleanUrl = toHighResImageUrl(url);
      if (!cleanUrl) return;
      if (!isHighQualityLoadedImage(imgEl)) {
        markBackdropBad(cardId, cleanUrl);
        return;
      }
      if (IMAGE_QUALITY_VERDICT_CACHE.get(cleanUrl) !== 'good') {
        IMAGE_QUALITY_VERDICT_CACHE.set(cleanUrl, 'good');
        if (mountedRef.current) {
          setQualityTick((t) => t + 1);
        }
      }
    },
    [markBackdropBad]
  );

  // Preload & verify ALL slide backdrop images + available hero portraits immediately on page open
  // (never aborts verdict caching if cards re-render mid-flight, so auto-scroll always finds cached images)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const urlsToPreload = new Set();

    for (const card of cards) {
      if (card.backdropImage) urlsToPreload.add(card.backdropImage);
    }
    for (const art of [...(Array.isArray(popularArtists) ? popularArtists : []), ...HERO_EXTRA_ARTISTS_MEM.values()]) {
      if (normalizeHeroArtistKey(art?.name) && isUsableArtistPhoto(art?.image)) {
        urlsToPreload.add(toHighResImageUrl(art.image));
      }
    }

    for (const url of urlsToPreload) {
      const verdict = IMAGE_QUALITY_VERDICT_CACHE.get(url);
      if (verdict === 'good' || verdict === 'bad') continue;
      probeAndPreloadImageUrl(url).then(() => {
        if (mountedRef.current) {
          setQualityTick((t) => t + 1);
        }
      });
    }

    return undefined;
  }, [cards, popularArtists]);

  useEffect(() => {
    HERO_ACTIVE_SLIDE_MEM.set(selectedLang, trackIndex);
  }, [selectedLang, trackIndex]);

  const cardCount = cards.length;
  const extendedCards = useMemo(() => {
    if (cardCount <= 1) return cards;
    return [cards[cardCount - 1], ...cards, cards[0]];
  }, [cards, cardCount]);

  const activeDotIndex = ((trackIndex - 1) % cardCount + cardCount) % cardCount;

  const snapIfClone = useCallback(
    (idx) => {
      if (cardCount <= 1) return;
      if (idx === 0 || idx === cardCount + 1) {
        const target = idx === 0 ? cardCount : 1;
        setAnimateTransition(false);
        setTrackIndex(target);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            setAnimateTransition(true);
          });
        });
      }
    },
    [cardCount]
  );

  // Fallback timer in case onTransitionEnd does not fire (e.g., background tab)
  useEffect(() => {
    if (cardCount <= 1) return undefined;
    if (trackIndex === 0 || trackIndex === cardCount + 1) {
      const t = setTimeout(() => snapIfClone(trackIndex), TRANSITION_MS + 60);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [trackIndex, cardCount, snapIfClone]);

  // Endless auto-slide every 10s (paused while dragging, hovered, or viewing modal)
  useEffect(() => {
    if (cardCount <= 1 || isDragging || isHovered || queueModalCard) return undefined;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setAnimateTransition(true);
      setTrackIndex((prev) => (prev >= cardCount + 1 ? 1 : prev + 1));
    }, AUTO_SLIDE_MS);
    return () => clearInterval(timer);
  }, [cardCount, isDragging, isHovered, queueModalCard, trackIndex]);

  const goToSlide = (realIdx) => {
    setAnimateTransition(true);
    setTrackIndex(realIdx + 1);
  };

  const openMixDetailsPage = (card) => {
    if (!card?.id) return;
    const mixId = `mix-${card.id}`;
    const cacheKey = `${card.id}:${selectedLang}:${artworkSource}`;
    const tracks =
      modalQueueCacheRef.current.get(cacheKey) ||
      (Array.isArray(card.tracks) ? card.tracks : []);
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem(
          `gs_mix_playlist_${mixId}`,
          JSON.stringify({
            id: mixId,
            title: card.title,
            subtitle: card.subtitle,
            badge: card.badge,
            language: selectedLang,
            image: tracks[0]?.image || '',
            songCount: tracks.length,
            tracks,
          })
        );
      } catch {}
    }
    router.push(
      `/musics/playlist/${encodeURIComponent(mixId)}?lang=${encodeURIComponent(
        selectedLang
      )}&title=${encodeURIComponent(card.title)}`
    );
  };

  /** Shared helper to resolve the full playable queue for any mix card. */
  const resolveTracksForCard = useCallback(
    async (card) => {
      if (!card) return [];
      const baseTracks = Array.isArray(card.tracks) ? card.tracks : [];
      if (baseTracks.length >= 15 && !card.forceAlgoFill) {
        return baseTracks.slice(0, 20);
      }

      const seedTrack =
        card.seedSong || baseTracks[0] || recentlyPlayed[0] || favorites[0] || trendingSongs[0] || null;
      const keepSeedTracks = card.forceAlgoFill ? baseTracks.slice(0, 4) : baseTracks;
      const excludeIds = keepSeedTracks.map((t) => String(t.id));
      const mixLang = (card.mixLanguage || selectedLang || 'hindi').toLowerCase();

      const algoSongs = await fetchAlgorithmicQueue({
        seedSong: seedTrack,
        excludeIds,
        excludeTitles: keepSeedTracks.map((t) => t?.title).filter(Boolean),
        followedArtists,
        selectedArtists: userProfile?.selectedArtists || [],
        preferredLanguages: Array.from(
          new Set([mixLang, ...(userProfile?.preferredLanguages || [selectedLang])])
        ),
        artworkSource,
        limit: 20,
      });

      return dedupeById([...keepSeedTracks, ...algoSongs, ...baseTracks]).slice(0, 20);
    },
    [
      selectedLang,
      userProfile?.preferredLanguages,
      userProfile?.selectedArtists,
      followedArtists,
      favorites,
      recentlyPlayed,
      trendingSongs,
      artworkSource,
    ]
  );

  // Lock background page scroll & bind Escape key whenever queue modal is open
  useEffect(() => {
    if (!queueModalCard) return undefined;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') setQueueModalCard(null);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [queueModalCard]);

  // Lazy-load mix queue tracks right after opening the queue modal
  useEffect(() => {
    if (!queueModalCard) return undefined;
    const cacheKey = `${queueModalCard.id}:${selectedLang}:${artworkSource}`;
    if (modalQueueCacheRef.current.has(cacheKey)) {
      setQueueModalTracks(modalQueueCacheRef.current.get(cacheKey));
      setQueueModalLoading(false);
      return undefined;
    }

    let active = true;
    setQueueModalLoading(true);
    setQueueModalTracks([]);
    resolveTracksForCard(queueModalCard)
      .then((list) => {
        if (!active) return;
        const resolved = list.length > 0 ? list : queueModalCard.tracks || trendingSongs;
        modalQueueCacheRef.current.set(cacheKey, resolved);
        setQueueModalTracks(resolved);
      })
      .catch(() => {
        if (active) setQueueModalTracks(queueModalCard.tracks || trendingSongs || []);
      })
      .finally(() => {
        if (active) setQueueModalLoading(false);
      });

    return () => {
      active = false;
    };
  }, [queueModalCard, selectedLang, artworkSource, resolveTracksForCard, trendingSongs]);

  const handlePlayCard = async (card, { shuffleStart = false } = {}) => {
    const cacheKey = `${card.id}:${selectedLang}:${artworkSource}`;
    if (modalQueueCacheRef.current.has(cacheKey)) {
      const cached = modalQueueCacheRef.current.get(cacheKey);
      if (cached?.length > 0) {
        playAlbumOrPlaylist(cached, { shuffleStart });
        return;
      }
    }

    if (Array.isArray(card.tracks) && card.tracks.length > 0 && !card.forceAlgoFill) {
      playAlbumOrPlaylist(card.tracks, { shuffleStart });
      return;
    }

    setLoadingCardId(card.id);
    try {
      const tracksToPlay = await resolveTracksForCard(card);
      if (tracksToPlay.length > 0) {
        modalQueueCacheRef.current.set(cacheKey, tracksToPlay);
        playAlbumOrPlaylist(tracksToPlay, { shuffleStart });
      }
    } finally {
      setLoadingCardId('');
    }
  };

  // Unified touch + mouse swipe handling for mobile & desktop
  const beginSwipe = (clientX, clientY) => {
    pointerRef.current = {
      active: true,
      startX: clientX,
      startY: clientY,
      dx: 0,
      horizontalLocked: false,
      didDrag: false,
    };
  };

  const moveSwipe = (clientX, clientY) => {
    const state = pointerRef.current;
    if (!state.active) return;
    const dx = clientX - state.startX;
    const dy = clientY - state.startY;
    if (!state.horizontalLocked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        state.active = false;
        setIsDragging(false);
        setDragOffsetPx(0);
        return;
      }
      state.horizontalLocked = true;
    }
    state.didDrag = Math.abs(dx) > 10;
    state.dx = dx;
    setIsDragging(true);
    setAnimateTransition(false);
    setDragOffsetPx(dx);
  };

  const endSwipe = () => {
    const state = pointerRef.current;
    if (!state.active) return;
    const dx = state.dx;
    state.active = false;
    setIsDragging(false);
    setDragOffsetPx(0);
    setAnimateTransition(true);

    if (Math.abs(dx) > 42 && cardCount > 1) {
      if (dx < 0) {
        setTrackIndex((prev) => Math.min(cardCount + 1, prev + 1));
      } else {
        setTrackIndex((prev) => Math.max(0, prev - 1));
      }
    }
    setTimeout(() => {
      pointerRef.current.didDrag = false;
    }, 60);
  };

  return (
    <div className="relative w-full">
      <div
        className="relative overflow-hidden w-full touch-pan-y select-none"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => {
          setIsHovered(false);
          endSwipe();
        }}
        onTouchStart={(e) => {
          if (e.touches?.[0]) beginSwipe(e.touches[0].clientX, e.touches[0].clientY);
        }}
        onTouchMove={(e) => {
          if (e.touches?.[0]) moveSwipe(e.touches[0].clientX, e.touches[0].clientY);
        }}
        onTouchEnd={endSwipe}
        onTouchCancel={endSwipe}
        onMouseDown={(e) => {
          if (e.button !== 0) return;
          beginSwipe(e.clientX, e.clientY);
        }}
        onMouseMove={(e) => {
          if (pointerRef.current.active) moveSwipe(e.clientX, e.clientY);
        }}
        onMouseUp={endSwipe}
        onClickCapture={(e) => {
          if (pointerRef.current.didDrag) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        <div
          onTransitionEnd={() => snapIfClone(trackIndex)}
          style={{
            transform: `translate3d(calc(-${trackIndex * 100}% + ${dragOffsetPx}px), 0, 0)`,
            transition:
              animateTransition && !isDragging
                ? `transform ${TRANSITION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
                : 'none',
          }}
          className="flex items-stretch w-full"
        >
          {extendedCards.map((card, i) => {
            const isBusy = loadingCardId === card.id;
            const isVerifiedGoodImage =
              Boolean(card.backdropImage) &&
              IMAGE_QUALITY_VERDICT_CACHE.get(card.backdropImage) === 'good';

            return (
              <div key={`${card.id}-slot-${i}`} className="w-full shrink-0 flex">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    if (e.target.closest('button, a')) return;
                    openMixDetailsPage(card);
                  }}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openMixDetailsPage(card);
                    }
                  }}
                  className="relative w-full h-[74svh] min-h-[420px] max-h-[600px] sm:h-[calc(100vh-44px)] sm:min-h-[540px] sm:max-h-none overflow-hidden bg-[#121212] cursor-pointer group"
                >
                  {/* Ambient Greenish Atmospheric Base */}
                  <div
                    aria-hidden="true"
                    className="hidden sm:block absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(ellipse 68% 82% at 22% 38%, rgba(20, 66, 43, 0.72) 0%, rgba(14, 34, 24, 0.42) 48%, #121212 100%)',
                    }}
                  />

                  {/* DESKTOP BACKDROP: Right-Shifted Seamless Masked Artist Portrait (Zero Left Seam) */}
                  {card.backdropImage && (
                    <div
                      aria-hidden="true"
                      className={`hidden sm:block absolute inset-y-0 right-0 w-[62%] lg:w-[56%] h-full overflow-hidden pointer-events-none transition-opacity duration-300 ${
                        isVerifiedGoodImage ? 'opacity-100' : 'opacity-0'
                      }`}
                      style={{
                        WebkitMaskImage:
                          'linear-gradient(90deg, transparent 0%, transparent 14%, rgba(0,0,0,0.35) 36%, rgba(0,0,0,0.88) 58%, #000 76%), linear-gradient(180deg, #000 0%, #000 66%, transparent 100%)',
                        WebkitMaskComposite: 'destination-in',
                        maskImage:
                          'linear-gradient(90deg, transparent 0%, transparent 14%, rgba(0,0,0,0.35) 36%, rgba(0,0,0,0.88) 58%, #000 76%), linear-gradient(180deg, #000 0%, #000 66%, transparent 100%)',
                        maskComposite: 'intersect',
                      }}
                    >
                      <img
                        ref={(el) => {
                          if (el && el.complete && el.naturalWidth > 0 && !isVerifiedGoodImage) {
                            queueMicrotask(() => {
                              handleBackdropLoad(card.id, card.backdropImage, el);
                            });
                          }
                        }}
                        src={card.backdropImage}
                        alt={card.backdropArtistName || card.title}
                        loading="eager"
                        decoding="sync"
                        referrerPolicy="no-referrer"
                        onLoad={(e) => handleBackdropLoad(card.id, card.backdropImage, e.currentTarget)}
                        onError={() => markBackdropBad(card.id, card.backdropImage)}
                        className="w-full h-full object-cover object-[62%_20%] select-none transition-transform duration-700 group-hover:scale-[1.02]"
                      />
                    </div>
                  )}

                  {/* Deep Left Vignette + Green Tint Blend Extended Toward Right */}
                  <div
                    aria-hidden="true"
                    className="hidden sm:block absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(90deg, rgba(11, 22, 16, 0.96) 0%, rgba(12, 24, 17, 0.90) 34%, rgba(13, 28, 20, 0.72) 48%, rgba(14, 30, 21, 0.28) 64%, transparent 82%), linear-gradient(180deg, rgba(10, 18, 13, 0.34) 0%, transparent 28%, transparent 62%, #121212 100%)',
                    }}
                  />

                  {/* MOBILE BACKDROP: Full-Bleed Top-Framed Artist Portrait Masked into #121212 */}
                  {card.backdropImage && (
                    <div
                      aria-hidden="true"
                      className={`sm:hidden absolute inset-0 w-full h-full overflow-hidden pointer-events-none transition-opacity duration-300 ${
                        isVerifiedGoodImage ? 'opacity-100' : 'opacity-0'
                      }`}
                      style={{
                        WebkitMaskImage:
                          'linear-gradient(180deg, #000 0%, #000 54%, rgba(0,0,0,0.55) 78%, transparent 100%)',
                        maskImage:
                          'linear-gradient(180deg, #000 0%, #000 54%, rgba(0,0,0,0.55) 78%, transparent 100%)',
                      }}
                    >
                      <img
                        ref={(el) => {
                          if (el && el.complete && el.naturalWidth > 0 && !isVerifiedGoodImage) {
                            queueMicrotask(() => {
                              handleBackdropLoad(card.id, card.backdropImage, el);
                            });
                          }
                        }}
                        src={card.backdropImage}
                        alt={card.backdropArtistName || card.title}
                        loading="eager"
                        decoding="sync"
                        referrerPolicy="no-referrer"
                        onLoad={(e) => handleBackdropLoad(card.id, card.backdropImage, e.currentTarget)}
                        onError={() => markBackdropBad(card.id, card.backdropImage)}
                        className="w-full h-full object-cover object-[center_16%] select-none"
                      />
                    </div>
                  )}
                  <div
                    aria-hidden="true"
                    className="sm:hidden absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(10, 20, 14, 0.25) 0%, rgba(10, 20, 14, 0.08) 38%, rgba(12, 24, 17, 0.72) 68%, #121212 100%), radial-gradient(circle at top left, rgba(30, 215, 96, 0.16), transparent 55%)',
                    }}
                  />

                  {/* DESKTOP FOREGROUND CONTENT (Aligned with max-w-7xl sections below) */}
                  <div className="hidden sm:flex relative z-10 max-w-7xl mx-auto px-6 lg:px-8 h-full items-center sm:pt-6">
                    <div className="max-w-xl">
                      <span className="text-[11px] sm:text-xs font-black uppercase tracking-[0.14em] text-[#1ed760]">
                        {card.badge}
                      </span>

                      <h2 className="text-4xl md:text-5xl lg:text-[54px] font-black tracking-tight text-white leading-[1.06] mt-2 line-clamp-2 drop-shadow-sm">
                        {card.title}
                      </h2>

                      <p className="text-sm md:text-base text-neutral-200/90 mt-3 line-clamp-2 leading-relaxed max-w-lg">
                        {card.subtitle}
                      </p>

                      <div className="mt-6 flex items-center gap-3">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handlePlayCard(card)}
                          className="px-7 py-3 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black font-black text-sm flex items-center gap-2 shadow-lg transition active:scale-95 cursor-pointer disabled:opacity-60"
                        >
                          {isBusy ? (
                            <Loader2 size={17} className="animate-spin" />
                          ) : (
                            <Play size={17} fill="currentColor" />
                          )}
                          <span>Play</span>
                        </button>

                        <Link
                          href={card.secondaryHref}
                          className="px-4 py-3 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold text-xs md:text-sm backdrop-blur-sm transition"
                        >
                          {card.secondaryLabel}
                        </Link>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handlePlayCard(card, { shuffleStart: true })}
                          className="p-2.5 text-neutral-200 hover:text-[#1ed760] transition cursor-pointer disabled:opacity-60"
                          title={`Shuffle ${card.title}`}
                          aria-label={`Shuffle ${card.title}`}
                        >
                          <Shuffle size={18} />
                        </button>

                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
                          onTouchStart={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setQueueModalCard(card);
                          }}
                          className="p-2.5 text-neutral-200 hover:text-[#1ed760] transition cursor-pointer"
                          title={`View ${card.title} queue`}
                          aria-label={`View ${card.title} queue`}
                        >
                          <ListMusic size={19} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* MOBILE FOREGROUND CONTENT (Queue Icon Above Play Button in Column on Right) */}
                  <div className="sm:hidden relative z-10 h-full flex flex-col justify-end px-4 pb-8">
                    <div className="flex items-end justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] font-black uppercase tracking-[0.12em] text-[#1ed760] block">
                          {card.badge}
                        </span>
                        <h2 className="text-[26px] font-black tracking-tight text-white leading-tight mt-0.5 line-clamp-2 drop-shadow-sm">
                          {card.title}
                        </h2>
                        <p className="text-xs text-neutral-200/90 line-clamp-2 leading-snug mt-1.5">
                          {card.subtitle}
                        </p>
                      </div>

                      <div className="flex flex-col items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
                          onTouchStart={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setQueueModalCard(card);
                          }}
                          className="w-11 h-11 rounded-full bg-black/45 hover:bg-black/65 border border-white/25 text-white hover:text-[#1ed760] backdrop-blur-md flex items-center justify-center shadow-lg transition active:scale-95 cursor-pointer shrink-0"
                          title={`View ${card.title} queue`}
                          aria-label={`View ${card.title} queue`}
                        >
                          <ListMusic size={19} />
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handlePlayCard(card)}
                          className="w-12 h-12 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black flex items-center justify-center shadow-xl transition active:scale-95 cursor-pointer disabled:opacity-60 shrink-0"
                          title={`Play ${card.title}`}
                          aria-label={`Play ${card.title}`}
                        >
                          {isBusy ? (
                            <Loader2 size={20} className="animate-spin" />
                          ) : (
                            <Play size={20} fill="currentColor" className="ml-0.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Left/Right Hero Slide Navigation Chevrons */}
        {cardCount > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setAnimateTransition(true);
                setTrackIndex((prev) => Math.max(0, prev - 1));
              }}
              className={`hidden sm:flex items-center justify-center absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/50 hover:bg-black/80 text-white transition-opacity duration-200 cursor-pointer ${
                isHovered ? 'opacity-100' : 'opacity-0'
              }`}
              aria-label="Previous hero banner"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setAnimateTransition(true);
                setTrackIndex((prev) => Math.min(cardCount + 1, prev + 1));
              }}
              className={`hidden sm:flex items-center justify-center absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/50 hover:bg-black/80 text-white transition-opacity duration-200 cursor-pointer ${
                isHovered ? 'opacity-100' : 'opacity-0'
              }`}
              aria-label="Next hero banner"
            >
              <ChevronRight size={20} />
            </button>
          </>
        )}

        {/* Subtle Slide Indicator Dots Embedded Inside Hero Bottom Fade */}
        {cardCount > 1 && (
          <div
            className="absolute bottom-2.5 sm:bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center justify-center gap-1.5"
            role="tablist"
            aria-label="Daily mix slides"
          >
            {cards.map((c, idx) => {
              const isActive = idx === activeDotIndex;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Show ${c.title}`}
                  onClick={() => goToSlide(idx)}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    isActive ? `w-6 ${c.dotActiveClass}` : 'w-1.5 bg-white/30 hover:bg-white/55'
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Mix Queue Songs Modal (lazy-loaded after modal opens) */}
      {mounted &&
        queueModalCard &&
        createPortal(
          <div
            className="fixed inset-0 z-[220] overscroll-contain bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setQueueModalCard(null)}
          >
            <div
              className="w-full sm:max-w-lg max-h-[82vh] bg-[#161616] border border-white/15 rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div
                className={`p-4 sm:p-5 bg-gradient-to-br ${queueModalCard.cardGradient} border-b border-white/10 flex items-start justify-between gap-3 shrink-0`}
              >
                <div className="min-w-0 space-y-1">
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${queueModalCard.badgeClass}`}
                  >
                    {queueModalCard.badge}
                  </span>
                  <h3 className="text-lg sm:text-xl font-black text-white truncate">
                    {queueModalCard.title}
                  </h3>
                  <p className="text-xs text-neutral-300 line-clamp-1">
                    {queueModalLoading
                      ? 'Loading mix queue...'
                      : `${queueModalTracks.length} songs in this mix`}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setQueueModalCard(null)}
                  className="p-2 rounded-lg bg-black/30 hover:bg-black/50 text-neutral-200 hover:text-white transition cursor-pointer shrink-0"
                  aria-label="Close mix queue"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Action Bar */}
              {!queueModalLoading && queueModalTracks.length > 0 && (
                <div className="px-4 py-3 border-b border-white/10 flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      playAlbumOrPlaylist(queueModalTracks);
                      setQueueModalCard(null);
                    }}
                    className={`px-4 py-2 rounded-lg font-bold text-xs flex items-center gap-1.5 transition cursor-pointer ${queueModalCard.buttonClass}`}
                  >
                    <Play size={14} fill="currentColor" />
                    <span>Play Mix</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playAlbumOrPlaylist(queueModalTracks, { shuffleStart: true });
                      setQueueModalCard(null);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Shuffle size={14} />
                    <span>Shuffle</span>
                  </button>
                </div>
              )}

              {/* Scrollable Queue Tracks */}
              <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-1">
                {queueModalLoading ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <div key={`mq-sk-${idx}`} className="flex items-center gap-3 p-2 animate-pulse">
                      <div className="w-11 h-11 rounded-md bg-white/10 shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-2/3 bg-white/10 rounded" />
                        <div className="h-2.5 w-1/2 bg-white/10 rounded" />
                      </div>
                    </div>
                  ))
                ) : queueModalTracks.length === 0 ? (
                  <p className="text-xs text-neutral-400 text-center py-8">
                    No tracks loaded for this mix yet. Try pressing Play Mix.
                  </p>
                ) : (
                  queueModalTracks.map((song, idx) => {
                    const isCurrent = currentTrack?.id === song.id;
                    return (
                      <button
                        key={`mq-${song.id}-${idx}`}
                        type="button"
                        onClick={() => {
                          if (isCurrent) {
                            togglePlayPause();
                          } else {
                            playSong(song, queueModalTracks);
                          }
                        }}
                        className={`w-full flex items-center gap-3 p-2 rounded-lg text-left transition cursor-pointer ${
                          isCurrent ? 'bg-white/10' : 'hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="w-11 h-11 rounded-md overflow-hidden bg-white/5 shrink-0">
                          {song.image ? (
                            <img
                              src={song.image}
                              alt={song.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Disc3 size={18} className="text-neutral-500" />
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <p
                            className={`text-sm font-bold truncate ${
                              isCurrent ? 'text-[#1ed760]' : 'text-white'
                            }`}
                          >
                            {song.title}
                          </p>
                          <p className="text-xs text-neutral-400 truncate mt-0.5">
                            {song.primaryArtistsText || song.subtitle || 'Artist'}
                          </p>
                        </div>

                        {song.durationSec > 0 && (
                          <span className="text-[11px] font-mono text-neutral-500 shrink-0">
                            {formatDurationCompact(song.durationSec)}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
