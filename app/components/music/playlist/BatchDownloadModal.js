"use client";

import React, { useEffect, useRef, useState } from 'react';
import { X, Download, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

export default function BatchDownloadModal({
  isOpen,
  onClose,
  tracks = [],
  playlistTitle = 'Playlist',
}) {
  const [mode, setMode] = useState('all'); // 'all' | 'range'
  const [rangeStart, setRangeStart] = useState(1);
  const [rangeEnd, setRangeEnd] = useState(Math.max(1, tracks.length));
  const [rangeText, setRangeText] = useState('');

  const [downloading, setDownloading] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [totalToDownload, setTotalToDownload] = useState(0);
  const [currentTitle, setCurrentTitle] = useState('');
  const [completedCount, setCompletedCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const cancelRef = useRef(false);

  useEffect(() => {
    if (isOpen) {
      setRangeStart(1);
      setRangeEnd(Math.max(1, tracks.length));
      setRangeText(`1-${Math.max(1, tracks.length)}`);
      setDownloading(false);
      setCompletedCount(0);
      setFailedCount(0);
      setCurrentIdx(0);
      setCurrentTitle('');
      cancelRef.current = false;
    }
  }, [isOpen, tracks.length]);

  if (!isOpen) return null;

  const parseRangeIndices = () => {
    const total = tracks.length;
    if (total === 0) return [];
    if (mode === 'all') return tracks.map((t, i) => ({ track: t, pos: i + 1 }));

    let start = Number(rangeStart) || 1;
    let end = Number(rangeEnd) || total;

    const match = rangeText.trim().match(/^(\d+)\s*[-–:]\s*(\d+)$/);
    if (match) {
      start = Number(match[1]);
      end = Number(match[2]);
    }

    const s = Math.max(1, Math.min(start, end));
    const e = Math.min(total, Math.max(start, end));
    return tracks.slice(s - 1, e).map((t, idx) => ({ track: t, pos: s + idx }));
  };

  const selectedList = parseRangeIndices();

  const downloadSingleTrack = async (track) => {
    let streamUrl = track.streamUrl || track.itunesPreviewUrl || '';
    if (!streamUrl) {
      const r = await fetch(`/api/music/song/${encodeURIComponent(track.id)}`).then((x) => x.json());
      streamUrl = r?.song?.streamUrl || r?.song?.itunesPreviewUrl || '';
    }
    if (!streamUrl) throw new Error('Stream unavailable');

    const res = await fetch('/api/music/song-download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        streamUrl,
        title: track.title || 'Song',
        album: track.albumName || playlistTitle || '',
        releaseDate: track.releaseDate || track.year || '',
        artists: track.primaryArtistsText || '',
        imageUrl: track.image || '',
      }),
    });
    if (!res.ok) throw new Error('Download failed');

    const blob = await res.blob();
    const disp = res.headers.get('Content-Disposition') || '';
    const utfMatch = disp.match(/filename\*=UTF-8''([^;]+)/i);
    const clean = (s) => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim().replace(/\s+/g, '_');
    const fileName = utfMatch?.[1]
      ? decodeURIComponent(utfMatch[1])
      : `${clean(track.title)}_${clean(track.albumName || track.releaseDate || 'Single')}_${clean(
          track.primaryArtistsText || 'Artist'
        )}_GaneshSpace.m4a`;

    const dlUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(dlUrl);
  };

  const handleStartSequentialDownload = async () => {
    const queueList = parseRangeIndices();
    if (queueList.length === 0) return;

    cancelRef.current = false;
    setDownloading(true);
    setTotalToDownload(queueList.length);
    setCompletedCount(0);
    setFailedCount(0);

    for (let i = 0; i < queueList.length; i += 1) {
      if (cancelRef.current) break;
      const { track } = queueList[i];
      setCurrentIdx(i + 1);
      setCurrentTitle(track.title || `Track ${i + 1}`);
      try {
        await downloadSingleTrack(track);
        setCompletedCount((c) => c + 1);
      } catch {
        setFailedCount((f) => f + 1);
      }
      // Slight delay between browser downloads so Chrome allows sequential files cleanly
      if (i < queueList.length - 1 && !cancelRef.current) {
        await new Promise((r) => setTimeout(r, 450));
      }
    }

    setDownloading(false);
  };

  return (
    <div
      className="fixed inset-0 z-[140] bg-black/75 backdrop-blur-lg flex items-end sm:items-center justify-center sm:p-4"
      onClick={() => !downloading && onClose()}
    >
      <div
        className="w-full sm:max-w-md bg-[#121212] border-t sm:border border-white/15 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-[#181818]">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Download size={16} className="text-[#1ed760]" />
              <span>Download Songs</span>
            </h3>
            <p className="text-[11px] text-gray-400 truncate max-w-[260px]">
              {playlistTitle} ({tracks.length} tracks)
            </p>
          </div>
          {!downloading && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/15 text-gray-300 hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={downloading}
              onClick={() => setMode('all')}
              className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                mode === 'all'
                  ? 'bg-[#1ed760]/15 border-[#1ed760] text-white'
                  : 'bg-[#1a1a1a] border-white/10 text-gray-400 hover:text-white'
              }`}
            >
              <span className="font-bold block text-xs">Download All</span>
              <span className="text-[10px] text-gray-400">Tracks 1 to {tracks.length}</span>
            </button>

            <button
              type="button"
              disabled={downloading}
              onClick={() => setMode('range')}
              className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                mode === 'range'
                  ? 'bg-[#1ed760]/15 border-[#1ed760] text-white'
                  : 'bg-[#1a1a1a] border-white/10 text-gray-400 hover:text-white'
              }`}
            >
              <span className="font-bold block text-xs">Select Range</span>
              <span className="text-[10px] text-gray-400">Example: 2-12</span>
            </button>
          </div>

          {mode === 'range' && (
            <div className="p-3.5 rounded-xl bg-[#1a1a1a] border border-white/10 space-y-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-gray-300 block">
                  Enter Range (e.g. 2-12)
                </label>
                <input
                  type="text"
                  disabled={downloading}
                  value={rangeText}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRangeText(val);
                    const m = val.trim().match(/^(\d+)\s*[-–:]\s*(\d+)$/);
                    if (m) {
                      setRangeStart(Number(m[1]));
                      setRangeEnd(Number(m[2]));
                    }
                  }}
                  placeholder="2-12"
                  className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-xs font-bold text-white focus:outline-none focus:border-[#1ed760]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-gray-400 block mb-1">From Track #</label>
                  <input
                    type="number"
                    min={1}
                    max={tracks.length}
                    disabled={downloading}
                    value={rangeStart}
                    onChange={(e) => {
                      const v = Math.max(1, Math.min(tracks.length, Number(e.target.value) || 1));
                      setRangeStart(v);
                      setRangeText(`${v}-${rangeEnd}`);
                    }}
                    className="w-full px-3 py-1.5 rounded-lg bg-black/50 border border-white/15 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-gray-400 block mb-1">To Track #</label>
                  <input
                    type="number"
                    min={1}
                    max={tracks.length}
                    disabled={downloading}
                    value={rangeEnd}
                    onChange={(e) => {
                      const v = Math.max(1, Math.min(tracks.length, Number(e.target.value) || tracks.length));
                      setRangeEnd(v);
                      setRangeText(`${rangeStart}-${v}`);
                    }}
                    className="w-full px-3 py-1.5 rounded-lg bg-black/50 border border-white/15 text-xs text-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Status / Progress */}
          {(downloading || completedCount > 0 || failedCount > 0) && (
            <div className="p-3.5 rounded-xl bg-black/40 border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="flex items-center gap-1.5 text-white">
                  {downloading ? (
                    <Loader2 size={13} className="animate-spin text-[#1ed760]" />
                  ) : (
                    <CheckCircle2 size={13} className="text-[#1ed760]" />
                  )}
                  {downloading
                    ? `Downloading ${currentIdx} of ${totalToDownload}`
                    : `Finished (${completedCount} saved)`}
                </span>
                {failedCount > 0 && (
                  <span className="text-rose-400 flex items-center gap-1">
                    <AlertCircle size={12} /> {failedCount} failed
                  </span>
                )}
              </div>
              {currentTitle && (
                <p className="text-[11px] text-gray-400 truncate">{currentTitle}</p>
              )}
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#1ed760] transition-all duration-300"
                  style={{
                    width: `${
                      totalToDownload > 0
                        ? Math.round(((completedCount + failedCount) / totalToDownload) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-1">
            {downloading ? (
              <button
                type="button"
                onClick={() => {
                  cancelRef.current = true;
                }}
                className="px-4 py-2 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 font-bold text-xs cursor-pointer"
              >
                Stop Remaining
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg bg-white/[0.06] hover:bg-white/10 text-gray-300 font-bold text-xs cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={selectedList.length === 0}
                  onClick={handleStartSequentialDownload}
                  className="px-5 py-2 rounded-lg bg-[#1ed760] hover:brightness-105 text-black font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Download size={14} />
                  <span>Download ({selectedList.length} Songs)</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
