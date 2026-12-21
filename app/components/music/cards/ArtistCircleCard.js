"use client";

import React from 'react';
import Link from 'next/link';
import { User } from 'lucide-react';

export default function ArtistCircleCard({ artist, fluid = false }) {
  if (!artist) return null;
  return (
    <Link
      href={`/musics/artist/${encodeURIComponent(artist.id)}`}
      className={`group flex flex-col items-center text-center gap-2.5 shrink-0 p-1.5 sm:p-2 rounded-2xl hover:bg-white/[0.04] transition ${
        fluid ? 'w-full min-w-0' : 'w-[124px] sm:w-[144px]'
      }`}
    >
      <div
        className={`relative rounded-full overflow-hidden border-2 border-white/10 group-hover:border-sky-400 shadow-lg transition-all duration-300 bg-[#151a25] ${
          fluid ? 'w-20 h-20 sm:w-24 sm:h-24' : 'w-24 h-24 sm:w-28 sm:h-28'
        }`}
      >
        {artist.image ? (
          <img
            src={artist.image}
            alt={artist.name}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <User size={34} className="text-sky-400/50" />
          </div>
        )}
      </div>
      <div className="w-full px-1">
        <p className="text-xs sm:text-sm font-bold text-white group-hover:text-sky-400 transition-colors truncate">
          {artist.name}
        </p>
        <p className="text-[10px] text-gray-400 uppercase tracking-wider">Artist</p>
      </div>
    </Link>
  );
}
