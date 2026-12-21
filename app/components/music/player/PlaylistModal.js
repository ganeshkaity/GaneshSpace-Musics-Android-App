"use client";

import React, { useState } from 'react';
import { X, Plus, Check, Globe, Lock, ListMusic, Heart, Sparkles } from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';

export default function PlaylistModal() {
  const {
    playlistPickerSong,
    closePlaylistPicker,
    playlists,
    createPlaylist,
    addToPlaylist,
    favoriteIds,
    toggleFavorite,
  } = useMusicPlayer();

  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [addedIds, setAddedIds] = useState([]);

  if (!playlistPickerSong) return null;

  const incomingTracks = Array.isArray(playlistPickerSong)
    ? playlistPickerSong
    : [playlistPickerSong];
  const singleTrack = incomingTracks.length === 1 ? incomingTracks[0] : null;
  const isSingleFav = singleTrack ? favoriteIds.has(singleTrack.id) : false;

  const labelTitle = singleTrack
    ? `${singleTrack.title} • ${singleTrack.primaryArtistsText || ''}`
    : `${incomingTracks.length} selected tracks`;

  const handleCreateAndAdd = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    await createPlaylist({
      name: name.trim(),
      description,
      isPublic,
      initialTracks: incomingTracks,
    });
    setName('');
    setDescription('');
    setCreating(false);
    closePlaylistPicker();
  };

  const handlePickExisting = async (plId) => {
    await addToPlaylist(plId, incomingTracks);
    setAddedIds((prev) => [...prev, plId]);
    setTimeout(() => {
      setAddedIds([]);
      closePlaylistPicker();
    }, 450);
  };

  return (
    <div
      className="fixed inset-0 z-[140] bg-black/75 backdrop-blur-lg flex items-end sm:items-center justify-center sm:p-4"
      onClick={closePlaylistPicker}
    >
      <div
        className="w-full sm:max-w-md bg-[#0d111a]/98 border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl shadow-[0_30px_90px_rgba(0,0,0,0.9)] overflow-hidden text-white flex flex-col max-h-[85dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with subtle cover preview */}
        <div className="px-5 py-4 border-b border-white/10 bg-gradient-to-r from-[#1ed760]/12 via-sky-500/10 to-transparent flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl overflow-hidden bg-white/5 border border-white/10 shrink-0 flex items-center justify-center">
              {incomingTracks[0]?.image ? (
                <img
                  src={incomingTracks[0].image}
                  alt=""
                  className="w-full h-full object-cover"
                />
              ) : (
                <ListMusic size={18} className="text-[#1ed760]" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-white">Save to Library</h3>
              <p className="text-[11px] text-gray-400 truncate">{labelTitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={closePlaylistPicker}
            className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/15 flex items-center justify-center text-gray-300 hover:text-white cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-3 overflow-y-auto no-scrollbar">
          {/* Quick Liked Songs Shortcut */}
          {singleTrack && (
            <button
              type="button"
              onClick={() => toggleFavorite(singleTrack)}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl border transition cursor-pointer ${
                isSingleFav
                  ? 'bg-rose-500/15 border-rose-500/40 text-white'
                  : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-gray-200'
              }`}
            >
              <span className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-500 via-purple-500 to-rose-500 flex items-center justify-center text-white shadow">
                  <Heart size={16} fill="currentColor" />
                </span>
                <span className="text-left">
                  <span className="text-xs font-extrabold block">Liked Songs (Favorites)</span>
                  <span className="text-[10px] text-gray-400">
                    {isSingleFav ? 'Saved in your Favorites' : 'Quick save to Favorites'}
                  </span>
                </span>
              </span>
              {isSingleFav ? (
                <Check size={16} className="text-[#1ed760]" />
              ) : (
                <Plus size={16} className="text-gray-400" />
              )}
            </button>
          )}

          {/* Create New Playlist Button / Inline Drawer */}
          {!creating ? (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-[#1ed760]/15 hover:bg-[#1ed760]/25 border border-[#1ed760]/35 text-[#1ed760] font-extrabold text-xs transition cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Sparkles size={15} />
                <span>Create New Playlist</span>
              </span>
              <Plus size={16} />
            </button>
          ) : (
            <form
              onSubmit={handleCreateAndAdd}
              className="p-4 rounded-2xl bg-white/[0.04] border border-white/15 space-y-3"
            >
              <div className="space-y-2">
                <input
                  type="text"
                  autoFocus
                  required
                  placeholder="Playlist name (e.g. Late Night Drives)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#080a0f] border border-white/15 text-xs font-semibold text-white placeholder-gray-500 focus:outline-none focus:border-[#1ed760]"
                />
                <input
                  type="text"
                  placeholder="Optional description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#080a0f] border border-white/15 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-sky-400"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setIsPublic((p) => !p)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 text-[11px] font-bold text-gray-200 cursor-pointer"
                >
                  {isPublic ? (
                    <Globe size={13} className="text-[#1ed760]" />
                  ) : (
                    <Lock size={13} className="text-gray-400" />
                  )}
                  <span>{isPublic ? 'Public' : 'Private'}</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCreating(false)}
                    className="px-3 py-1.5 rounded-full text-xs font-bold text-gray-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-full bg-[#1ed760] hover:brightness-105 text-black font-black text-xs cursor-pointer"
                  >
                    Create
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Existing Playlists List */}
          <div className="pt-1 space-y-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 px-1 block">
              Your Playlists ({playlists.length})
            </span>

            {playlists.length === 0 ? (
              <p className="text-xs text-gray-500 text-center py-4">
                No playlists yet. Create your first one above!
              </p>
            ) : (
              playlists.map((pl) => {
                const isJustAdded = addedIds.includes(pl.id);
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => handlePickExisting(pl.id)}
                    className="w-full flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] transition text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-[#181d29] overflow-hidden shrink-0 flex items-center justify-center">
                        {pl.coverImage ? (
                          <img src={pl.coverImage} alt={pl.name} className="w-full h-full object-cover" />
                        ) : (
                          <ListMusic size={16} className="text-sky-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{pl.name}</p>
                        <p className="text-[10px] text-gray-400">
                          {pl.tracks?.length || 0} songs • {pl.isPublic ? 'Public' : 'Private'}
                        </p>
                      </div>
                    </div>

                    {isJustAdded ? (
                      <span className="text-[11px] font-extrabold text-[#1ed760] flex items-center gap-1 pr-1">
                        <Check size={14} /> Added
                      </span>
                    ) : (
                      <Plus size={16} className="text-gray-400 mr-1" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
