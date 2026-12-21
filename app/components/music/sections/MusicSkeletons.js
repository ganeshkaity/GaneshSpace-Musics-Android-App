"use client";

import React from 'react';

export function MusicCardSkeletonItem() {
  return (
    <div className="w-[148px] sm:w-[172px] shrink-0 space-y-2">
      <div className="aspect-square w-full rounded bg-white/10 animate-pulse" />
      <div className="space-y-1.5">
        <div className="h-3.5 w-4/5 rounded bg-white/10 animate-pulse" />
        <div className="h-2.5 w-3/5 rounded bg-white/5 animate-pulse" />
      </div>
    </div>
  );
}

export function MusicArtistSkeletonItem() {
  return (
    <div className="w-[124px] sm:w-[144px] shrink-0 flex flex-col items-center gap-2.5 p-2">
      <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white/10 animate-pulse" />
      <div className="h-3 w-20 rounded bg-white/10 animate-pulse" />
      <div className="h-2 w-12 rounded bg-white/5 animate-pulse" />
    </div>
  );
}

export function MusicCarouselSkeleton({ count = 6 }) {
  return (
    <div className="flex gap-3 sm:gap-4 overflow-hidden pb-2">
      {Array.from({ length: count }).map((_, idx) => (
        <MusicCardSkeletonItem key={idx} />
      ))}
    </div>
  );
}

export function MusicArtistRowSkeleton({ count = 8 }) {
  return (
    <div className="flex gap-4 overflow-hidden pb-2">
      {Array.from({ length: count }).map((_, idx) => (
        <MusicArtistSkeletonItem key={idx} />
      ))}
    </div>
  );
}

export function MusicDetailSkeleton() {
  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 md:pt-6 space-y-8">
      {/* Top Bar: Back + Home + Actions */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="h-8 w-20 rounded-lg bg-white/10 animate-pulse" />
          <div className="h-8 w-16 rounded-lg bg-white/10 animate-pulse" />
        </div>
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-lg bg-white/10 animate-pulse" />
          <div className="w-9 h-9 rounded-lg bg-white/10 animate-pulse" />
        </div>
      </div>

      {/* 2-Column Editorial Detail Layout (Cover/Meta Left | Open Tracklist Right) */}
      <div className="flex flex-col md:grid md:grid-cols-12 md:gap-10 gap-6 items-start">
        <div className="md:col-span-5 w-full space-y-5">
          <div className="flex justify-center md:justify-start">
            <div className="w-56 h-56 sm:w-64 sm:h-64 md:w-full md:max-w-[330px] aspect-square rounded-xl bg-white/10 animate-pulse" />
          </div>

          <div className="space-y-3">
            <div className="h-8 w-4/5 rounded-lg bg-white/15 animate-pulse" />
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded-full bg-[#1ed760]/30 animate-pulse" />
              <div className="h-3.5 w-40 rounded bg-white/10 animate-pulse" />
            </div>
            <div className="h-3 w-1/2 rounded bg-white/[0.07] animate-pulse" />
          </div>

          {/* Icon Toolbar Left + Green Play Circle Right */}
          <div className="flex items-center justify-between py-1">
            <div className="flex items-center gap-4">
              <div className="w-8 h-10 rounded-md bg-white/10 animate-pulse" />
              <div className="w-6 h-6 rounded-md bg-white/10 animate-pulse" />
              <div className="w-6 h-6 rounded-md bg-white/10 animate-pulse" />
              <div className="w-6 h-6 rounded-md bg-white/10 animate-pulse" />
            </div>
            <div className="flex items-center gap-4">
              <div className="w-6 h-6 rounded-md bg-white/10 animate-pulse" />
              <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#1ed760]/30 animate-pulse" />
            </div>
          </div>
        </div>

        <div className="md:col-span-7 w-full space-y-2.5">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={`det-sk-${idx}`} className="flex items-center gap-3.5 py-2 px-2">
              <div className="w-12 h-12 rounded-md bg-white/10 animate-pulse shrink-0" />
              <div className="flex-1 space-y-2 min-w-0">
                <div className="h-3.5 w-3/5 rounded bg-white/10 animate-pulse" />
                <div className="h-2.5 w-2/5 rounded bg-white/[0.06] animate-pulse" />
              </div>
              <div className="w-8 h-3 rounded bg-white/[0.06] animate-pulse shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function NavbarSkeletonBar({ overlay = false }) {
  return (
    <div
      className={`${
        overlay ? 'fixed top-0 left-0 right-0 z-40' : 'relative z-40 border-b border-white/10 bg-[#121212]/90'
      } w-full h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4`}
    >
      <div className="flex items-center gap-4 min-w-0">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-full bg-[#1ed760]/25 animate-pulse" />
          <div className="h-4 w-32 rounded bg-white/15 animate-pulse" />
        </div>
        <div className="hidden md:flex items-center gap-4 ml-3">
          <div className="h-3.5 w-14 rounded bg-white/10 animate-pulse" />
          <div className="h-3.5 w-16 rounded bg-white/10 animate-pulse" />
          <div className="h-3.5 w-14 rounded bg-white/10 animate-pulse" />
        </div>
      </div>

      <div className="hidden sm:block h-9 w-64 lg:w-96 rounded-lg bg-white/[0.08] animate-pulse" />

      <div className="flex items-center gap-2.5 shrink-0">
        <div className="w-8 h-8 rounded-lg bg-white/10 animate-pulse" />
        <div className="w-8 h-8 rounded-full bg-[#1ed760]/25 animate-pulse" />
      </div>
    </div>
  );
}

export function MusicHomeSkeleton() {
  return (
    <div className="min-h-screen bg-[#121212] text-white pb-28 overflow-x-clip" role="status" aria-busy="true">
      <span className="sr-only">Loading GaneshSpace Music...</span>
      <NavbarSkeletonBar overlay />

      {/* Hero Banner Skeleton matching Mobile & Full-Viewport Desktop Heights */}
      <section
        className="relative w-full h-[74svh] min-h-[420px] max-h-[600px] sm:h-[calc(100vh-44px)] sm:min-h-[540px] sm:max-h-none overflow-hidden bg-[#121212]"
        style={{
          background:
            'radial-gradient(ellipse 68% 82% at 22% 38%, rgba(20, 66, 43, 0.35) 0%, rgba(14, 34, 24, 0.2) 48%, #121212 100%)',
        }}
      >
        {/* Desktop Hero Content Skeleton */}
        <div className="hidden sm:flex max-w-7xl mx-auto px-6 lg:px-8 h-full items-center sm:pt-6">
          <div className="max-w-xl w-full space-y-4">
            <div className="h-3 w-28 rounded bg-[#1ed760]/30 animate-pulse" />
            <div className="space-y-2.5">
              <div className="h-11 w-80 max-w-full rounded-lg bg-white/15 animate-pulse" />
              <div className="h-11 w-56 max-w-full rounded-lg bg-white/10 animate-pulse" />
            </div>
            <div className="space-y-2 pt-1">
              <div className="h-3.5 w-96 max-w-full rounded bg-white/10 animate-pulse" />
              <div className="h-3.5 w-72 max-w-full rounded bg-white/[0.06] animate-pulse" />
            </div>
            <div className="pt-3 flex items-center gap-3">
              <div className="h-11 w-28 rounded-full bg-[#1ed760]/30 animate-pulse" />
              <div className="h-11 w-24 rounded-full bg-white/10 animate-pulse" />
              <div className="w-9 h-9 rounded-full bg-white/[0.07] animate-pulse" />
              <div className="w-9 h-9 rounded-full bg-white/[0.07] animate-pulse" />
            </div>
          </div>
        </div>

        {/* Mobile Hero Content Skeleton */}
        <div className="sm:hidden h-full flex flex-col justify-end px-4 pb-8">
          <div className="flex items-end justify-between gap-3">
            <div className="flex-1 space-y-2 min-w-0">
              <div className="h-3 w-24 rounded bg-[#1ed760]/30 animate-pulse" />
              <div className="h-7 w-52 rounded-md bg-white/15 animate-pulse" />
              <div className="h-3 w-64 max-w-full rounded bg-white/10 animate-pulse" />
            </div>
            <div className="flex flex-col items-center gap-2.5 shrink-0">
              <div className="w-11 h-11 rounded-full bg-white/10 animate-pulse" />
              <div className="w-12 h-12 rounded-full bg-[#1ed760]/30 animate-pulse" />
            </div>
          </div>
        </div>
      </section>

      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-2 sm:pt-3 space-y-9 sm:space-y-10">
        {/* Language Strip Skeleton */}
        <div className="border-b border-white/10 flex items-center gap-5 pb-2.5 overflow-hidden">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={`lang-sk-${idx}`} className="h-4 w-14 rounded bg-white/10 animate-pulse shrink-0" />
          ))}
        </div>

        {/* Carousel Sections */}
        <section className="space-y-4">
          <div className="h-6 w-36 rounded-md bg-white/15 animate-pulse" />
          <MusicCarouselSkeleton count={7} />
        </section>

        <section className="space-y-4">
          <div className="h-6 w-48 rounded-md bg-white/15 animate-pulse" />
          <MusicCarouselSkeleton count={7} />
        </section>

        <section className="space-y-4">
          <div className="h-6 w-40 rounded-md bg-white/15 animate-pulse" />
          <MusicArtistRowSkeleton count={8} />
        </section>
      </main>
    </div>
  );
}

export function MusicGenericPageSkeleton() {
  return (
    <div className="min-h-screen bg-[#121212] text-white pb-28 overflow-x-clip" role="status" aria-busy="true">
      <span className="sr-only">Loading GaneshSpace Music page...</span>
      <NavbarSkeletonBar />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-white/10 animate-pulse shrink-0" />
            <div className="space-y-2.5">
              <div className="h-3 w-24 rounded bg-[#1ed760]/30 animate-pulse" />
              <div className="h-7 w-48 sm:w-64 rounded-md bg-white/15 animate-pulse" />
              <div className="h-3 w-40 rounded bg-white/[0.07] animate-pulse" />
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-24 rounded-lg bg-[#1ed760]/25 animate-pulse" />
            <div className="h-9 w-24 rounded-lg bg-white/10 animate-pulse" />
          </div>
        </div>

        <section className="space-y-4">
          <div className="h-5 w-36 rounded bg-white/15 animate-pulse" />
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
            {Array.from({ length: 10 }).map((_, idx) => (
              <div key={`gen-card-${idx}`} className="space-y-2">
                <div className="aspect-square w-full rounded-lg bg-white/10 animate-pulse" />
                <div className="h-3.5 w-4/5 rounded bg-white/10 animate-pulse" />
                <div className="h-2.5 w-3/5 rounded bg-white/[0.06] animate-pulse" />
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

export function MusicRouteSkeleton({ pathname = '/' }) {
  const clean = String(pathname || '/').toLowerCase();
  if (
    clean.startsWith('/musics/album/') ||
    clean.startsWith('/musics/playlist/') ||
    clean.startsWith('/musics/song/')
  ) {
    return (
      <div className="min-h-screen bg-[#121212] text-white pb-24" role="status" aria-busy="true">
        <span className="sr-only">Loading music details...</span>
        <MusicDetailSkeleton />
      </div>
    );
  }
  if (clean === '/' || clean === '/musics' || clean === '/musics/') {
    return <MusicHomeSkeleton />;
  }
  return <MusicGenericPageSkeleton />;
}
