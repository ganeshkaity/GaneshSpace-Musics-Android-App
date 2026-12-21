"use client";

import React from 'react';
import {
  X,
  SlidersHorizontal,
  Disc3,
  Globe,
  Volume2,
  Mic2,
  Layout,
  Check,
  Sparkles,
} from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import { SUPPORTED_LANGUAGES } from '../../../types/music';

function ModernSwitch({ checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 focus:outline-none ${
        checked
          ? 'bg-[#1ed760] border-[#1ed760]'
          : 'bg-white/10 border-white/15 hover:bg-white/15'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        } mt-[1px]`}
      />
    </button>
  );
}

export default function MusicSettingsModal() {
  const { settingsModalOpen, setSettingsModalOpen, settings, saveSettings } = useMusicPlayer();

  if (!settingsModalOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[140] bg-black/75 backdrop-blur-lg flex items-end sm:items-center justify-center sm:p-4"
      onClick={() => setSettingsModalOpen(false)}
    >
      <div
        className="w-full sm:max-w-lg bg-[#0d111a]/98 border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl shadow-[0_30px_90px_rgba(0,0,0,0.9)] overflow-hidden text-white flex flex-col max-h-[88dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Header */}
        <div className="relative px-5 sm:px-6 py-4 sm:py-5 border-b border-white/10 bg-gradient-to-r from-sky-500/15 via-blue-600/10 to-transparent flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-sky-400 to-blue-600 text-black flex items-center justify-center shadow-[0_0_20px_rgba(56,189,248,0.35)]">
              <SlidersHorizontal size={18} />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black tracking-tight text-white">
                Audio &amp; Music Preferences
              </h3>
              <p className="text-[11px] text-gray-400">
                Synced automatically with your GaneshSpace account
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSettingsModalOpen(false)}
            className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/15 flex items-center justify-center text-gray-300 hover:text-white transition cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Cards Body */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto no-scrollbar text-xs">
          {/* Artwork Provider */}
          <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-white flex items-center gap-2">
                <Disc3 size={15} className="text-sky-400" />
                Artwork Source
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 font-bold">
                Auto-Fallback
              </span>
            </div>
            <p className="text-[11px] text-gray-400 leading-relaxed">
              Verified ISRC and track metadata matching ensures album covers stay accurate.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'jiosaavn', label: 'JioSaavn HD', sub: '500px Official Art' },
                { id: 'itunes', label: 'Apple iTunes', sub: '1000px Square Art' },
              ].map((opt) => {
                const active = settings.artworkSource === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => saveSettings({ artworkSource: opt.id })}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer relative ${
                      active
                        ? 'bg-sky-500/15 border-sky-400/70 text-white shadow-[0_0_16px_rgba(56,189,248,0.18)]'
                        : 'bg-black/30 border-white/10 text-gray-400 hover:text-white hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs">{opt.label}</span>
                      {active && <Check size={14} className="text-sky-400" />}
                    </div>
                    <span className="text-[10px] text-gray-400 block mt-0.5">{opt.sub}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Language + Quality */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4 space-y-2.5">
              <label className="font-extrabold text-white flex items-center gap-2">
                <Globe size={15} className="text-sky-400" />
                Default Language
              </label>
              <select
                value={settings.preferredLanguage || 'hindi'}
                onChange={(e) => saveSettings({ preferredLanguage: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl bg-[#090c12] border border-white/15 text-xs font-bold text-white focus:outline-none focus:border-sky-400"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.id} value={lang.id}>
                    {lang.label} ({lang.nativeLabel})
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4 space-y-2.5">
              <label className="font-extrabold text-white flex items-center gap-2">
                <Volume2 size={15} className="text-sky-400" />
                Audio Quality
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {['320kbps', '160kbps', '96kbps'].map((q) => {
                  const active = settings.audioQuality === q;
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => saveSettings({ audioQuality: q })}
                      className={`py-2.5 rounded-xl border text-[11px] font-black transition cursor-pointer ${
                        active
                          ? 'bg-[#1ed760]/20 border-[#1ed760] text-[#1ed760]'
                          : 'bg-black/30 border-white/10 text-gray-400 hover:text-white'
                      }`}
                    >
                      {q.replace('kbps', '')}k
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Mini-Player Layout */}
          <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4 space-y-2.5">
            <label className="font-extrabold text-white flex items-center gap-2">
              <Layout size={15} className="text-sky-400" />
              Mini-Player Style
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'bar', label: 'Bottom Dock Bar', sub: 'Full-width anchored strip' },
                { id: 'floating', label: 'Movable Floating Pill', sub: 'Draggable anywhere' },
              ].map((opt) => {
                const active = settings.miniPlayerMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => saveSettings({ miniPlayerMode: opt.id })}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      active
                        ? 'bg-sky-500/15 border-sky-400/70 text-white'
                        : 'bg-black/30 border-white/10 text-gray-400 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs">{opt.label}</span>
                      {active && <Check size={14} className="text-sky-400" />}
                    </div>
                    <span className="text-[10px] text-gray-400 block mt-0.5">{opt.sub}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Playback Toggles + Lyrics Font Size */}
          <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4 space-y-3.5">
            <span className="font-extrabold text-white flex items-center gap-2">
              <Sparkles size={15} className="text-sky-400" />
              Playback &amp; Lyrics Behavior
            </span>

            {[
              { key: 'autoplayQueue', label: 'Autoplay Next Track in Queue' },
              { key: 'defaultShuffle', label: 'Enable Shuffle by Default' },
              { key: 'lyricsAutoScroll', label: 'Auto-scroll Synchronized Lyrics' },
            ].map((item) => (
              <div key={item.key} className="flex items-center justify-between py-1">
                <span className="font-semibold text-gray-200">{item.label}</span>
                <ModernSwitch
                  checked={Boolean(settings[item.key])}
                  onChange={(val) => saveSettings({ [item.key]: val })}
                />
              </div>
            ))}

            <div className="pt-2 border-t border-white/10 space-y-2">
              <label className="font-bold text-gray-300 flex items-center gap-1.5">
                <Mic2 size={14} className="text-sky-400" />
                Fullscreen Lyrics Font Size
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'sm', label: 'Compact' },
                  { id: 'md', label: 'Standard' },
                  { id: 'lg', label: 'Large' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => saveSettings({ lyricsFontSize: f.id })}
                    className={`py-2 rounded-xl border font-bold transition cursor-pointer ${
                      settings.lyricsFontSize === f.id
                        ? 'bg-white text-black border-white'
                        : 'bg-black/30 border-white/10 text-gray-400 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
