"use client";

import React from 'react';

/**
 * Placeholder skeleton shown on Sign In / Sign Up while live Admin auth method flags load.
 */
export default function AuthMethodsSkeleton({ count = 2 }) {
  return (
    <div className="w-full" role="status" aria-busy="true">
      <span className="sr-only">Loading authentication options...</span>
      <div className="my-5 flex justify-center">
        <div className="h-3 w-5 rounded bg-white/10 animate-pulse" />
      </div>
      <div className="w-full space-y-2.5">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={`auth-sk-${idx}`}
            className="w-full h-[46px] rounded-full bg-white/[0.06] border border-white/10 animate-pulse flex items-center px-5 gap-4"
          >
            <div className="w-5 h-5 rounded-full bg-white/10 shrink-0" />
            <div className="h-3.5 w-40 mx-auto rounded bg-white/10" />
          </div>
        ))}
      </div>
    </div>
  );
}
