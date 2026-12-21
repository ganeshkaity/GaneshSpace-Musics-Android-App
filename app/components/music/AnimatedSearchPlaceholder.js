"use client";

import React from 'react';

export default function AnimatedSearchPlaceholder({
  title = '',
  activeIndex = 0,
  visible = true,
  className = '',
}) {
  if (!visible || !title) return null;

  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute top-1/2 -translate-y-1/2 overflow-hidden flex items-center select-none ${className}`}
    >
      <style>{`
        @keyframes gsPlaceholderSlideUp {
          0% {
            opacity: 0;
            transform: translateY(100%);
          }
          100% {
            opacity: 1;
            transform: translateY(0%);
          }
        }
      `}</style>
      <span
        key={`${activeIndex}-${title}`}
        className="block w-full truncate will-change-transform"
        style={{
          animation: 'gsPlaceholderSlideUp 750ms cubic-bezier(0.22, 1, 0.36, 1) both',
        }}
      >
        {title}
      </span>
    </span>
  );
}
