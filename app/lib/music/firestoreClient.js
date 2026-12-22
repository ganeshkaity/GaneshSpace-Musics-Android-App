/**
 * @file app/lib/music/firestoreClient.js
 * Client-side Firestore operations for GaneshSpace Music user library:
 * - users/{uid}/musicFavorites
 * - users/{uid}/musicPlaylists (CRUD, track reorder, cover, visibility, description)
 * - users/{uid}/musicRecentlyPlayed
 * - users/{uid}/musicFollowedArtists
 * - users/{uid}/musicSettings
 * - Deterministic Smart Playlists built strictly from real Firestore history & metadata
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../../firebase';
import { DEFAULT_MUSIC_SETTINGS } from '../../types/music';

function cleanTrackForStorage(song) {
  if (!song || !song.id) return null;
  return {
    id: String(song.id),
    provider: song.provider || 'jiosaavn',
    title: song.title || 'Untitled',
    subtitle: song.subtitle || song.primaryArtistsText || '',
    primaryArtistsText: song.primaryArtistsText || song.subtitle || '',
    artists: Array.isArray(song.artists) ? song.artists.slice(0, 5) : [],
    albumId: song.albumId || '',
    albumName: song.albumName || '',
    durationSec: Number(song.durationSec || 0),
    language: (song.language || 'hindi').toLowerCase(),
    releaseDate: song.releaseDate || '',
    year: song.year || '',
    genre: song.genre || '',
    image: song.image || '',
    streamUrl: song.streamUrl || '',
    itunesPreviewUrl: song.itunesPreviewUrl || '',
    isPreviewOnly: Boolean(song.isPreviewOnly),
    hasLyrics: Boolean(song.hasLyrics),
    permaUrl: song.permaUrl || '',
  };
}

// LocalStorage mirrors for instant startup & offline resilience
function readLocalJson(key, fallback) {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key, value) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export async function getUserProfile(uid) {
  if (!uid) return null;
  const localKey = `gs_user_profile_${uid}`;
  const local = readLocalJson(localKey, null);
  if (!db) return local;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = { uid, ...snap.data() };
      writeLocalJson(localKey, data);
      return data;
    }
  } catch {
    // Offline fallback
  }
  return local;
}

export async function saveUserProfile(uid, profilePatch = {}) {
  if (!uid) return null;
  const localKey = `gs_user_profile_${uid}`;
  const existing = readLocalJson(localKey, {}) || {};
  const next = {
    ...existing,
    ...profilePatch,
    uid,
    updatedAt: new Date().toISOString(),
  };
  writeLocalJson(localKey, next);
  if (db) {
    try {
      await setDoc(doc(db, 'users', uid), next, { merge: true });
    } catch {
      // Saved locally
    }
  }
  return next;
}

export async function syncUserOnboardingPreferences(
  uid,
  { preferredLanguage = 'hindi', preferredLanguages = ['hindi'], selectedArtists = [] } = {}
) {
  if (!uid) return null;
  const cleanArtists = Array.isArray(selectedArtists)
    ? selectedArtists
        .filter((a) => a && a.id && a.name)
        .map((a) => ({
          id: String(a.id),
          name: String(a.name),
          image: a.image || '',
          provider: a.provider || 'jiosaavn',
          dominantLanguage: a.dominantLanguage || preferredLanguage || '',
          followedAt: a.followedAt || new Date().toISOString(),
        }))
    : [];

  // Save followed artists to user's collection + localStorage so they are synced everywhere
  const followedKey = `gs_music_followed_artists_${uid}`;
  const existingFollowed = await getFollowedArtists(uid);
  const selectedIds = new Set(cleanArtists.map((a) => String(a.id)));
  const removedArtists = existingFollowed.filter((a) => !selectedIds.has(String(a.id)));

  writeLocalJson(followedKey, cleanArtists);

  if (db) {
    await Promise.all([
      ...cleanArtists.map((a) =>
        setDoc(doc(db, 'users', uid, 'musicFollowedArtists', String(a.id)), a, { merge: true }).catch(
          () => {}
        )
      ),
      ...removedArtists.map((a) =>
        deleteDoc(doc(db, 'users', uid, 'musicFollowedArtists', String(a.id))).catch(() => {})
      ),
    ]);
  }

  const langs = Array.isArray(preferredLanguages) && preferredLanguages.length > 0
    ? preferredLanguages.map((l) => String(l).toLowerCase())
    : [String(preferredLanguage || 'hindi').toLowerCase()];
  const primaryLang = langs[0] || 'hindi';

  const [updatedSettings, updatedProfile] = await Promise.all([
    saveMusicSettings(uid, {
      preferredLanguage: primaryLang,
      preferredLanguages: langs,
      selectedArtists: cleanArtists,
    }),
    saveUserProfile(uid, {
      preferredLanguage: primaryLang,
      preferredLanguages: langs,
      selectedArtists: cleanArtists,
      onboardingCompleted: true,
      profileCompleted: true,
    }),
  ]);

  return {
    settings: updatedSettings,
    profile: updatedProfile,
    followedArtists: cleanArtists,
  };
}

export async function getMusicSettings(uid) {
  if (!uid) return { ...DEFAULT_MUSIC_SETTINGS };
  const localKey = `gs_music_settings_${uid}`;
  const local = { ...DEFAULT_MUSIC_SETTINGS, ...readLocalJson(localKey, {}) };
  if (!db) return local;
  try {
    const ref = doc(db, 'users', uid, 'musicSettings', 'preferences');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const merged = { ...DEFAULT_MUSIC_SETTINGS, ...snap.data() };
      writeLocalJson(localKey, merged);
      return merged;
    }
  } catch {
    // Offline fallback
  }
  return local;
}

export async function saveMusicSettings(uid, partialSettings) {
  if (!uid) return { ...DEFAULT_MUSIC_SETTINGS, ...partialSettings };
  const localKey = `gs_music_settings_${uid}`;
  const current = await getMusicSettings(uid);
  const next = { ...current, ...partialSettings, updatedAt: new Date().toISOString() };
  writeLocalJson(localKey, next);
  if (db && uid) {
    try {
      await setDoc(doc(db, 'users', uid, 'musicSettings', 'preferences'), next, { merge: true });
    } catch {
      // Saved locally
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ganeshspace_music_settings_updated', { detail: next }));
  }
  return next;
}

export async function getFavoriteSongs(uid) {
  if (!uid) return [];
  const localKey = `gs_music_favorites_${uid}`;
  const local = readLocalJson(localKey, []);
  if (!db) return local;
  try {
    const q = query(collection(db, 'users', uid, 'musicFavorites'), orderBy('addedAt', 'desc'));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    writeLocalJson(localKey, items);
    return items;
  } catch {
    return local;
  }
}

export async function toggleFavoriteSong(uid, song) {
  if (!uid) return { isFavorite: false, items: [] };
  const cleaned = cleanTrackForStorage(song);
  if (!cleaned) return { isFavorite: false, items: [] };
  const localKey = `gs_music_favorites_${uid}`;
  const current = await getFavoriteSongs(uid);
  const exists = current.some((s) => s.id === cleaned.id);

  let updated;
  if (exists) {
    updated = current.filter((s) => s.id !== cleaned.id);
    writeLocalJson(localKey, updated);
    if (db && uid) {
      deleteDoc(doc(db, 'users', uid, 'musicFavorites', cleaned.id)).catch(() => {});
    }
  } else {
    const entry = { ...cleaned, addedAt: new Date().toISOString() };
    updated = [entry, ...current.filter((s) => s.id !== cleaned.id)];
    writeLocalJson(localKey, updated);
    if (db && uid) {
      setDoc(doc(db, 'users', uid, 'musicFavorites', cleaned.id), entry, { merge: true }).catch(() => {});
    }
  }

  return { isFavorite: !exists, items: updated };
}

export async function getRecentlyPlayedSongs(uid) {
  if (!uid) return [];
  const localKey = `gs_music_recent_${uid}`;
  const local = readLocalJson(localKey, []);
  if (!db) return local;
  try {
    const q = query(
      collection(db, 'users', uid, 'musicRecentlyPlayed'),
      orderBy('playedAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    writeLocalJson(localKey, items);
    return items;
  } catch {
    return local;
  }
}

export async function recordRecentlyPlayedLocalAndFirestore(uid, song, options = {}) {
  if (!uid) return [];
  const cleaned = cleanTrackForStorage(song);
  if (!cleaned) return [];
  const localKey = `gs_music_recent_${uid}`;
  const current = readLocalJson(localKey, []);
  const existing = current.find((s) => s.id === cleaned.id);
  const playedAt =
    typeof options?.playedAt === 'string' && options.playedAt.trim()
      ? options.playedAt.trim()
      : new Date().toISOString();
  const entry = {
    ...cleaned,
    playedAt,
    userPlayCount: Number(existing?.userPlayCount || 0) + 1,
  };
  const next = [entry, ...current.filter((s) => s.id !== cleaned.id)]
    .sort((a, b) => String(b.playedAt || '').localeCompare(String(a.playedAt || '')))
    .slice(0, 100);
  writeLocalJson(localKey, next);

  if (db && uid) {
    setDoc(doc(db, 'users', uid, 'musicRecentlyPlayed', cleaned.id), entry, { merge: true }).catch(() => {});
  }
  return next;
}

export async function getRecentPlaylists(uid) {
  if (!uid) return [];
  const localKey = `gs_music_recent_playlists_${uid}`;
  const local = readLocalJson(localKey, []);
  if (!db) return local;
  try {
    const q = query(
      collection(db, 'users', uid, 'musicRecentPlaylists'),
      orderBy('playedAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    writeLocalJson(localKey, items);
    return items;
  } catch {
    return local;
  }
}

export async function recordRecentPlaylistLocalAndFirestore(uid, playlist) {
  if (!uid || !playlist?.id) return [];
  const cleanId = String(playlist.id);
  const localKey = `gs_music_recent_playlists_${uid}`;
  const current = readLocalJson(localKey, []);
  const entry = {
    id: cleanId,
    title: playlist.title || playlist.name || 'Playlist',
    subtitle: playlist.subtitle || playlist.description || 'Playlist',
    image: playlist.image || playlist.coverImage || playlist.tracks?.[0]?.image || '',
    songCount: Number(playlist.songCount || playlist.tracks?.length || 0),
    isUserPlaylist: Boolean(playlist.isUserPlaylist),
    provider: playlist.provider || 'jiosaavn',
    playedAt: new Date().toISOString(),
  };
  const next = [entry, ...current.filter((p) => p.id !== cleanId)].slice(0, 30);
  writeLocalJson(localKey, next);

  if (db && uid) {
    setDoc(doc(db, 'users', uid, 'musicRecentPlaylists', cleanId), entry, { merge: true }).catch(() => {});
  }
  return next;
}

export async function getFollowedArtists(uid) {
  if (!uid) return [];
  const localKey = `gs_music_followed_artists_${uid}`;
  const local = readLocalJson(localKey, []);
  if (!db) return local;
  try {
    const q = query(collection(db, 'users', uid, 'musicFollowedArtists'), orderBy('followedAt', 'desc'));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    writeLocalJson(localKey, items);
    return items;
  } catch {
    return local;
  }
}

export async function toggleFollowArtist(uid, artist) {
  if (!uid || !artist?.id) return { isFollowed: false, items: [] };
  const localKey = `gs_music_followed_artists_${uid}`;
  const current = await getFollowedArtists(uid);
  const targetId = String(artist.id);
  const exists = current.some((a) => String(a.id) === targetId);

  let updated;
  if (exists) {
    updated = current.filter((a) => String(a.id) !== targetId);
    writeLocalJson(localKey, updated);
    if (db && uid) {
      deleteDoc(doc(db, 'users', uid, 'musicFollowedArtists', targetId)).catch(() => {});
    }
    const profileKey = `gs_user_profile_${uid}`;
    const existingProfile = readLocalJson(profileKey, null);
    if (existingProfile && Array.isArray(existingProfile.selectedArtists)) {
      const nextSelected = existingProfile.selectedArtists.filter((a) => String(a.id) !== targetId);
      saveUserProfile(uid, { selectedArtists: nextSelected }).catch(() => {});
    }
  } else {
    const entry = {
      id: targetId,
      name: artist.name || 'Artist',
      image: artist.image || '',
      provider: artist.provider || 'jiosaavn',
      dominantLanguage: artist.dominantLanguage || '',
      followedAt: new Date().toISOString(),
    };
    updated = [entry, ...current];
    writeLocalJson(localKey, updated);
    if (db && uid) {
      setDoc(doc(db, 'users', uid, 'musicFollowedArtists', targetId), entry, { merge: true }).catch(() => {});
    }
  }
  return { isFollowed: !exists, items: updated };
}

export async function getUserPlaylists(uid) {
  if (!uid) return [];
  const localKey = `gs_music_playlists_${uid}`;
  const local = readLocalJson(localKey, []);
  if (!db) return local;
  try {
    const q = query(collection(db, 'users', uid, 'musicPlaylists'), orderBy('updatedAt', 'desc'));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    writeLocalJson(localKey, items);
    return items;
  } catch {
    return local;
  }
}

export async function createUserPlaylist(
  uid,
  {
    name,
    description = '',
    isPublic = false,
    initialTracks = [],
    coverImage = '',
    sourceId = '',
    collectionType = 'playlist',
  }
) {
  if (!uid) return null;
  const cleanName = (name || '').trim() || 'Untitled Playlist';
  const localKey = `gs_music_playlists_${uid}`;
  const current = await getUserPlaylists(uid);
  const cleanSourceId = String(sourceId || '').trim();
  if (cleanSourceId) {
    const existing = current.find((p) => String(p?.sourceId || '') === cleanSourceId);
    if (existing) return existing;
  }

  const id = `pl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const tracks = initialTracks.map(cleanTrackForStorage).filter(Boolean);
  const playlist = {
    id,
    ownerId: uid,
    name: cleanName,
    description: description.trim(),
    isPublic: Boolean(isPublic),
    coverImage: coverImage || tracks[0]?.image || '',
    tracks,
    sourceId: cleanSourceId,
    collectionType: collectionType === 'album' ? 'album' : 'playlist',
    likesCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const next = [playlist, ...current];
  writeLocalJson(localKey, next);

  if (db && uid) {
    setDoc(doc(db, 'users', uid, 'musicPlaylists', id), playlist).catch(() => {});
  }
  return playlist;
}

export async function updateUserPlaylist(uid, playlistId, patch) {
  if (!uid) return null;
  const localKey = `gs_music_playlists_${uid}`;
  const current = await getUserPlaylists(uid);
  const target = current.find((p) => p.id === playlistId);
  if (!target) return null;

  const updated = {
    ...target,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  if (Array.isArray(updated.tracks) && !patch.coverImage) {
    updated.coverImage = updated.tracks[0]?.image || updated.coverImage || '';
  }

  const next = current.map((p) => (p.id === playlistId ? updated : p));
  writeLocalJson(localKey, next);

  if (db && uid) {
    setDoc(doc(db, 'users', uid, 'musicPlaylists', playlistId), updated, { merge: true }).catch(() => {});
  }
  return updated;
}

export async function deleteUserPlaylist(uid, playlistId) {
  if (!uid) return [];
  const localKey = `gs_music_playlists_${uid}`;
  const current = await getUserPlaylists(uid);
  const next = current.filter((p) => p.id !== playlistId);
  writeLocalJson(localKey, next);
  if (db && uid) {
    deleteDoc(doc(db, 'users', uid, 'musicPlaylists', playlistId)).catch(() => {});
  }
  return next;
}

export async function addTrackToUserPlaylist(uid, playlistId, songsOrSingle) {
  const current = await getUserPlaylists(uid);
  const target = current.find((p) => p.id === playlistId);
  if (!target) return null;

  const incoming = (Array.isArray(songsOrSingle) ? songsOrSingle : [songsOrSingle])
    .map(cleanTrackForStorage)
    .filter(Boolean);

  const existingIds = new Set((target.tracks || []).map((t) => t.id));
  const merged = [...(target.tracks || []), ...incoming.filter((t) => !existingIds.has(t.id))];
  return updateUserPlaylist(uid, playlistId, {
    tracks: merged,
    coverImage: target.coverImage || merged[0]?.image || '',
  });
}

export async function removeTrackFromUserPlaylist(uid, playlistId, songId) {
  const current = await getUserPlaylists(uid);
  const target = current.find((p) => p.id === playlistId);
  if (!target) return null;
  const filtered = (target.tracks || []).filter((t) => t.id !== songId);
  return updateUserPlaylist(uid, playlistId, { tracks: filtered });
}

export async function reorderPlaylistTrack(uid, playlistId, fromIdx, toIdx) {
  const current = await getUserPlaylists(uid);
  const target = current.find((p) => p.id === playlistId);
  if (!target) return null;
  const list = [...(target.tracks || [])];
  if (fromIdx < 0 || toIdx < 0 || fromIdx >= list.length || toIdx >= list.length) return target;
  const [moved] = list.splice(fromIdx, 1);
  list.splice(toIdx, 0, moved);
  return updateUserPlaylist(uid, playlistId, { tracks: list });
}

/**
 * Deterministic Smart Playlists computed strictly from user's genuine Firestore/local library data
 * (listening history + favorites + metadata). Never fabricates fake songs.
 */
export function buildSmartPlaylists({ favorites = [], recentlyPlayed = [], playlists = [] }) {
  const poolMap = new Map();
  [...favorites, ...recentlyPlayed, ...playlists.flatMap((p) => p.tracks || [])].forEach((song) => {
    if (song?.id && !poolMap.has(song.id)) poolMap.set(song.id, song);
  });
  const allKnown = Array.from(poolMap.values());

  const mostPlayed = [...recentlyPlayed]
    .sort((a, b) => (b.userPlayCount || 1) - (a.userPlayCount || 1))
    .slice(0, 25);

  const recentFavorites = [...favorites].slice(0, 25);

  const hindiCollection = allKnown.filter(
    (s) => (s.language || '').toLowerCase() === 'hindi'
  );

  const bengaliCollection = allKnown.filter(
    (s) => (s.language || '').toLowerCase() === 'bengali'
  );

  const romanticKeywords = /\b(love|pyaar|pyar|ishq|dil|mohabbat|romantic|aashiqui|sanam|tum|hum|tere|mera|bhalobasha|mon)\b/i;
  const romanticCollection = allKnown.filter(
    (s) =>
      romanticKeywords.test(s.title || '') ||
      romanticKeywords.test(s.albumName || '') ||
      romanticKeywords.test(s.genre || '')
  );

  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const playedRecentlyIds = new Set(
    recentlyPlayed
      .filter((s) => s.playedAt && new Date(s.playedAt).getTime() >= thirtyDaysAgo)
      .map((s) => s.id)
  );
  const notPlayedRecently = favorites.filter((s) => !playedRecentlyIds.has(s.id));

  return [
    {
      id: 'smart_most_played',
      isSmart: true,
      name: 'Most Played',
      description: 'Auto-ranked by your real listening play counts',
      tracks: mostPlayed,
      coverImage: mostPlayed[0]?.image || '',
    },
    {
      id: 'smart_recent_favorites',
      isSmart: true,
      name: 'Recently Added Favorites',
      description: 'Your newest liked tracks synced across devices',
      tracks: recentFavorites,
      coverImage: recentFavorites[0]?.image || '',
    },
    {
      id: 'smart_hindi',
      isSmart: true,
      name: 'Hindi Collection',
      description: 'Hindi tracks from your favorites & listening history',
      tracks: hindiCollection,
      coverImage: hindiCollection[0]?.image || '',
    },
    {
      id: 'smart_bengali',
      isSmart: true,
      name: 'Bengali Collection',
      description: 'Bangla songs across your saved library',
      tracks: bengaliCollection,
      coverImage: bengaliCollection[0]?.image || '',
    },
    {
      id: 'smart_romantic',
      isSmart: true,
      name: 'Romantic Collection',
      description: 'Soulful love ballads matched from your library metadata',
      tracks: romanticCollection,
      coverImage: romanticCollection[0]?.image || '',
    },
    {
      id: 'smart_not_played',
      isSmart: true,
      name: 'Not Played Recently',
      description: 'Saved favorites you have not replayed recently',
      tracks: notPlayedRecently,
      coverImage: notPlayedRecently[0]?.image || '',
    },
  ].filter((sp) => sp.tracks.length > 0);
}
