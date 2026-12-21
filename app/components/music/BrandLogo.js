"use client";

import React from 'react';

export default function BrandLogo({ size = 32, className = '', alt = 'GaneshSpace Music' }) {
  return (
    <span
      style={{ width: size, height: size }}
      className={`inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 select-none ${className}`}
    >
      <img
        src="/icons/musics_logo.png"
        alt={alt}
        width={size}
        height={size}
        className="w-full h-full object-cover scale-[1.54] pointer-events-none"
      />
    </span>
  );
}
