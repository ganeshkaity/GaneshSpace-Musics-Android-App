"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mic2, Maximize2, Minimize2, Sparkles, RefreshCw, Pause, Play } from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';

export default function LyricsPanel({ song, compact = false }) {
  const { currentTrack, currentTime, seekTo, settings, saveSettings } = useMusicPlayer();
  const targetSong = song || currentTrack;
  const isTrackingActiveSong = Boolean(targetSong && currentTrack && targetSong.id === currentTrack.id);

  const [lyricsData, setLyricsData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [lyricsError, setLyricsError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [syncPaused, setSyncPaused] = useState(false);
  const activeLineRef = useRef(null);
  const scrollContainerRef = useRef(null);

  useEffect(() => {
    setSyncPaused(false);
  }, [targetSong?.id]);

  useEffect(() => {
    if (!targetSong?.title) {
      setLyricsData(null);
      return;
    }
    let active = true;
    setLoading(true);
    setLyricsError(false);
    const params = new URLSearchParams({
      id: targetSong.id || '',
      title: targetSong.title || '',
      artist: targetSong.primaryArtistsText || '',
      album: targetSong.albumName || '',
      duration: String(targetSong.durationSec || 0),
    });
    if (retryCount > 0) params.set('refresh', 'true');
    fetch(`/api/music/lyrics?${params.toString()}`)
      .then((r) => {
        if (!r.ok) throw new Error('Failed');
        return r.json();
      })
      .then((d) => {
        if (active) setLyricsData(d?.lyrics || null);
      })
      .catch(() => {
        if (active) {
          setLyricsData(null);
          setLyricsError(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [targetSong?.id, targetSong?.title, targetSong?.primaryArtistsText, targetSong?.albumName, targetSong?.durationSec, retryCount]);

  const parsedLines = lyricsData?.parsedLines || [];
  const activeLineIndex = useMemo(() => {
    if (!isTrackingActiveSong || syncPaused || parsedLines.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < parsedLines.length; i += 1) {
      if (currentTime >= parsedLines[i].timeSec - 0.2) idx = i;
      else break;
    }
    return idx;
  }, [isTrackingActiveSong, syncPaused, parsedLines, currentTime]);

  useEffect(() => {
    if (!syncPaused && settings.lyricsAutoScroll && activeLineIndex >= 0 && activeLineRef.current && scrollContainerRef.current) {
      const container = scrollContainerRef.current;
      const el = activeLineRef.current;
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      const delta = eRect.top - cRect.top - (cRect.height / 2 - eRect.height / 2);
      container.scrollTo({
        top: Math.max(0, container.scrollTop + delta),
        behavior: 'smooth',
      });
    }
  }, [activeLineIndex, settings.lyricsAutoScroll, syncPaused]);

  const sizeClass =
    settings.lyricsFontSize === 'lg'
      ? 'text-lg sm:text-2xl leading-relaxed'
      : settings.lyricsFontSize === 'sm'
        ? 'text-xs sm:text-sm leading-relaxed'
        : 'text-sm sm:text-base leading-relaxed';

  const containerClass = fullscreen
    ? 'fixed inset-0 z-[130] bg-[#121212]/95 backdrop-blur-2xl p-6 sm:p-10 flex flex-col'
    : `rounded-xl bg-black/25 backdrop-blur-md border border-white/10 ${compact ? 'p-4 max-h-[55vh]' : 'p-5 sm:p-6 max-h-[68vh]'} flex flex-col`;

  return (
    <div className={containerClass}>
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.08] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-black text-white truncate">
              {lyricsData?.hasSynced ? 'Lyrics' : 'Lyrics'}
            </h4>
            {lyricsData?.source && lyricsData.source !== 'none' && (
              <span className="text-[10px] text-[#1ed760] font-semibold uppercase tracking-wider">
                {lyricsData.hasSynced
                  ? isTrackingActiveSong && syncPaused
                    ? 'Tracking'
                    : 'Paused'
                  : 'Plain Text'}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {lyricsData?.hasSynced && isTrackingActiveSong && (
            <button
              type="button"
              onClick={() => setSyncPaused((p) => !p)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wide cursor-pointer transition border ${
                syncPaused
                  ? 'bg-[#1ed760] text-black border-[#1ed760]'
                  : 'bg-white/[0.08] hover:bg-white/[0.15] text-white border-white/10'
              }`}
              title={syncPaused ? 'Resume live lyrics sync' : 'Pause live lyrics sync'}
            >
              {syncPaused ? <Play size={11} fill="currentColor" /> : <Pause size={11} fill="currentColor" />}
              <span className="hidden sm:inline">{syncPaused ? 'Resume' : 'Pause Sync'}</span>
            </button>
          )}
          {['sm', 'md', 'lg'].map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => saveSettings({ lyricsFontSize: sz })}
              className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase cursor-pointer transition ${
                settings.lyricsFontSize === sz
                  ? 'bg-[#1ed760] text-black'
                  : 'bg-white/[0.06] text-neutral-400 hover:text-white'
              }`}
              title={`Font size ${sz}`}
            >
              A{sz === 'lg' ? '+' : sz === 'sm' ? '-' : ''}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white cursor-pointer"
            title={fullscreen ? 'Exit Fullscreen Lyrics' : 'Fullscreen Lyrics'}
          >
            {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>
      </div>

      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto no-scrollbar pt-4 pr-2 space-y-2">
        {loading ? (
          <div className="space-y-3 py-6">
            {[75, 90, 60, 82, 70, 88].map((w, i) => (
              <div
                key={i}
                style={{ width: `${w}%` }}
                className="h-4 rounded bg-white/10 animate-pulse"
              />
            ))}
          </div>
        ) : parsedLines.length > 0 ? (
          <div className="space-y-2.5 py-2">
            {parsedLines.map((line, i) => {
              const isActive = i === activeLineIndex;
              return (
                <button
                  key={`${line.timeSec}-${i}`}
                  ref={isActive ? activeLineRef : null}
                  type="button"
                  onClick={() => {
                    if (isTrackingActiveSong) seekTo(line.timeSec);
                  }}
                  className={`block w-full text-left transition-all duration-200 rounded-lg px-2 py-1 ${sizeClass} ${
                    isTrackingActiveSong ? 'cursor-pointer hover:bg-white/5' : 'cursor-default'
                  } ${
                    isActive
                      ? 'text-white font-extrabold scale-[1.01] origin-left'
                      : i < activeLineIndex
                        ? 'text-neutral-500 font-medium'
                        : 'text-neutral-300/80 font-medium'
                  }`}
                >
                  {line.text}
                </button>
              );
            })}
          </div>
        ) : lyricsData?.plainLyrics ? (
          <pre className={`whitespace-pre-wrap font-sans text-gray-200 ${sizeClass}`}>
            {lyricsData.plainLyrics}
          </pre>
        ) : (
          <div className="py-10 text-center space-y-3">
            <Sparkles size={24} className="text-gray-500 mx-auto" />
            <p className="text-xs sm:text-sm font-semibold text-gray-300">
              {lyricsError
                ? 'Could not load lyrics due to a network error.'
                : 'No lyrics found for this track yet.'}
            </p>
            <button
              type="button"
              onClick={() => setRetryCount((c) => c + 1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#242424] hover:bg-[#323232] border border-white/10 text-xs font-bold text-white transition cursor-pointer"
            >
              <RefreshCw size={13} />
              <span>Load Again</span>
            </button>
          </div>
        )}

        {lyricsData?.copyright && (
          <p className="pt-4 text-[10px] text-gray-500 border-t border-white/5">
            {lyricsData.copyright}
          </p>
        )}
      </div>
    </div>
  );
}
