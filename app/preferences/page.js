"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Check,
  ChevronLeft,
  Loader2,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import AuthGuard from '../components/auth/AuthGuard';
import BrandLogo from '../components/music/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { useMusicPlayer } from '../context/MusicPlayerContext';
import { SUPPORTED_LANGUAGES } from '../types/music';
import { syncUserOnboardingPreferences } from '../lib/music/firestoreClient';

const TOP_ARTISTS_CACHE = new Map();
const ARTIST_SEARCH_CACHE = new Map();
const RELATED_ARTISTS_CACHE = new Map();

function PreferencesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialStepParam = searchParams?.get('step');

  const { currentUser, userProfile, refreshUserProfile } = useAuth();
  const { settings, followedArtists, refreshUserLibrary } = useMusicPlayer();
  const uid = currentUser?.uid || '';

  const [step, setStep] = useState(initialStepParam === 'artists' ? 2 : 1);
  const [selectedLanguages, setSelectedLanguages] = useState([]);
  const [selectedArtists, setSelectedArtists] = useState([]);
  const [hydratedFromProfile, setHydratedFromProfile] = useState(false);

  const [topArtists, setTopArtists] = useState([]);
  const [loadingTop, setLoadingTop] = useState(false);
  const [artistsPage, setArtistsPage] = useState(1);
  const [hasMoreArtists, setHasMoreArtists] = useState(true);
  const [loadingMoreArtists, setLoadingMoreArtists] = useState(false);

  // Inline related artists loader state (inserted directly into the grid after selected artist)
  const [loadingRelatedFor, setLoadingRelatedFor] = useState('');
  const relatedInsertedRef = useRef(new Set());

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadMoreSentinelRef = useRef(null);
  const fetchingMoreRef = useRef(false);

  // Hydrate initial selections from user profile / followed artists
  useEffect(() => {
    if (hydratedFromProfile || !uid) return;
    const savedLangs =
      (Array.isArray(userProfile?.preferredLanguages) && userProfile.preferredLanguages.length > 0
        ? userProfile.preferredLanguages
        : Array.isArray(settings?.preferredLanguages) && settings.preferredLanguages.length > 0
          ? settings.preferredLanguages
          : userProfile?.preferredLanguage
            ? [userProfile.preferredLanguage]
            : []);

    if (savedLangs.length > 0) {
      setSelectedLanguages(savedLangs.map((l) => l.toLowerCase()));
    }

    const mergedArtistsMap = new Map();
    [...(userProfile?.selectedArtists || []), ...(followedArtists || [])].forEach((a) => {
      if (a?.id && a?.name && !mergedArtistsMap.has(String(a.id))) {
        mergedArtistsMap.set(String(a.id), {
          id: String(a.id),
          name: a.name,
          image: a.image || '',
          provider: a.provider || 'jiosaavn',
          dominantLanguage: a.dominantLanguage || '',
        });
      }
    });
    if (mergedArtistsMap.size > 0) {
      setSelectedArtists(Array.from(mergedArtistsMap.values()));
    }

    setHydratedFromProfile(true);
  }, [uid, userProfile, settings, followedArtists, hydratedFromProfile]);

  // Debounce artist search
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 320);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Fetch Top 20 Artists when entering Step 2 (cached per language combination)
  useEffect(() => {
    if (step !== 2) return;
    const langsKey =
      selectedLanguages.length > 0 ? selectedLanguages.join(',') : 'hindi';
    const cacheKey = `top20:${langsKey}`;

    setArtistsPage(1);
    setHasMoreArtists(true);
    relatedInsertedRef.current.clear();

    if (TOP_ARTISTS_CACHE.has(cacheKey)) {
      setTopArtists(TOP_ARTISTS_CACHE.get(cacheKey));
      setLoadingTop(false);
      return;
    }

    if (typeof window !== 'undefined') {
      try {
        const stored = window.sessionStorage.getItem(`gs_pref_top20_${langsKey}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            TOP_ARTISTS_CACHE.set(cacheKey, parsed);
            setTopArtists(parsed);
            setLoadingTop(false);
            return;
          }
        }
      } catch {}
    }

    let active = true;
    setLoadingTop(true);
    fetch(`/api/music/artists/top?languages=${encodeURIComponent(langsKey)}&limit=20`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        const list = Array.isArray(d?.artists) ? d.artists.slice(0, 20) : [];
        if (list.length > 0) {
          TOP_ARTISTS_CACHE.set(cacheKey, list);
          if (typeof window !== 'undefined') {
            try {
              window.sessionStorage.setItem(`gs_pref_top20_${langsKey}`, JSON.stringify(list));
            } catch {}
          }
        }
        setTopArtists(list);
      })
      .catch(() => {
        if (active) setTopArtists([]);
      })
      .finally(() => {
        if (active) setLoadingTop(false);
      });

    return () => {
      active = false;
    };
  }, [step, selectedLanguages]);

  // Endless scroll: reveal more artists when scrolling down the Top Artists grid
  const loadMoreArtists = useCallback(async () => {
    if (step !== 2 || debouncedQuery || loadingTop || !hasMoreArtists || fetchingMoreRef.current) {
      return;
    }
    fetchingMoreRef.current = true;
    setLoadingMoreArtists(true);
    const primaryLang = selectedLanguages[0] || 'hindi';
    const nextPage = artistsPage + 1;

    try {
      const res = await fetch(
        `/api/music/home/more?section=popular_artists&language=${encodeURIComponent(
          primaryLang
        )}&page=${nextPage}&limit=16`
      );
      const data = await res.json();
      const incoming = Array.isArray(data?.items) ? data.items : [];
      setTopArtists((prev) => {
        const seen = new Set(prev.map((a) => String(a.id)));
        const fresh = incoming.filter((a) => a?.id && !seen.has(String(a.id)));
        return [...prev, ...fresh];
      });
      setArtistsPage(nextPage);
      setHasMoreArtists(Boolean(data?.hasMore) && incoming.length > 0);
    } catch {
      setHasMoreArtists(false);
    } finally {
      fetchingMoreRef.current = false;
      setLoadingMoreArtists(false);
    }
  }, [step, debouncedQuery, loadingTop, hasMoreArtists, selectedLanguages, artistsPage]);

  useEffect(() => {
    if (step !== 2 || debouncedQuery || loadingTop || !hasMoreArtists) return undefined;
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          loadMoreArtists();
        }
      },
      { rootMargin: '220px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [step, debouncedQuery, loadingTop, hasMoreArtists, loadMoreArtists]);

  // Search artists dynamically when search box has text
  useEffect(() => {
    if (!debouncedQuery) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    const qKey = debouncedQuery.toLowerCase();
    if (ARTIST_SEARCH_CACHE.has(qKey)) {
      setSearchResults(ARTIST_SEARCH_CACHE.get(qKey));
      setSearching(false);
      return;
    }

    let active = true;
    setSearching(true);
    fetch(`/api/music/search?type=artists&q=${encodeURIComponent(debouncedQuery)}&limit=20`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        const list = Array.isArray(d?.artists) ? d.artists : [];
        ARTIST_SEARCH_CACHE.set(qKey, list);
        setSearchResults(list);
      })
      .catch(() => {
        if (active) setSearchResults([]);
      })
      .finally(() => {
        if (active) setSearching(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedQuery]);

  const toggleLanguage = (langId) => {
    setError('');
    setSelectedLanguages((prev) =>
      prev.includes(langId) ? prev.filter((l) => l !== langId) : [...prev, langId]
    );
  };

  const selectedArtistIds = useMemo(
    () => new Set(selectedArtists.map((a) => String(a.id))),
    [selectedArtists]
  );

  const insertRelatedIntoGrid = useCallback((anchorId, relatedList, useSearchList) => {
    const updater = useSearchList ? setSearchResults : setTopArtists;
    updater((prev) => {
      const existingIds = new Set(prev.map((a) => String(a.id)));
      const fresh = (relatedList || [])
        .filter((r) => r?.id && !existingIds.has(String(r.id)))
        .slice(0, 5);
      if (fresh.length === 0) return prev;
      const anchorIdx = prev.findIndex((a) => String(a.id) === String(anchorId));
      if (anchorIdx === -1) return [...prev, ...fresh];
      return [...prev.slice(0, anchorIdx + 1), ...fresh, ...prev.slice(anchorIdx + 1)];
    });
  }, []);

  const fetchRelatedArtistsFor = useCallback(
    async (artist, isSearchMode = false) => {
      if (!artist?.id) return;
      const targetId = String(artist.id);
      if (relatedInsertedRef.current.has(targetId)) return;
      relatedInsertedRef.current.add(targetId);

      if (RELATED_ARTISTS_CACHE.has(targetId)) {
        insertRelatedIntoGrid(targetId, RELATED_ARTISTS_CACHE.get(targetId), isSearchMode);
        return;
      }

      setLoadingRelatedFor(targetId);
      try {
        const excludePool = (isSearchMode ? searchResults : topArtists)
          .map((a) => a.id)
          .slice(0, 40)
          .join(',');
        const primaryLang = artist.dominantLanguage || selectedLanguages[0] || 'hindi';
        const res = await fetch(
          `/api/music/artists/related?id=${encodeURIComponent(targetId)}&name=${encodeURIComponent(
            artist.name
          )}&language=${encodeURIComponent(primaryLang)}&exclude=${encodeURIComponent(excludePool)}`
        );
        const data = await res.json();
        const rel = Array.isArray(data?.artists) ? data.artists.slice(0, 5) : [];
        RELATED_ARTISTS_CACHE.set(targetId, rel);
        insertRelatedIntoGrid(targetId, rel, isSearchMode);
      } catch {
        // Ignore related fetch error silently so user selection stays uninterrupted
      } finally {
        setLoadingRelatedFor((curr) => (curr === targetId ? '' : curr));
      }
    },
    [insertRelatedIntoGrid, searchResults, selectedLanguages, topArtists]
  );

  const toggleArtist = (artist) => {
    if (!artist?.id) return;
    setError('');
    const targetId = String(artist.id);
    const alreadySelected = selectedArtists.some((a) => String(a.id) === targetId);

    if (alreadySelected) {
      setSelectedArtists((prev) => prev.filter((a) => String(a.id) !== targetId));
      return;
    }

    setSelectedArtists((prev) => [
      ...prev,
      {
        id: targetId,
        name: artist.name,
        image: artist.image || '',
        provider: artist.provider || 'jiosaavn',
        dominantLanguage: artist.dominantLanguage || selectedLanguages[0] || '',
      },
    ]);

    fetchRelatedArtistsFor(artist, Boolean(debouncedQuery));
  };

  const handleGoToArtists = () => {
    if (selectedLanguages.length === 0) {
      setError('Please select at least 1 language to continue.');
      return;
    }
    setError('');
    setStep(2);
  };

  const handleFinishPreferences = async () => {
    if (selectedArtists.length === 0) {
      setError('Please select at least 1 artist to personalize your feed.');
      return;
    }
    if (!uid) return;
    setError('');
    setSaving(true);
    try {
      const langs = selectedLanguages.length > 0 ? selectedLanguages : ['hindi'];
      await syncUserOnboardingPreferences(uid, {
        preferredLanguage: langs[0],
        preferredLanguages: langs,
        selectedArtists,
      });

      // Reset home UI selected language to primary preferred language & invalidate You May Like cache
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.setItem(
            `gs_musics_ui_state_v1_${uid}`,
            JSON.stringify({ selectedLang: langs[0], scrollY: 0 })
          );
          window.sessionStorage.removeItem(`gs_musics_yml_cache_v1_${uid}`);
        } catch {}
      }

      await Promise.all([refreshUserProfile(), refreshUserLibrary()]);
      router.replace('/musics');
    } catch (err) {
      setError(err?.message || 'Unable to save preferences. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const displayedArtists = debouncedQuery ? searchResults : topArtists;
  const isFetchingArtists = debouncedQuery ? searching : loadingTop;

  return (
    <div className="min-h-screen bg-[#121212] text-white flex flex-col">
      {/* Top Progress Header */}
      <header className="sticky top-0 z-30 bg-[#121212]/90 backdrop-blur-xl border-b border-white/10">
        <div className="w-full h-1 bg-white/10">
          <div
            className={`h-full bg-[#1ed760] transition-all duration-300 ${
              step === 1 ? 'w-1/2' : 'w-full'
            }`}
          />
        </div>
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {step === 2 ? (
              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setError('');
                }}
                className="p-2 -ml-2 rounded-full hover:bg-white/10 text-neutral-300 hover:text-white transition cursor-pointer"
                aria-label="Back to language selection"
              >
                <ChevronLeft size={22} />
              </button>
            ) : (
              <BrandLogo size={36} className="shadow-md" />
            )}
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#1ed760]">
                Step {step} / 2 
              </p>
              <h1 className="text-base sm:text-xl font-black tracking-tight text-white">
                {step === 1 ? 'What languages do you listen to?' : 'Choose your favorite artists'}
              </h1>
            </div>
          </div>

          {userProfile?.onboardingCompleted && (
            <button
              type="button"
              onClick={() => router.push('/musics')}
              className="text-xs font-bold text-neutral-400 hover:text-white px-3 py-1.5 rounded-lg border border-white/15 hover:border-white/40 transition cursor-pointer"
            >
              Cancel
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 pb-32">
        {error && (
          <div className="mb-6 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-semibold">
            {error}
          </div>
        )}

        {/* ============================================================
            STEP 1: LANGUAGE SELECTION (Matches Attached Image 1)
        ============================================================ */}
        {step === 1 && (
          <div className="space-y-6">
            <p className="text-sm text-neutral-300">
              Pick one or more languages from Indian and international music. Your first selection
              sets your primary home feed.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {SUPPORTED_LANGUAGES.map((lang) => {
                const selected = selectedLanguages.includes(lang.id);
                const isPrimary = selectedLanguages[0] === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => toggleLanguage(lang.id)}
                    style={{ background: lang.cardBg }}
                    className={`group relative rounded-xl px-4 py-4 h-[92px] text-left overflow-hidden flex items-center justify-between transition-all duration-200 cursor-pointer border ${
                      selected
                        ? 'border-[#1ed760] ring-1 ring-[#1ed760] shadow-[0_8px_24px_rgba(30,215,96,0.22)]'
                        : 'border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="relative z-10 min-w-0 pr-2 flex flex-col justify-center">
                      <span className="text-base sm:text-lg font-black text-white leading-tight truncate">
                        {lang.nativeLabel}
                      </span>
                      <span className="text-xs font-semibold text-white/75 mt-0.5 truncate">
                        {lang.label}
                        {isPrimary ? ' • Primary' : ''}
                      </span>
                    </div>

                    <span
                      aria-hidden="true"
                      className="text-4xl sm:text-5xl font-black text-white/25 group-hover:text-white/35 transition select-none shrink-0 leading-none"
                    >
                      {lang.glyph}
                    </span>

                    {selected && (
                      <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#1ed760] text-black flex items-center justify-center shadow">
                        <Check size={12} strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ============================================================
            STEP 2: FAVORITE ARTISTS (Top 20 + 5 Related on Select + Endless Scroll + Search)
        ============================================================ */}
        {step === 2 && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-neutral-300">
                Tap an artist to select them and reveal 5 similar artists right below. Scroll down for more.
              </p>
              <span className="text-xs font-bold text-[#1ed760] shrink-0">
                {selectedArtists.length} selected
              </span>
            </div>

            {/* Search Input */}
            <div className="relative max-w-xl">
              <Search
                size={16}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any artist (e.g. Arijit Singh, Anirudh, Taylor Swift)..."
                className="w-full pl-11 pr-10 py-3 rounded-lg bg-[#242424] border border-white/10 focus:border-[#1ed760] focus:outline-none text-sm text-white placeholder-neutral-400 transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded text-neutral-400 hover:text-white hover:bg-white/10 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            {/* Selected Artists Strip */}
            {selectedArtists.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap py-2 border-y border-white/10">
                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mr-1">
                  Selected:
                </span>
                {selectedArtists.map((artist) => (
                  <button
                    key={`sel-${artist.id}`}
                    type="button"
                    onClick={() => toggleArtist(artist)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#1ed760]/15 border border-[#1ed760]/45 text-xs font-bold text-white hover:bg-rose-500/20 hover:border-rose-400 transition cursor-pointer"
                    title="Click to remove"
                  >
                    {artist.image ? (
                      <img
                        src={artist.image}
                        alt={artist.name}
                        className="w-4 h-4 rounded-full object-cover"
                      />
                    ) : (
                      <User size={12} />
                    )}
                    <span>{artist.name}</span>
                    <X size={12} className="text-neutral-300" />
                  </button>
                ))}
              </div>
            )}

            {/* Section label */}
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                <Sparkles size={13} className="text-[#1ed760]" />
                {debouncedQuery
                  ? `Search results for "${debouncedQuery}"`
                  : 'Top Artists for You'}
              </h2>
            </div>

            {/* Artist Grid */}
            {isFetchingArtists ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-4 sm:gap-5">
                {Array.from({ length: 20 }).map((_, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-2.5 p-3">
                    <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-white/10 animate-pulse" />
                    <div className="h-3.5 w-24 rounded bg-white/10 animate-pulse" />
                  </div>
                ))}
              </div>
            ) : displayedArtists.length > 0 ? (
              <div className="space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-4 sm:gap-5">
                  {displayedArtists.map((artist) => {
                    const artId = String(artist.id);
                    const isSelected = selectedArtistIds.has(artId);
                    const isLoadingRel = loadingRelatedFor === artId;

                    return (
                      <React.Fragment key={`pick-${artId}`}>
                        <button
                          type="button"
                          onClick={() => toggleArtist(artist)}
                          className={`group flex flex-col items-center text-center gap-2.5 p-3 rounded-2xl border transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-[#1ed760]/15 border-[#1ed760] shadow-[0_0_20px_rgba(30,215,96,0.16)]'
                              : 'bg-white/[0.03] hover:bg-white/[0.07] border-transparent hover:border-white/15'
                          }`}
                        >
                          <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden border-2 border-white/10 bg-[#1a1a1a]">
                            {artist.image ? (
                              <img
                                src={artist.image}
                                alt={artist.name}
                                className={`w-full h-full object-cover transition-transform duration-300 ${
                                  isSelected ? 'scale-105' : 'group-hover:scale-105'
                                }`}
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center">
                                <User size={32} className="text-neutral-500" />
                              </div>
                            )}

                            {isSelected && (
                              <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                                <div className="w-9 h-9 rounded-full bg-[#1ed760] text-black flex items-center justify-center shadow-lg">
                                  <Check size={20} strokeWidth={3} />
                                </div>
                              </div>
                            )}
                          </div>

                          <span
                            className={`text-xs sm:text-sm font-bold line-clamp-2 ${
                              isSelected ? 'text-[#1ed760]' : 'text-white'
                            }`}
                          >
                            {artist.name}
                          </span>
                        </button>

                        {/* Loading placeholders inline in the same grid while fetching 5 related artists */}
                        {isLoadingRel &&
                          Array.from({ length: 5 }).map((_, i) => (
                            <div
                              key={`rel-sk-${artId}-${i}`}
                              className="flex flex-col items-center gap-2.5 p-3"
                            >
                              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white/10 animate-pulse" />
                              <div className="h-3.5 w-20 rounded bg-white/10 animate-pulse" />
                            </div>
                          ))}
                      </React.Fragment>
                    );
                  })}

                  {!debouncedQuery &&
                    loadingMoreArtists &&
                    Array.from({ length: 5 }).map((_, idx) => (
                      <div key={`more-sk-${idx}`} className="flex flex-col items-center gap-2.5 p-3">
                        <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white/10 animate-pulse" />
                        <div className="h-3.5 w-20 rounded bg-white/10 animate-pulse" />
                      </div>
                    ))}
                </div>

                {!debouncedQuery && hasMoreArtists && (
                  <div ref={loadMoreSentinelRef} className="h-8 flex items-center justify-center">
                    {loadingMoreArtists && (
                      <span className="text-xs text-neutral-400">Loading more artists...</span>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="py-12 text-center">
                <p className="text-sm font-bold text-neutral-300">
                  No artists found matching &ldquo;{debouncedQuery}&rdquo;
                </p>
                <p className="text-xs text-neutral-500 mt-1">
                  Try another artist name or clear the search box to browse top artists.
                </p>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Sticky Action Footer */}
      <footer className="fixed bottom-0 left-0 right-0 z-30 bg-[#121212]/95 backdrop-blur-xl border-t border-white/10 px-4 sm:px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="text-xs text-neutral-400">
            {step === 1 ? (
              <span>
                {selectedLanguages.length > 0
                  ? `${selectedLanguages.length} language(s) chosen`
                  : 'Select at least 1 language'}
              </span>
            ) : (
              <span>
                {selectedArtists.length > 0
                  ? `${selectedArtists.length} favorite artist(s) selected`
                  : 'Select at least 1 artist'}
              </span>
            )}
          </div>

          {step === 1 ? (
            <button
              type="button"
              onClick={handleGoToArtists}
              disabled={selectedLanguages.length === 0}
              className="px-8 py-3 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] disabled:bg-white/15 disabled:text-neutral-500 text-black font-black text-sm transition cursor-pointer disabled:cursor-not-allowed"
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinishPreferences}
              disabled={saving || selectedArtists.length === 0}
              className="px-8 py-3 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] disabled:bg-white/15 disabled:text-neutral-500 text-black font-black text-sm transition cursor-pointer disabled:cursor-not-allowed flex items-center gap-2"
            >
              {saving && <Loader2 size={16} className="animate-spin" />}
              <span>{userProfile?.onboardingCompleted ? 'Save Preferences' : 'Done — Start Listening'}</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

export default function PreferencesPage() {
  return (
    <AuthGuard requireOnboarding={false}>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#121212] flex items-center justify-center">
            <Loader2 size={24} className="text-[#1ed760] animate-spin" />
          </div>
        }
      >
        <PreferencesContent />
      </Suspense>
    </AuthGuard>
  );
}
