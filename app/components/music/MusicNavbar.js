"use client";

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
  Search,
  SlidersHorizontal,
  ArrowLeft,
  Heart,
  ListMusic,
  X,
  Compass,
  Home,
  User,
  Menu,
  Sparkles,
  Users,
  Clock,
  LogOut,
  Disc3,
  Settings,
  FileText,
  Shield,
  Trash2,
  Mail,
  Mic,
  BarChart3,
} from 'lucide-react';
import { useMusicPlayer } from '../../context/MusicPlayerContext';
import { useAuth } from '../../context/AuthContext';
import { usePwaInstall } from '../../context/PwaInstallContext';
import BrandLogo from './BrandLogo';
import SearchSuggestionsDropdown, { useSearchAutocomplete } from './SearchSuggestionsDropdown';
import VoiceSearchModal from './VoiceSearchModal';
import AnimatedSearchPlaceholder from './AnimatedSearchPlaceholder';
import { useTrendingPlaceholderTitles } from '../../lib/music/useTrendingPlaceholderTitles';

export default function MusicNavbar({
  initialQuery = '',
  onOpenSearchFocus,
  transparent = false,
  hideBrand = false,
}) {
  const router = useRouter();
  const pathname = usePathname() || '/musics';
  const isSearchPage = pathname.startsWith('/musics/search');
  const { currentUser, userProfile, logout } = useAuth();
  const uid = currentUser?.uid || '';
  const { settings, setSettingsModalOpen, currentTrack, isPlaying, setIsExpanded, clearQueue } = useMusicPlayer();
  const { isInstalled, installReady } = usePwaInstall();

  const [query, setQuery] = useState(initialQuery);
  const [focused, setFocused] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [scrollGlassProgress, setScrollGlassProgress] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { currentTitle: trendingPlaceholderTitle, activeIndex: trendingPlaceholderIdx } =
    useTrendingPlaceholderTitles({
      language: settings?.preferredLanguage || userProfile?.preferredLanguage || 'hindi',
      artworkSource: settings?.artworkSource || 'jiosaavn',
      isTyping: Boolean(query.trim().length > 0),
      intervalMs: 5500,
    });

  const {
    matchingHistory,
    suggestions,
    loadingSuggest,
    recordSearch,
    clearHistory,
  } = useSearchAutocomplete({
    uid,
    query,
    artworkSource: settings?.artworkSource || 'jiosaavn',
    enabled: !isSearchPage && focused,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onScroll = () => {
      const y = window.scrollY || 0;
      setScrolled(y > 18);
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const target15Pct = Math.max(80, maxScroll * 0.15);
      setScrollGlassProgress(Math.min(1, Math.max(0, y / target15Pct)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [pathname]);

  useEffect(() => {
    setQuery(initialQuery);
    if (isSearchPage) setMobileSearchOpen(false);
  }, [initialQuery, isSearchPage]);

  const openMobileMenu = () => setMobileMenuOpen(true);

  const closeMobileMenu = () => setMobileMenuOpen(false);

  useEffect(() => {
    if (!mobileMenuOpen || typeof document === 'undefined') return undefined;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeMobileMenu();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const focusPageSearchBar = () => {
    if (onOpenSearchFocus) onOpenSearchFocus();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gs_focus_search_page_input'));
    }
  };

  const handleStepBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/musics');
    }
  };

  const submitSearch = (qText) => {
    const clean = (qText ?? query).trim();
    if (!clean) return;
    recordSearch(clean);
    setFocused(false);
    setMobileSearchOpen(false);
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    router.push(`/musics/search?q=${encodeURIComponent(clean)}`);
  };

  const renderSearchForm = (autoFocusMobile = false) => (
    <div className="relative w-full">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitSearch();
        }}
        className="relative group"
      >
        <Search
          size={15}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 z-10 text-neutral-400 group-focus-within:text-[#1ed760] transition-colors pointer-events-none"
        />
        <input
          type="text"
          autoFocus={autoFocusMobile}
          value={query}
          onFocus={() => {
            setFocused(true);
            if (onOpenSearchFocus) onOpenSearchFocus();
          }}
          onBlur={() => setTimeout(() => setFocused(false), 180)}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={trendingPlaceholderTitle ? '' : 'What do you want to listen to?'}
          className="w-full pl-10 pr-9 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.13] focus:bg-white/[0.16] border border-white/[0.15] focus:border-[#1ed760]/60 text-xs sm:text-sm text-white placeholder-neutral-300/75 focus:outline-none transition-all backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
        />
        <AnimatedSearchPlaceholder
          title={trendingPlaceholderTitle}
          activeIndex={trendingPlaceholderIdx}
          visible={!query && Boolean(trendingPlaceholderTitle)}
          className="left-10 right-9 h-5 text-xs sm:text-sm text-neutral-300/75"
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded text-neutral-400 hover:text-white cursor-pointer"
            aria-label="Clear search"
          >
            <X size={13} />
          </button>
        ) : (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setFocused(false);
              setVoiceModalOpen(true);
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-neutral-300 hover:text-[#1ed760] transition cursor-pointer"
            title="Voice Search"
            aria-label="Voice Search"
          >
            <Mic size={15} />
          </button>
        )}
      </form>

      {focused && (
        <SearchSuggestionsDropdown
          uid={uid}
          query={query}
          matchingHistory={matchingHistory}
          suggestions={suggestions}
          loadingSuggest={loadingSuggest}
          onSelectQuery={(text) => {
            setQuery(text);
            submitSearch(text);
          }}
          onClearHistory={clearHistory}
          onClose={() => {
            setFocused(false);
            setMobileSearchOpen(false);
          }}
        />
      )}
    </div>
  );

  const normalizedPathname = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  const isMusicHome = normalizedPathname === '/musics' || normalizedPathname === '/';
  const isExplore = normalizedPathname.startsWith('/musics/search') || normalizedPathname.startsWith('/musics/mood');
  const isLibrary = normalizedPathname.startsWith('/musics/library');

  return (
    <>
    <header
      className={`${
        isMusicHome
          ? 'fixed top-0 left-0 right-0 z-40 w-full transition-all duration-300'
          : transparent
            ? 'relative z-40 w-full bg-transparent'
            : `relative z-40 w-full transition-colors duration-300 ${
                scrolled
                  ? 'bg-black/40 backdrop-blur-xl border-b border-white/[0.12] shadow-lg'
                  : 'bg-white/[0.04] backdrop-blur-md border-b border-white/[0.08]'
              }`
      }`}
      style={
        isMusicHome
          ? mobileSearchOpen
            ? {
                backgroundColor: 'rgba(10, 14, 12, 0.85)',
                backdropFilter: 'blur(18px)',
                WebkitBackdropFilter: 'blur(18px)',
                borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
                boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
              }
            : {
                backgroundColor:
                  scrollGlassProgress > 0.01
                    ? `rgba(0, 0, 0, ${(0.42 * scrollGlassProgress).toFixed(3)})`
                    : 'rgba(0, 0, 0, 0)',
                backdropFilter:
                  scrollGlassProgress > 0.02
                    ? `blur(${(18 * scrollGlassProgress).toFixed(1)}px)`
                    : 'none',
                WebkitBackdropFilter:
                  scrollGlassProgress > 0.02
                    ? `blur(${(18 * scrollGlassProgress).toFixed(1)}px)`
                    : 'none',
                borderBottom: `1px solid rgba(255, 255, 255, ${(0.12 * scrollGlassProgress).toFixed(3)})`,
                boxShadow:
                  scrollGlassProgress > 0.1
                    ? `0 10px 30px rgba(0, 0, 0, ${(0.35 * scrollGlassProgress).toFixed(3)})`
                    : 'none',
              }
          : undefined
      }
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-12 md:h-14 flex items-center justify-between gap-3 md:gap-6">
        {/* LEFT: Icon-only Back (no Home button) + Brand name (no logo when Back is present) */}
        <div className="flex items-center gap-2 shrink-0 min-w-0">
          {!isMusicHome && (
            <button
              type="button"
              onClick={handleStepBack}
              className="w-9 h-9 -ml-1.5 flex items-center justify-center text-white/90 hover:text-white transition cursor-pointer shrink-0 active:scale-95"
              title="Go Back"
              aria-label="Go Back"
            >
              <ArrowLeft size={21} />
            </button>
          )}

          {(!hideBrand || isMusicHome) && (
            <Link
              href="/musics"
              className="flex items-center gap-2.5 group shrink-0"
            >
              {isMusicHome && <BrandLogo size={28} className="shadow-md" />}
              <div className="leading-none">
                <span className="text-sm md:text-base font-black tracking-tight text-white block">
                  GaneshSpace <span className="text-[#1ed760]">Music</span>
                </span>
              </div>
            </Link>
          )}
        </div>

        {/* CENTER (Desktop): Clean Underline Tab Bar + Glass Search */}
        <div className="hidden md:flex items-center gap-6 flex-1 min-w-0 justify-end">
          <nav aria-label="Music Sections" className="flex items-center gap-5 shrink-0 h-14">
            <Link
              href="/musics/search"
              className={`h-full flex items-center gap-1.5 text-xs font-bold border-b-2 transition ${
                isExplore
                  ? 'border-[#1ed760] text-white'
                  : 'border-transparent text-neutral-400 hover:text-white'
              }`}
            >
              <Compass size={14} />
              <span>Explore</span>
            </Link>
            <Link
              href="/musics/library"
              className={`h-full flex items-center gap-1.5 text-xs font-bold border-b-2 transition ${
                isLibrary
                  ? 'border-[#1ed760] text-white'
                  : 'border-transparent text-neutral-400 hover:text-white'
              }`}
            >
              <ListMusic size={14} />
              <span>Library</span>
            </Link>
          </nav>

          {!isSearchPage ? (
            <div className="flex-1 max-w-md min-w-0">{renderSearchForm(false)}</div>
          ) : (
            <button
              type="button"
              onClick={focusPageSearchBar}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1ed760]/15 hover:bg-[#1ed760]/25 border border-[#1ed760]/35 text-xs font-bold text-[#1ed760] transition cursor-pointer"
              title="Focus Search Bar"
            >
              <Search size={14} />
              <span>Search</span>
            </button>
          )}
        </div>

        {/* RIGHT */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Mobile Search Icon (< md) */}
          <button
            type="button"
            onClick={() => {
              if (isSearchPage) {
                focusPageSearchBar();
              } else {
                setMobileSearchOpen((o) => !o);
              }
            }}
            className={`md:hidden w-9 h-9 flex items-center justify-center transition cursor-pointer ${
              !isSearchPage && mobileSearchOpen
                ? 'text-[#1ed760]'
                : 'text-white/90 hover:text-white'
            }`}
            title={isSearchPage ? 'Focus Search Bar' : 'Toggle Search'}
            aria-label={isSearchPage ? 'Focus Search Bar' : 'Toggle Search'}
          >
            {!isSearchPage && mobileSearchOpen ? <X size={19} /> : <Search size={19} />}
          </button>

          {/* Desktop Quick Actions (hidden on mobile < md) */}
          <Link
            href="/musics/library?tab=favorites"
            className="hidden md:flex items-center justify-center w-8 h-8 rounded-lg bg-white/[0.10] hover:bg-white/[0.18] backdrop-blur-md border border-white/[0.16] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] text-white hover:text-rose-400 transition"
            title="Favorites"
          >
            <Heart size={15} />
          </Link>

          {currentUser && (() => {
            const firstLetter = (
              userProfile?.avatarLetter ||
              userProfile?.displayName ||
              currentUser.displayName ||
              currentUser.email ||
              'U'
            )
              .trim()
              .charAt(0)
              .toUpperCase();
            const isProfileActive = pathname.startsWith('/profile');
            const avatarUrl = userProfile?.photoURL || currentUser.photoURL;
            const firstName = (
              userProfile?.displayName ||
              currentUser.displayName ||
              'Profile'
            ).split(' ')[0];

            return (
              <>
                {/* Mobile (< md): pure circle with first letter only, no outer container or photo */}
                <Link
                  href="/profile"
                  className={`flex md:hidden w-8 h-8 rounded-full bg-[#1ed760] text-black items-center justify-center text-xs font-black shrink-0 transition ${
                    isProfileActive ? 'ring-2 ring-white' : ''
                  }`}
                  title="Your Profile"
                  aria-label="Your Profile"
                >
                  {firstLetter}
                </Link>

                {/* Desktop (>= md): glassy profile pill */}
                <Link
                  href="/profile"
                  className={`hidden md:flex items-center gap-2 h-8 px-1.5 pr-3 rounded-full backdrop-blur-md border transition shrink-0 ${
                    isProfileActive
                      ? 'bg-[#1ed760]/20 border-[#1ed760] text-white'
                      : 'bg-white/[0.10] hover:bg-white/[0.18] border-white/[0.16] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] text-white'
                  }`}
                  title="Your Profile"
                >
                  {avatarUrl && !userProfile?.avatarLetter ? (
                    <img
                      src={avatarUrl}
                      alt={userProfile?.displayName || currentUser.displayName || 'Profile'}
                      className="w-6 h-6 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-[#1ed760] text-black flex items-center justify-center text-[11px] font-black shrink-0">
                      {firstLetter}
                    </span>
                  )}
                  <span className="text-xs font-bold max-w-[90px] truncate">{firstName}</span>
                </Link>
              </>
            );
          })()}

          {/* Mobile 3-Bar Hamburger Menu Icon (< md) */}
          <button
            type="button"
            onClick={openMobileMenu}
            className="md:hidden w-9 h-9 flex items-center justify-center text-white/90 hover:text-white transition cursor-pointer shrink-0"
            title="Open Menu"
            aria-label="Open Navigation Menu"
            aria-expanded={mobileMenuOpen}
          >
            <Menu size={20} />
          </button>
        </div>
      </div>

      {/* Expandable Mobile Search Row (hidden on /musics/search so only the page search bar appears) */}
      {mobileSearchOpen && !isSearchPage && (
        <div className="md:hidden px-3 pb-3 pt-1.5 border-t border-white/[0.06] bg-transparent">
          {renderSearchForm(true)}
        </div>
      )}
    </header>

      {/* Mobile Slide-Over Sidebar Drawer (Portaled to body above player dock) */}
      {mounted &&
        createPortal(
          <div
            aria-hidden={!mobileMenuOpen}
            style={{ zIndex: 250 }}
            className={`md:hidden fixed inset-0 z-[250] overscroll-contain overflow-hidden flex justify-end transition-opacity duration-200 ease-out ${
              mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
            }`}
          >
        <div
          className="fixed inset-0 bg-black/65 backdrop-blur-sm"
          onClick={() => closeMobileMenu()}
        />
        <aside
          aria-label="Mobile Navigation"
          className={`relative z-10 w-[82vw] max-w-[320px] h-[100dvh] bg-[#121212] border-l border-white/10 shadow-2xl flex flex-col justify-between overflow-y-auto overscroll-contain transform transition-transform duration-200 ease-out ${
            mobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
            <div>
              {/* Drawer Header */}
              <div className="flex items-center justify-between px-4 py-4 border-b border-white/10">
                <Link
                  href="/musics"
                  onClick={closeMobileMenu}
                  className="flex items-center gap-2.5"
                >
                  <BrandLogo size={28} />
                  <span className="text-sm font-black tracking-tight text-white">
                    GaneshSpace <span className="text-[#1ed760]">Music</span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => closeMobileMenu()}
                  className="p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                  aria-label="Close Menu"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Account Card */}
              {currentUser && (
                <Link
                  href="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="mx-3 mt-3 p-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 flex items-center gap-3 transition"
                >
                  <span className="w-9 h-9 rounded-full bg-[#1ed760] text-black flex items-center justify-center text-sm font-black shrink-0">
                    {(
                      userProfile?.avatarLetter ||
                      userProfile?.displayName ||
                      currentUser.displayName ||
                      currentUser.email ||
                      'U'
                    )
                      .trim()
                      .charAt(0)
                      .toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white truncate">
                      {userProfile?.displayName || currentUser.displayName || 'Listener'}
                    </p>
                    <p className="text-[11px] text-neutral-400 truncate">View Profile</p>
                  </div>
                </Link>
              )}

              {/* Pages & Options */}
              <nav className="p-3 space-y-1">
                <p className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                  Browse
                </p>
                {[
                  { href: '/musics', label: 'Home', icon: Home, active: isMusicHome },
                  { href: '/musics/search', label: 'Explore & Search', icon: Compass, active: isExplore },
                  { href: '/musics/library', label: 'Your Library', icon: ListMusic, active: isLibrary },
                  { href: '/musics/library?tab=favorites', label: 'Favorites', icon: Heart, active: false },
                  { href: '/musics/library?tab=recent', label: 'Recently Played', icon: Clock, active: false },
                  { href: '/musics/library?tab=artists', label: 'Followed Artists', icon: Users, active: false },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition ${
                        item.active
                          ? 'bg-[#1ed760]/15 text-[#1ed760]'
                          : 'text-neutral-200 hover:bg-white/[0.07] hover:text-white'
                      }`}
                    >
                      <Icon size={17} />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}

                <p className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                  Personalization &amp; Settings
                </p>

                <Link
                  href="/preferences"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition ${
                    pathname.startsWith('/preferences')
                      ? 'bg-[#1ed760]/15 text-[#1ed760]'
                      : 'text-neutral-200 hover:bg-white/[0.07] hover:text-white'
                  }`}
                >
                  <Sparkles size={17} />
                  <span>Taste &amp; Favorite Artists</span>
                </Link>

                <Link
                  href="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition ${
                    pathname.startsWith('/profile')
                      ? 'bg-[#1ed760]/15 text-[#1ed760]'
                      : 'text-neutral-200 hover:bg-white/[0.07] hover:text-white'
                  }`}
                >
                  <User size={17} />
                  <span>Account &amp; Profile</span>
                </Link>

                <Link
                  href="/analytics"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition ${
                    pathname.startsWith('/analytics')
                      ? 'bg-[#1ed760]/15 text-[#1ed760]'
                      : 'text-neutral-200 hover:bg-white/[0.07] hover:text-white'
                  }`}
                >
                  <BarChart3 size={17} />
                  <span>Analytics</span>
                </Link>

                <Link
                  href="/setting"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition ${
                    pathname.startsWith('/setting')
                      ? 'bg-[#1ed760]/15 text-[#1ed760]'
                      : 'text-neutral-200 hover:bg-white/[0.07] hover:text-white'
                  }`}
                >
                  <Settings size={17} />
                  <span>Account Settings</span>
                </Link>

                <button
                  type="button"
                  onClick={() => {
                    closeMobileMenu();
                    setSettingsModalOpen(true);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-neutral-200 hover:bg-white/[0.07] hover:text-white transition text-left cursor-pointer"
                >
                  <SlidersHorizontal size={17} />
                  <span>Audio &amp; App Settings</span>
                </button>

                {currentTrack && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMobileMenu();
                      setIsExpanded(true);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-[#1ed760] bg-[#1ed760]/10 hover:bg-[#1ed760]/20 transition text-left cursor-pointer"
                  >
                    <Disc3 size={17} className={isPlaying ? 'animate-spin' : ''} />
                    <span className="truncate">Now Playing: {currentTrack.title}</span>
                  </button>
                )}

                <p className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                  Legal &amp; Support
                </p>

                <Link
                  href="/terms"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition ${
                    pathname.startsWith('/terms')
                      ? 'bg-[#1ed760]/15 text-[#1ed760]'
                      : 'text-neutral-200 hover:bg-white/[0.07] hover:text-white'
                  }`}
                >
                  <FileText size={17} />
                  <span>Terms &amp; Conditions</span>
                </Link>

                <Link
                  href="/privacy-policy"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition ${
                    pathname.startsWith('/privacy-policy')
                      ? 'bg-[#1ed760]/15 text-[#1ed760]'
                      : 'text-neutral-200 hover:bg-white/[0.07] hover:text-white'
                  }`}
                >
                  <Shield size={17} />
                  <span>Privacy Policy</span>
                </Link>

                <Link
                  href="/data-deletion"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition ${
                    pathname.startsWith('/data-deletion')
                      ? 'bg-[#1ed760]/15 text-[#1ed760]'
                      : 'text-neutral-200 hover:bg-white/[0.07] hover:text-white'
                  }`}
                >
                  <Trash2 size={17} />
                  <span>Data Deletion</span>
                </Link>

                <Link
                  href="/contact-us"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition ${
                    pathname.startsWith('/contact-us')
                      ? 'bg-[#1ed760]/15 text-[#1ed760]'
                      : 'text-neutral-200 hover:bg-white/[0.07] hover:text-white'
                  }`}
                >
                  <Mail size={17} />
                  <span>Contact Us</span>
                </Link>
              </nav>
            </div>

            {currentUser && (
              <div className="p-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={async () => {
                    setMobileMenuOpen(false);
                    clearQueue();
                    await logout();
                    router.replace('/login');
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-200 text-xs font-bold transition cursor-pointer"
                >
                  <LogOut size={15} />
                  <span>Log out</span>
                </button>
              </div>
            )}
          </aside>
        </div>,
        document.body
      )}

      <VoiceSearchModal
        isOpen={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        onResult={(spoken) => {
          setQuery(spoken);
          submitSearch(spoken);
        }}
      />
    </>
  );
}
