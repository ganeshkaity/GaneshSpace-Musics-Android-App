"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { MusicCardSkeletonItem } from './MusicSkeletons';
import HorizontalScrollWrapper from './HorizontalScrollWrapper';

export default function MusicSection({
  title,
  subtitle = '',
  icon: Icon = null,
  seeAllHref = '',
  enableExpandToggle = false,
  rows = 1,
  expandedGridClass = 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4 [&>*]:!w-full',
  horizontalClass = '',
  headerRight = null,
  onLoadMore = null,
  hasMore = false,
  loadingMore = false,
  loadingMoreNodes = null,
  children,
}) {
  const [expandedGrid, setExpandedGrid] = useState(false);
  const scrollRef = useRef(null);
  const sentinelRef = useRef(null);

  const handleHorizontalScroll = useCallback(() => {
    if (!onLoadMore || !hasMore || loadingMore || expandedGrid) return;
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 320) {
      onLoadMore();
    }
  }, [onLoadMore, hasMore, loadingMore, expandedGrid]);

  useEffect(() => {
    const childCount = React.Children.count(children);
    if (!onLoadMore || !hasMore || expandedGrid || childCount === 0) return undefined;
    const container = scrollRef.current;
    const sentinel = sentinelRef.current;
    if (!container || !sentinel) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !loadingMore) {
          onLoadMore();
        }
      },
      {
        root: container,
        rootMargin: '0px 260px 0px 0px',
        threshold: 0.01,
      }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [onLoadMore, hasMore, loadingMore, expandedGrid, children]);

  const defaultMoreSkeletons = (
    <>
      <MusicCardSkeletonItem />
      <MusicCardSkeletonItem />
      <MusicCardSkeletonItem />
      <MusicCardSkeletonItem />
    </>
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            {Icon && <Icon size={18} className="text-sky-400 shrink-0" />}
            <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
              {title}
            </h2>
          </div>
          {subtitle && (
            <p className="text-xs text-gray-400">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {headerRight}
          {enableExpandToggle && (
            <button
              type="button"
              onClick={() => setExpandedGrid((e) => !e)}
              className="text-xs font-bold text-sky-400 hover:text-sky-300 flex items-center gap-0.5 cursor-pointer"
            >
              <span>{expandedGrid ? 'Show Row' : 'See All'}</span>
              <ChevronRight size={14} className={expandedGrid ? 'rotate-90 transition-transform' : ''} />
            </button>
          )}
          {seeAllHref && (
            <Link
              href={seeAllHref}
              className="text-xs font-bold text-sky-400 hover:text-sky-300 flex items-center gap-0.5"
            >
              <span>See All</span>
              <ChevronRight size={14} />
            </Link>
          )}
        </div>
      </div>

      {expandedGrid ? (
        <div className="space-y-4">
          <div className={`grid ${expandedGridClass}`}>
            {children}
          </div>
          {onLoadMore && hasMore && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={onLoadMore}
                disabled={loadingMore}
                className="px-5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
              >
                {loadingMore ? 'Loading more...' : 'Load More'}
              </button>
            </div>
          )}
        </div>
      ) : (
        <HorizontalScrollWrapper
          scrollRef={scrollRef}
          onScroll={handleHorizontalScroll}
          hasMore={Boolean(onLoadMore && hasMore)}
          className={
            rows === 2
              ? `grid grid-flow-col grid-rows-2 auto-cols-[180px] sm:auto-cols-[205px] gap-3 overflow-x-auto no-scrollbar smooth-scroll-gpu pb-2 -mx-1 px-1 ${horizontalClass}`
              : `flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar smooth-scroll-gpu pb-2 -mx-1 px-1 ${horizontalClass}`
          }
        >
          {children}
          {loadingMore && (loadingMoreNodes || defaultMoreSkeletons)}
          {onLoadMore && hasMore && (
            <div ref={sentinelRef} aria-hidden="true" className="w-4 shrink-0" />
          )}
        </HorizontalScrollWrapper>
      )}
    </section>
  );
}
