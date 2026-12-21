"use client";

import React from 'react';
import Link from 'next/link';
import { Disc3, ListMusic, ListPlus } from 'lucide-react';

export default function AlbumCard({ item, kind = 'album', trackCountPlacement = 'default' }) {
  if (!item) return null;
  const href =
    kind === 'playlist'
      ? item.isUserPlaylist
        ? `/musics/library?playlist=${encodeURIComponent(item.id)}`
        : `/musics/playlist/${encodeURIComponent(item.id)}`
      : `/musics/album/${encodeURIComponent(item.id)}`;

  const title = item.title || item.name || 'Untitled';
  const image = item.image || item.coverImage || '';
  const rawCount = Number(
    item.songCount ??
      item.trackCount ??
      item.songsCount ??
      item.count ??
      item.more_info?.song_count ??
      item.list_count ??
      (Array.isArray(item.tracks) ? item.tracks.length : 0) ??
      (Array.isArray(item.songs) ? item.songs.length : 0) ??
      0
  );
  const subtitleCountMatch =
    rawCount > 0 ? null : String(item.subtitle || '').match(/(\d+)\s*(?:songs?|tracks?)/i);
  const songCount = rawCount > 0 ? rawCount : subtitleCountMatch ? Number(subtitleCountMatch[1]) : 0;
  const countLabel =
    songCount > 0 ? `${songCount} ${songCount === 1 ? 'Track' : 'Tracks'}` : '';

  const showTopLeftCount = trackCountPlacement === 'cover' && songCount > 0;
  const subtitle =
    trackCountPlacement === 'subtitle'
      ? countLabel || (kind === 'playlist' ? 'Playlist' : 'Album')
      : item.subtitle || countLabel || (item.year ? `${item.year}` : '');
  const displaySubtitle = subtitle || (kind === 'playlist' ? 'Curated Playlist' : 'Album');

  return (
    <Link
      href={href}
      className="group relative flex flex-col w-[148px] sm:w-[172px] shrink-0 cursor-pointer select-none"
    >
      {/* Clean Square Artwork with Optional Top-Left Track Count */}
      <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-[#181818] mb-2">
        {showTopLeftCount && (
          <span className="absolute top-1.5 left-1.5 z-10 px-1.5 py-0.5 rounded bg-black/75 backdrop-blur-sm text-[10px] font-bold text-white leading-tight pointer-events-none">
            {countLabel}
          </span>
        )}
        {image ? (
          <img
            src={image}
            alt={title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[#1b1b1b]">
            {kind === 'playlist' ? (
              <ListMusic size={34} className="text-neutral-600" />
            ) : (
              <Disc3 size={34} className="text-neutral-600" />
            )}
          </div>
        )}
      </div>

      {/* Title + Subtitle + Bottom-Right Playlist+ Indicator Icon */}
      <div className="min-w-0">
        <h3
          className="text-xs sm:text-[13px] font-bold text-white group-hover:text-[#1ed760] truncate leading-snug transition-colors"
          title={title}
        >
          {title}
        </h3>

        <div className="flex items-center justify-between gap-1.5 mt-0.5">
          <p
            className="text-[11px] sm:text-xs text-neutral-400 truncate min-w-0 flex-1 leading-snug"
            title={displaySubtitle}
          >
            {displaySubtitle}
          </p>

          <span
            className="p-0.5 -mr-0.5 text-neutral-400 group-hover:text-[#1ed760] transition-colors shrink-0 inline-flex items-center justify-center"
            title={kind === 'playlist' ? 'Playlist' : 'Album'}
            aria-label={kind === 'playlist' ? 'Playlist' : 'Album'}
          >
            <ListPlus size={15} />
          </span>
        </div>
      </div>
    </Link>
  );
}
