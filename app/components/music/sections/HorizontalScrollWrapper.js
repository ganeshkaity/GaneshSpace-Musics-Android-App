"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function HorizontalScrollWrapper({
  scrollRef,
  onScroll,
  className = '',
  hasMore = false,
  children,
}) {
  const [bounds, setBounds] = useState({ left: false, right: false });

  const updateBounds = useCallback(() => {
    const el = scrollRef?.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setBounds((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right }
    );
  }, [scrollRef]);

  useEffect(() => {
    const el = scrollRef?.current;
    if (!el) return undefined;
    updateBounds();

    const onResize = () => updateBounds();
    window.addEventListener('resize', onResize);

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateBounds);
      ro.observe(el);
    }
    let mo = null;
    if (typeof MutationObserver !== 'undefined') {
      mo = new MutationObserver(updateBounds);
      mo.observe(el, { childList: true });
    }

    return () => {
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [scrollRef, updateBounds]);

  const handleCombinedScroll = useCallback(
    (e) => {
      updateBounds();
      onScroll?.(e);
    },
    [updateBounds, onScroll]
  );

  const scrollByStep = (direction) => {
    const el = scrollRef?.current;
    if (!el) return;
    const step = Math.max(300, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  return (
    <div className="relative group/hscroll">
      {bounds.left && (
        <button
          type="button"
          onClick={() => scrollByStep(-1)}
          aria-label="Scroll left"
          className="hidden md:flex items-center justify-start pl-3 pr-9 absolute -left-1.5 top-0 bottom-2 z-20 opacity-0 group-hover/hscroll:opacity-100 bg-gradient-to-r from-[#121212] from-15% via-[#121212]/70 to-transparent text-white hover:text-[#1ed760] transition-opacity duration-200 cursor-pointer"
        >
          <ChevronLeft size={28} strokeWidth={2.4} />
        </button>
      )}

      <div ref={scrollRef} onScroll={handleCombinedScroll} className={className}>
        {children}
      </div>

      {(bounds.right || hasMore) && (
        <button
          type="button"
          onClick={() => scrollByStep(1)}
          aria-label="Scroll right"
          className="hidden md:flex items-center justify-end pr-3 pl-9 absolute -right-1.5 top-0 bottom-2 z-20 opacity-0 group-hover/hscroll:opacity-100 bg-gradient-to-l from-[#121212] from-15% via-[#121212]/70 to-transparent text-white hover:text-[#1ed760] transition-opacity duration-200 cursor-pointer"
        >
          <ChevronRight size={28} strokeWidth={2.4} />
        </button>
      )}
    </div>
  );
}
