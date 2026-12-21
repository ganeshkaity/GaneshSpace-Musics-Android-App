"use client";

import React, { useEffect, useState } from 'react';
import { Youtube, ExternalLink } from 'lucide-react';

export default function YouTubeOfficialEmbed({ title, artist, autoLoad = false }) {
  const [videoId, setVideoId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [requested, setRequested] = useState(autoLoad);
  const [failed, setFailed] = useState(false);

  const query = `${title || ''} ${artist || ''} official audio`.trim();

  useEffect(() => {
    setVideoId(null);
    setFailed(false);
    setRequested(autoLoad);
  }, [query, autoLoad]);

  useEffect(() => {
    if (!requested || !query) return;
    let active = true;
    setLoading(true);
    setFailed(false);
    fetch(`/api/music/youtube?q=${encodeURIComponent(query)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (d?.success && d.videoId) {
          setVideoId(d.videoId);
        } else {
          setFailed(true);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requested, query]);

  return (
    <div className="w-full aspect-video rounded-xl overflow-hidden border border-white/10 bg-[#0b0e14] flex flex-col items-center justify-center">
      {videoId ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${videoId}`}
          title={title || 'YouTube Audio'}
          className="w-full h-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      ) : loading ? (
        <div className="text-center space-y-2 p-4">
          <div className="w-6 h-6 border-2 border-rose-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-gray-400">Resolving official YouTube video...</p>
        </div>
      ) : failed ? (
        <div className="text-center space-y-2 p-4">
          <p className="text-xs text-gray-400">Embedded video unavailable for this track.</p>
          <a
            href={`https://music.youtube.com/search?q=${encodeURIComponent(query)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-rose-600 text-white font-bold text-xs"
          >
            <ExternalLink size={13} /> Open on YouTube Music
          </a>
        </div>
      ) : (
        <div className="text-center space-y-3 p-4">
          <Youtube size={28} className="text-rose-500 mx-auto" />
          <p className="text-xs text-gray-300">Load Official YouTube Embed for this track</p>
          <button
            type="button"
            onClick={() => setRequested(true)}
            className="px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer transition"
          >
            Load Official Embed
          </button>
        </div>
      )}
    </div>
  );
}
