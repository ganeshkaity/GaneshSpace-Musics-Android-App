"use client";

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Heart,
  ListMusic,
  History,
  Users,
  Sparkles,
  Plus,
  Play,
  Shuffle,
  Trash2,
  Edit3,
  Globe,
  Lock,
  Check,
  Clock,
  Download,
  ArrowLeft,
  X,
  Search,
} from 'lucide-react';
import { useMusicPlayer } from '../../context/MusicPlayerContext';
import AuthGuard from '../../components/auth/AuthGuard';
import { useDominantColor } from '../../hooks/music/useDominantColor';
import { useStatusBarColor } from '../../lib/native/statusBarColor';
import MusicNavbar from '../../components/music/MusicNavbar';
import TrackRow from '../../components/music/cards/TrackRow';
import AlbumCard from '../../components/music/cards/AlbumCard';
import ArtistCircleCard from '../../components/music/cards/ArtistCircleCard';
import BatchDownloadModal from '../../components/music/playlist/BatchDownloadModal';
import { MusicDetailSkeleton } from '../../components/music/sections/MusicSkeletons';

const LIBRARY_TABS = [
  { id: 'playlists', label: 'Playlists & Smart Mixes', icon: ListMusic },
  { id: 'recent_playlists', label: 'Recent Playlists', icon: Clock },
  { id: 'favorites', label: 'Favorites', icon: Heart },
  { id: 'recent', label: 'Recently Played', icon: History },
  { id: 'artists', label: 'Followed Artists', icon: Users },
];

function MusicLibraryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams?.get('tab') || 'playlists';
  const initialPlaylistId = searchParams?.get('playlist') || '';

  const {
    favorites,
    recentlyPlayed,
    recentPlaylists,
    playlists,
    smartPlaylists,
    followedArtists,
    playAlbumOrPlaylist,
    createPlaylist,
    updatePlaylist,
    deletePlaylist,
    removeFromPlaylist,
    reorderPlaylistTrack,
  } = useMusicPlayer();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState(initialPlaylistId);
  const [playlistModalOpen, setPlaylistModalOpen] = useState(Boolean(initialPlaylistId));
  const [modalSearchOpen, setModalSearchOpen] = useState(false);
  const [modalTrackQuery, setModalTrackQuery] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [batchDownloadOpen, setBatchDownloadOpen] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');

  useEffect(() => {
    const tabParam = searchParams?.get('tab');
    const playlistParam = searchParams?.get('playlist');
    if (playlistParam) {
      setActiveTab('playlists');
      setSelectedPlaylistId(playlistParam);
      setPlaylistModalOpen(true);
    } else {
      setPlaylistModalOpen(false);
      setSelectedPlaylistId('');
      if (tabParam) setActiveTab(tabParam);
    }
  }, [searchParams]);

  const openPlaylistModal = useCallback(
    (playlist) => {
      if (!playlist?.id) return;
      setActiveTab('playlists');
      setSelectedPlaylistId(playlist.id);
      setPlaylistModalOpen(true);
      router.push(`/musics/library?playlist=${encodeURIComponent(playlist.id)}`, {
        scroll: false,
      });
    },
    [router]
  );

  const closePlaylistModal = useCallback(() => {
    setPlaylistModalOpen(false);
    setSelectedPlaylistId('');
    const nextUrl =
      activeTab && activeTab !== 'playlists'
        ? `/musics/library?tab=${encodeURIComponent(activeTab)}`
        : '/musics/library';
    router.replace(nextUrl, { scroll: false });
  }, [router, activeTab]);

  const allPlaylists = [
    ...playlists.map((p) => ({ ...p, isSmart: false })),
    ...smartPlaylists,
  ];
  const activePlaylist =
    allPlaylists.find(
      (p) =>
        p.id === selectedPlaylistId ||
        (selectedPlaylistId && (p.name || '').toLowerCase() === selectedPlaylistId.toLowerCase())
    ) || null;

  useEffect(() => {
    if (!playlistModalOpen || !activePlaylist) return undefined;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        closePlaylistModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [playlistModalOpen, activePlaylist, closePlaylistModal]);

  useEffect(() => {
    setModalSearchOpen(false);
    setModalTrackQuery('');
  }, [selectedPlaylistId]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    document.title =
      playlistModalOpen && activePlaylist?.name
        ? `${activePlaylist.name} | GaneshSpace Music`
        : 'Your Library | GaneshSpace Music';
    return () => {
      document.title = 'GaneshSpace Music - Music Player';
    };
  }, [playlistModalOpen, activePlaylist?.name]);

  const filteredModalTracks = (() => {
    const raw = activePlaylist?.tracks || [];
    const q = modalTrackQuery.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter((song) => {
      const t = (song.title || '').toLowerCase();
      const a = (song.primaryArtistsText || '').toLowerCase();
      const al = (song.albumName || '').toLowerCase();
      return t.includes(q) || a.includes(q) || al.includes(q);
    });
  })();
  const activePlaylistCover = activePlaylist?.coverImage || activePlaylist?.tracks?.[0]?.image || '';
  const activePalette = useDominantColor(activePlaylistCover);
  useStatusBarColor(playlistModalOpen && activePlaylist ? activePalette.topColor : '#121212', 'page', true);

  const totalDurLabel = (() => {
    const secs = (activePlaylist?.tracks || []).reduce((acc, t) => acc + (Number(t?.durationSec) || 0), 0);
    if (secs <= 0) return '';
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    return hrs > 0 ? `${hrs}h ${mins}min` : `${Math.max(1, mins)}min`;
  })();

  const handleCreatePlaylist = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const created = await createPlaylist({
      name: newTitle.trim(),
      description: newDesc.trim(),
      isPublic: false,
    });
    setNewTitle('');
    setNewDesc('');
    setShowCreateForm(false);
    if (created?.id) {
      openPlaylistModal(created);
    }
  };

  const handleSaveEdit = async (pl) => {
    if (!editName.trim()) return;
    await updatePlaylist(pl.id, {
      name: editName.trim(),
      description: editDesc.trim(),
    });
    setEditingId(null);
  };

  return (
    <div
      className="min-h-screen bg-[#121212] text-white pb-36 md:pb-24 overflow-x-hidden"
      style={{
        background:
          'radial-gradient(ellipse 85% 420px at 0% 0%, rgba(30, 215, 96, 0.16) 0%, rgba(22, 51, 38, 0.85) 34%, rgba(18, 18, 18, 0) 76%), linear-gradient(180deg, #163326 0%, #121212 360px, #121212 100%)',
      }}
    >
      <MusicNavbar />
      <BatchDownloadModal
        isOpen={batchDownloadOpen}
        onClose={() => setBatchDownloadOpen(false)}
        tracks={activePlaylist?.tracks || []}
        playlistTitle={activePlaylist?.name || 'Playlist'}
      />

      {/* Fullscreen Playlist Viewer Modal */}
      {playlistModalOpen && activePlaylist && (
        <div
          className="fixed inset-0 z-[45] overflow-y-auto no-scrollbar text-white pb-32 md:pb-24 transition-colors duration-700"
          style={{
            background: `linear-gradient(180deg, ${activePalette.topColor} 0%, ${activePalette.midColor} 38%, #121212 72%, #121212 100%)`,
          }}
        >
          {/* Transparent Modal Header (Simple Icons Only — no brand text, no bg) */}
          <header className="relative z-20 bg-transparent">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={closePlaylistModal}
                className="w-9 h-9 -ml-1.5 flex items-center justify-center text-white/90 hover:text-white transition cursor-pointer shrink-0 active:scale-95"
                title="Go Back"
                aria-label="Go Back"
              >
                <ArrowLeft size={21} />
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setModalSearchOpen((s) => {
                      const next = !s;
                      if (!next) setModalTrackQuery('');
                      return next;
                    });
                  }}
                  className={`w-9 h-9 flex items-center justify-center transition cursor-pointer ${
                    modalSearchOpen || modalTrackQuery
                      ? 'text-[#1ed760]'
                      : 'text-white/90 hover:text-white'
                  }`}
                  title="Search tracks in playlist"
                  aria-label="Search tracks in playlist"
                >
                  <Search size={19} />
                </button>
                <button
                  type="button"
                  onClick={closePlaylistModal}
                  className="w-9 h-9 flex items-center justify-center text-white/90 hover:text-white transition cursor-pointer"
                  title="Close Playlist"
                  aria-label="Close Playlist"
                >
                  <X size={19} />
                </button>
              </div>
            </div>
          </header>

          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
              {/* Left Column: Cover + Details + Actions */}
              <div className="md:col-span-5 md:sticky md:top-20 flex flex-col items-center md:items-start text-center md:text-left gap-4">
                <div className="w-48 h-48 sm:w-56 sm:h-56 rounded-xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.7)] bg-black/40 border border-white/15 shrink-0">
                  {activePlaylistCover ? (
                    <img src={activePlaylistCover} alt={activePlaylist.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <ListMusic size={54} className="text-white/40" />
                    </div>
                  )}
                </div>

                <div className="space-y-2 w-full">
                  {editingId === activePlaylist.id ? (
                    <div className="space-y-2 max-w-md mx-auto md:mx-0 pt-1">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/20 text-sm font-bold text-white"
                      />
                      <input
                        type="text"
                        placeholder="Description"
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/20 text-xs text-neutral-300"
                      />
                      <div className="flex gap-2 justify-center md:justify-start">
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(activePlaylist)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#1ed760] text-black font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check size={13} /> Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3.5 py-1.5 rounded-lg bg-white/10 text-white text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <h2 className="text-2xl sm:text-3xl font-black text-white leading-tight">
                        {activePlaylist.name}
                      </h2>
                      {activePlaylist.description && (
                        <p className="text-xs sm:text-sm text-white/75">{activePlaylist.description}</p>
                      )}
                      <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 text-xs font-extrabold text-white pt-0.5">
                        <span className="w-5 h-5 rounded-full bg-[#1ed760] text-black font-black text-[10px] flex items-center justify-center">
                          {activePlaylist.isSmart ? 'S' : 'G'}
                        </span>
                        <span>{activePlaylist.isSmart ? 'GaneshSpace Smart Mix' : activePlaylist.collectionType === 'album' ? 'Saved Album' : 'Your Playlist'}</span>
                        {!activePlaylist.isSmart && (
                          <button
                            type="button"
                            onClick={() =>
                              updatePlaylist(activePlaylist.id, { isPublic: !activePlaylist.isPublic })
                            }
                            className="text-[10px] text-white/85 hover:text-white flex items-center gap-1 px-2 py-0.5 rounded bg-black/30 border border-white/10 cursor-pointer"
                          >
                            {activePlaylist.isPublic ? (
                              <Globe size={11} className="text-[#1ed760]" />
                            ) : (
                              <Lock size={11} className="text-white/60" />
                            )}
                            {activePlaylist.isPublic ? 'Public' : 'Private'}
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-white/70 font-medium">
                        {activePlaylist.tracks?.length || 0} songs
                        {totalDurLabel ? ` • ${totalDurLabel}` : ''}
                      </p>
                    </>
                  )}
                </div>

                {/* Playlist Actions */}
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 pt-1 w-full">
                  {activePlaylist.tracks?.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => playAlbumOrPlaylist(activePlaylist.tracks)}
                        className="px-5 py-2.5 rounded-lg bg-[#1ed760] hover:brightness-105 text-black font-black text-xs flex items-center gap-2 shadow-lg transition active:scale-95 cursor-pointer"
                      >
                        <Play size={15} fill="currentColor" />
                        <span>Play</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => playAlbumOrPlaylist(activePlaylist.tracks, { shuffleStart: true })}
                        className="px-4 py-2.5 rounded-lg bg-black/25 hover:bg-black/45 border border-white/15 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Shuffle size={14} />
                        <span>Shuffle</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setBatchDownloadOpen(true)}
                        className="px-3.5 py-2.5 rounded-lg bg-black/25 hover:bg-black/45 border border-white/15 text-xs font-bold text-[#1ed760] flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download size={14} />
                        <span>Download</span>
                      </button>
                    </>
                  )}

                  {!activePlaylist.isSmart && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(activePlaylist.id);
                          setEditName(activePlaylist.name);
                          setEditDesc(activePlaylist.description || '');
                        }}
                        className="p-2.5 rounded-lg bg-black/25 hover:bg-black/45 border border-white/15 text-white/90 hover:text-white cursor-pointer"
                        title="Edit Playlist Details"
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deletePlaylist(activePlaylist.id);
                          closePlaylistModal();
                        }}
                        className="p-2.5 rounded-lg bg-black/25 hover:bg-rose-500/30 border border-white/15 text-white/90 hover:text-rose-300 cursor-pointer"
                        title="Delete Playlist"
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Right Column: Tracklist */}
              <div className="md:col-span-7 space-y-3">
                {modalSearchOpen && (
                  <div className="relative">
                    <Search
                      size={14}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
                    />
                    <input
                      type="text"
                      autoFocus
                      value={modalTrackQuery}
                      onChange={(e) => setModalTrackQuery(e.target.value)}
                      placeholder="Filter songs in this playlist..."
                      className="w-full pl-9 pr-9 py-2.5 rounded-lg bg-black/35 border border-white/15 focus:border-[#1ed760] text-xs sm:text-sm text-white placeholder-neutral-400 focus:outline-none backdrop-blur-md"
                    />
                    {modalTrackQuery && (
                      <button
                        type="button"
                        onClick={() => setModalTrackQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                )}

                {activePlaylist.tracks?.length === 0 ? (
                  <p className="text-xs text-neutral-300 py-12 text-center">
                    This playlist is empty. Tap + on any song to add tracks.
                  </p>
                ) : filteredModalTracks.length === 0 ? (
                  <p className="text-xs text-neutral-300 py-12 text-center">
                    No tracks matching &ldquo;{modalTrackQuery}&rdquo;.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {filteredModalTracks.map((song, idx) => (
                      <TrackRow
                        key={`${song.id}-${idx}`}
                        song={song}
                        index={idx}
                        queueContext={filteredModalTracks}
                        clickToPlay
                        compactMenu
                        hideIndex
                        onMoveUp={
                          !activePlaylist.isSmart && !modalTrackQuery && idx > 0
                            ? () => reorderPlaylistTrack(activePlaylist.id, idx, idx - 1)
                            : null
                        }
                        onMoveDown={
                          !activePlaylist.isSmart &&
                          !modalTrackQuery &&
                          idx < activePlaylist.tracks.length - 1
                            ? () => reorderPlaylistTrack(activePlaylist.id, idx, idx + 1)
                            : null
                        }
                        onRemove={
                          !activePlaylist.isSmart
                            ? () => removeFromPlaylist(activePlaylist.id, song.id)
                            : null
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-5 sm:pt-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Your Library
            </h1>
            <p className="text-xs text-neutral-400">
              Synced playlists, recently listened collections, favorites &amp; followed artists
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveTab('playlists');
              setShowCreateForm(true);
            }}
            className="px-4 py-2 rounded-lg bg-[#1ed760] hover:brightness-105 text-black font-black text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={15} />
            <span>New Playlist</span>
          </button>
        </div>

        {/* Clean Underline Navigation Tabs */}
        <div className="flex gap-6 border-b border-white/10 overflow-x-auto no-scrollbar">
          {LIBRARY_TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`pb-3 text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 border-b-2 transition cursor-pointer ${
                  active
                    ? 'border-[#1ed760] text-white'
                    : 'border-transparent text-neutral-400 hover:text-white'
                }`}
              >
                <Icon size={14} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Create Playlist Drawer */}
        {showCreateForm && (
          <form
            onSubmit={handleCreatePlaylist}
            className="rounded-xl bg-[#181818] border border-white/15 p-5 space-y-3 max-w-xl"
          >
            <h3 className="text-sm font-extrabold text-[#1ed760]">Create Custom Playlist</h3>
            <input
              type="text"
              required
              autoFocus
              placeholder="Playlist Name"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#101010] border border-white/15 text-xs text-white focus:outline-none focus:border-[#1ed760]"
            />
            <input
              type="text"
              placeholder="Description (optional)"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#101010] border border-white/15 text-xs text-white focus:outline-none focus:border-[#1ed760]"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#1ed760] text-black font-bold text-xs cursor-pointer"
              >
                Create Playlist
              </button>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-4 py-2 rounded-lg bg-[#242424] text-neutral-300 text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* TAB: PLAYLISTS & SMART PLAYLISTS (Full Grid, Opens Fullscreen Modal on Click) */}
        {activeTab === 'playlists' && (
          <div className="space-y-8">
            <section className="space-y-3">
              <h2 className="text-sm font-black uppercase tracking-wider text-neutral-300">
                Your Playlists ({playlists.length})
              </h2>
              {playlists.length === 0 ? (
                <p className="text-xs text-neutral-400 py-4">
                  Create a playlist or tap + on any song to save it here.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {playlists.map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => openPlaylistModal(pl)}
                      className="w-full flex items-center gap-3.5 p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] hover:border-[#1ed760]/40 text-left transition cursor-pointer group"
                    >
                      <div className="w-14 h-14 rounded-lg overflow-hidden bg-black/40 shrink-0 flex items-center justify-center border border-white/10">
                        {pl.coverImage ? (
                          <img src={pl.coverImage} alt={pl.name} className="w-full h-full object-cover" />
                        ) : (
                          <ListMusic size={22} className="text-[#1ed760]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-white group-hover:text-[#1ed760] truncate transition-colors">
                          {pl.name}
                        </p>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          {pl.collectionType === 'album' ? 'Album • ' : ''}
                          {pl.tracks?.length || 0} songs • {pl.isPublic ? 'Public' : 'Private'}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {smartPlaylists.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-black uppercase tracking-wider text-[#1ed760] flex items-center gap-1.5">
                  <Sparkles size={14} /> Smart Playlists ({smartPlaylists.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {smartPlaylists.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => openPlaylistModal(sp)}
                      className="w-full flex items-center gap-3.5 p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] hover:border-[#1ed760]/40 text-left transition cursor-pointer group"
                    >
                      <div className="w-14 h-14 rounded-lg overflow-hidden bg-black/40 shrink-0 flex items-center justify-center border border-white/10">
                        {sp.coverImage ? (
                          <img src={sp.coverImage} alt={sp.name} className="w-full h-full object-cover" />
                        ) : (
                          <Sparkles size={22} className="text-[#1ed760]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-white group-hover:text-[#1ed760] truncate transition-colors">
                          {sp.name}
                        </p>
                        <p className="text-xs text-neutral-400 truncate mt-0.5">
                          {sp.tracks?.length || 0} auto-curated tracks
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB: RECENT PLAYLISTS (Open Layout, No Container) */}
        {activeTab === 'recent_playlists' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black flex items-center gap-2">
                <Clock size={18} className="text-[#1ed760]" />
                Recent Playlists ({recentPlaylists.length})
              </h2>
              <Link href="/musics" className="text-xs font-bold text-[#1ed760] hover:underline">
                Discover More →
              </Link>
            </div>
            {recentPlaylists.length === 0 ? (
              <p className="text-xs text-neutral-400 py-8 text-center">
                Open or play any playlist to see your recent listening playlists here.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-4 [&>*]:!w-full">
                {recentPlaylists.map((pl) => (
                  <AlbumCard
                    key={`lib-recpl-${pl.id}`}
                    item={pl}
                    kind="playlist"
                    trackCountPlacement="subtitle"
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB: FAVORITES (Open Layout, No Container) */}
        {activeTab === 'favorites' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-lg font-black flex items-center gap-2">
                <Heart size={18} className="text-[#1ed760]" />
                Favorite Songs ({favorites.length})
              </h2>
              {favorites.length > 0 && (
                <button
                  type="button"
                  onClick={() => playAlbumOrPlaylist(favorites)}
                  className="px-4 py-2 rounded-lg bg-[#1ed760] text-black font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Play size={14} fill="currentColor" /> Play All
                </button>
              )}
            </div>

            {favorites.length === 0 ? (
              <p className="text-xs text-neutral-400 py-8 text-center">
                No favorited songs yet. Tap the heart icon on any track!
              </p>
            ) : (
              <div className="space-y-0.5">
                {favorites.map((song, idx) => (
                  <TrackRow
                    key={`lib-fav-${song.id}`}
                    song={song}
                    index={idx}
                    queueContext={favorites}
                    clickToPlay
                    compactMenu
                    hideIndex
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB: RECENTLY PLAYED (Open Layout, No Container) */}
        {activeTab === 'recent' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-lg font-black flex items-center gap-2">
                <History size={18} className="text-[#1ed760]" />
                Recently Played ({recentlyPlayed.length})
              </h2>
              {recentlyPlayed.length > 0 && (
                <button
                  type="button"
                  onClick={() => playAlbumOrPlaylist(recentlyPlayed)}
                  className="px-4 py-2 rounded-lg bg-[#1ed760] text-black font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Play size={14} fill="currentColor" /> Play Recent
                </button>
              )}
            </div>

            {recentlyPlayed.length === 0 ? (
              <p className="text-xs text-neutral-400 py-8 text-center">
                Start playing music to build your listening history.
              </p>
            ) : (
              <div className="space-y-0.5">
                {recentlyPlayed.map((song, idx) => (
                  <TrackRow
                    key={`lib-rec-${song.id}-${idx}`}
                    song={song}
                    index={idx}
                    queueContext={recentlyPlayed}
                    clickToPlay
                    compactMenu
                    hideIndex
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB: FOLLOWED ARTISTS (Open Layout, No Container) */}
        {activeTab === 'artists' && (
          <section className="space-y-4">
            <h2 className="text-lg font-black flex items-center gap-2">
              <Users size={18} className="text-[#1ed760]" />
              Followed Artists ({followedArtists.length})
            </h2>
            {followedArtists.length === 0 ? (
              <p className="text-xs text-neutral-400 py-6 text-center">
                Visit any artist profile and tap Follow to bookmark them here.
              </p>
            ) : (
              <div className="flex flex-wrap gap-4">
                {followedArtists.map((art) => (
                  <ArtistCircleCard key={`fol-${art.id}`} artist={art} />
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

export default function MusicLibraryPage() {
  return (
    <AuthGuard requireOnboarding={true}>
      <Suspense fallback={<MusicDetailSkeleton />}>
        <MusicLibraryContent />
      </Suspense>
    </AuthGuard>
  );
}
