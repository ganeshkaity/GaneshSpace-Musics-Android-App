"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  addTrackToUserPlaylist,
  buildSmartPlaylists,
  createUserPlaylist,
  deleteUserPlaylist,
  getFavoriteSongs,
  getFollowedArtists,
  getMusicSettings,
  getRecentlyPlayedSongs,
  getRecentPlaylists,
  getUserPlaylists,
  recordRecentPlaylistLocalAndFirestore,
  recordRecentlyPlayedLocalAndFirestore,
  removeTrackFromUserPlaylist,
  reorderPlaylistTrack,
  saveMusicSettings,
  toggleFavoriteSong,
  toggleFollowArtist,
  updateUserPlaylist,
} from '../lib/music/firestoreClient';
import { DEFAULT_MUSIC_SETTINGS } from '../types/music';
import {
  createTitleMatcher,
  fetchAlgorithmicQueue,
  getNormalizedTitleKey,
} from '../lib/music/queueAlgorithm';
import { DEFAULT_BACKEND_ORIGIN } from '../lib/native/capacitorApiShim';
import {
  canUseNativeMusicPlayer,
  NativeMusicPlayer,
  resolvePlayableUrlForTrack,
  serializeTrackForNative,
} from '../lib/native/nativeMusicPlayer';

const MusicPlayerContext = createContext(null);

const getPlayerStorageKey = (uid) => (uid ? `gs_music_player_state_v1_${uid}` : '');
const PLAYBACK_SPEED_STORAGE_KEY = 'gs_music_playback_speed_v1';

function clampPlaybackRate(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return 1;
  const clamped = Math.min(10, Math.max(0.25, num));
  return Math.round(clamped * 100) / 100;
}

export function useMusicPlayer() {
  const ctx = useContext(MusicPlayerContext);
  if (!ctx) {
    throw new Error('useMusicPlayer must be used inside <MusicPlayerProvider>');
  }
  return ctx;
}

function getEffectiveStreamUrl(song, settings) {
  if (!song) return { url: '', isPreview: false, sourceLabel: 'Unavailable' };
  if (song.customMediaUrl) {
    return { url: song.customMediaUrl, isPreview: false, sourceLabel: 'Authorized Custom Source' };
  }
  const qMap = song.streamUrlsByQuality || {};
  const prefQ = settings?.audioQuality || '320kbps';
  const saavnStream =
    qMap[prefQ] ||
    qMap['320kbps'] ||
    qMap['160kbps'] ||
    qMap['96kbps'] ||
    song.streamUrl ||
    '';

  if (saavnStream && !song.isPreviewOnly) {
    return { url: saavnStream, isPreview: false, sourceLabel: 'JioSaavn HD Stream' };
  }
  if (saavnStream && song.isPreviewOnly) {
    return { url: saavnStream, isPreview: true, sourceLabel: 'Official Preview' };
  }
  if (song.itunesPreviewUrl) {
    return { url: song.itunesPreviewUrl, isPreview: true, sourceLabel: 'Apple iTunes 30s Preview' };
  }
  return { url: '', isPreview: false, sourceLabel: 'No Audio Stream' };
}

function needsStreamEnrichment(song, forceRefresh = false) {
  if (!song || song.customMediaUrl) return false;
  return (
    forceRefresh ||
    (song.provider === 'jiosaavn' &&
      (song.isPreviewOnly ||
        !song.streamUrl ||
        !song.streamUrlsByQuality ||
        Object.keys(song.streamUrlsByQuality).length === 0))
  );
}

function syncMediaSessionMetadata(song) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !song) return;
  try {
    navigator.mediaSession.metadata = new window.MediaMetadata({
      title: song.title || 'Unknown Track',
      artist: song.primaryArtistsText || 'GaneshSpace Music',
      album: song.albumName || 'GaneshSpace',
      artwork: song.image
        ? [{ src: song.image, sizes: '512x512', type: 'image/jpeg' }]
        : [],
    });
  } catch {
    // Ignore unsupported MediaMetadata environments
  }
}

function syncMediaSessionPositionState(audio) {
  if (
    typeof navigator === 'undefined' ||
    !('mediaSession' in navigator) ||
    typeof navigator.mediaSession.setPositionState !== 'function' ||
    !audio
  ) {
    return;
  }
  const dur = Number(audio.duration);
  const pos = Number(audio.currentTime || 0);
  if (!Number.isFinite(dur) || dur <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: dur,
      playbackRate: Number(audio.playbackRate) > 0 ? audio.playbackRate : 1,
      position: Math.max(0, Math.min(pos, dur)),
    });
  } catch {
    // Ignore transient position state errors
  }
}

export function MusicPlayerProvider({ children }) {
  const { currentUser, userProfile } = useAuth();
  const uid = currentUser?.uid || '';

  const audioRef = useRef(null);
  const isNativeAudioRef = useRef(false);
  const [isNativeAudio, setIsNativeAudio] = useState(false);
  const nativeRestoredRef = useRef(false);
  const lastNativePosMsRef = useRef(0);
  const followedArtistsRef = useRef([]);
  const userProfileRef = useRef(null);
  const fetchAndAppendRadioTracksRef = useRef(null);
  const plannedShuffleTargetRef = useRef({ queueLen: 0, forIndex: -1, nextIdx: -1 });
  const volumeRef = useRef(0.85);
  const isMutedRef = useRef(false);
  const listenedSecondsRef = useRef(0);
  const playLoggedForSessionRef = useRef('');
  const playerRestoredUidRef = useRef('');

  // Playback retry & failure recovery refs (5s retry -> next song)
  const playbackAttemptIdRef = useRef(0);
  const retryTimersRef = useRef([]);
  const skipTimerRef = useRef(null);
  const trackStartedPlayingRef = useRef(false);
  const consecutiveFailCountRef = useRef(0);
  const retryActiveForAttemptRef = useRef(0);
  const queueRef = useRef([]);
  const queueIndexRef = useRef(-1);
  const preQueueLengthRef = useRef(0);
  const radioExcludeIdsRef = useRef([]);
  const radioExcludeTitlesRef = useRef([]);
  const recentlyPlayedRef = useRef([]);
  const playNextRef = useRef(null);
  const playPreviousRef = useRef(null);
  const seekToRef = useRef(null);
  const startTrackInAudioRef = useRef(null);
  const radioRequestIdRef = useRef(0);
  const endlessPrefetchingRef = useRef(false);
  const preEnrichedIdsRef = useRef(new Set());
  const currentTrackRef = useRef(null);
  const effectiveSourceRef = useRef({ url: '', isPreview: false, sourceLabel: 'No Audio Stream' });
  const uidRef = useRef('');
  const settingsRef = useRef(DEFAULT_MUSIC_SETTINGS);
  const shuffleRef = useRef(false);
  const repeatModeRef = useRef('off');
  const playbackRateRef = useRef(1);
  const isPlayingRef = useRef(false);
  const pausedByVoiceRef = useRef(false);
  const scheduleRetryAndNextRef = useRef(null);
  const lastMediaPosSyncRef = useRef(0);
  const lastTimeUpdateTsRef = useRef(0);
  const saveTimerRef = useRef(null);

  const [queue, setQueue] = useState([]);
  const [queueIndex, setQueueIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState('off'); // 'off' | 'all' | 'one'
  const [playbackRate, setPlaybackRateState] = useState(1);
  const [isExpanded, setIsExpandedState] = useState(false);
  const isExpandedRef = useRef(false);
  const [isLyricsFullscreen, setIsLyricsFullscreenState] = useState(false);
  const isLyricsFullscreenRef = useRef(false);
  const [showQueueDrawer, setShowQueueDrawer] = useState(false);
  const [showLyricsModal, setShowLyricsModal] = useState(false);
  const [playbackError, setPlaybackError] = useState('');
  const [youtubeMode, setYoutubeMode] = useState(false);
  const [sleepTimerMinutes, setSleepTimerMinutesState] = useState(0);
  const [sleepTimerRemainingSec, setSleepTimerRemainingSec] = useState(0);

  // User Library & Settings
  const [settings, setSettings] = useState(DEFAULT_MUSIC_SETTINGS);
  const [favorites, setFavorites] = useState([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState([]);
  const [recentPlaylists, setRecentPlaylists] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [followedArtists, setFollowedArtists] = useState([]);
  const [playlistPickerSong, setPlaylistPickerSong] = useState(null);
  const [shareItem, setShareItem] = useState(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [ytDlpAvailable, setYtDlpAvailable] = useState(false);

  const currentTrack = queueIndex >= 0 && queue[queueIndex] ? queue[queueIndex] : null;
  const effectiveSource = useMemo(() => getEffectiveStreamUrl(currentTrack, settings), [currentTrack, settings]);
  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);
  const followedArtistIds = useMemo(() => new Set(followedArtists.map((a) => a.id)), [followedArtists]);
  const smartPlaylists = useMemo(
    () => buildSmartPlaylists({ favorites, recentlyPlayed, playlists }),
    [favorites, recentlyPlayed, playlists]
  );

  const clearPlaybackRetryTimers = useCallback(() => {
    retryTimersRef.current.forEach((id) => clearTimeout(id));
    retryTimersRef.current = [];
    if (skipTimerRef.current) {
      clearTimeout(skipTimerRef.current);
      skipTimerRef.current = null;
    }
    retryActiveForAttemptRef.current = 0;
  }, []);

  useEffect(() => {
    queueRef.current = queue;
    queueIndexRef.current = queueIndex;
  }, [queue, queueIndex]);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
    effectiveSourceRef.current = effectiveSource;
    uidRef.current = uid;
    settingsRef.current = settings;
    shuffleRef.current = shuffle;
    repeatModeRef.current = repeatMode;
    playbackRateRef.current = playbackRate;
    isPlayingRef.current = isPlaying;
    recentlyPlayedRef.current = Array.isArray(recentlyPlayed) ? recentlyPlayed : [];
    followedArtistsRef.current = Array.isArray(followedArtists) ? followedArtists : [];
    userProfileRef.current = userProfile || null;
  }, [currentTrack, effectiveSource, uid, settings, shuffle, repeatMode, playbackRate, isPlaying, recentlyPlayed, followedArtists, userProfile]);

  const buildNativeQueueContext = useCallback((baseQueue = null) => {
    const activeQueue = Array.isArray(baseQueue) ? baseQueue : queueRef.current || [];
    const recent100 = (recentlyPlayedRef.current || []).slice(0, 100);
    const excludeIds = Array.from(
      new Set([
        ...activeQueue.map((t) => t?.id).filter(Boolean).map(String),
        ...(radioExcludeIdsRef.current || []).map(String),
        ...recent100.map((t) => t?.id).filter(Boolean).map(String),
      ])
    ).slice(0, 160);
    const excludeTitles = Array.from(
      new Set([
        ...activeQueue.map((t) => t?.title).filter(Boolean),
        ...(radioExcludeTitlesRef.current || []),
        ...recent100.map((t) => t?.title).filter(Boolean),
      ])
    ).slice(0, 160);
    const prefLangs =
      Array.isArray(userProfileRef.current?.preferredLanguages) &&
      userProfileRef.current.preferredLanguages.length > 0
        ? userProfileRef.current.preferredLanguages
        : Array.isArray(settingsRef.current?.preferredLanguages) &&
            settingsRef.current.preferredLanguages.length > 0
          ? settingsRef.current.preferredLanguages
          : [settingsRef.current?.preferredLanguage || 'hindi'];
    return {
      backendOrigin: DEFAULT_BACKEND_ORIGIN,
      followedArtists: (followedArtistsRef.current || []).slice(0, 20),
      selectedArtists: (
        userProfileRef.current?.selectedArtists ||
        settingsRef.current?.selectedArtists ||
        []
      ).slice(0, 20),
      preferredLanguages: prefLangs,
      artworkSource: settingsRef.current?.artworkSource || 'jiosaavn',
      audioQuality: settingsRef.current?.audioQuality || '320kbps',
      excludeIds,
      excludeTitles,
      radioEnabled: true,
    };
  }, []);

  const syncNativeQueueContext = useCallback(
    (baseQueue = null) => {
      if (!isNativeAudioRef.current) return;
      NativeMusicPlayer.setQueueContext({
        contextJson: JSON.stringify(buildNativeQueueContext(baseQueue)),
      }).catch(() => {});
    },
    [buildNativeQueueContext]
  );

  const parseNativeTrackObj = useCallback((rawTrack) => {
    if (!rawTrack) return null;
    if (rawTrack.rawJson) {
      try {
        const parsed = JSON.parse(rawTrack.rawJson);
        if (parsed && parsed.id) return parsed;
      } catch {}
    }
    if (!rawTrack.id) return null;
    return {
      id: String(rawTrack.id),
      title: String(rawTrack.title || 'Unknown Track'),
      primaryArtistsText: String(rawTrack.artist || 'GaneshSpace Music'),
      albumName: String(rawTrack.album || ''),
      image: String(rawTrack.artworkUrl || ''),
      streamUrl: String(rawTrack.streamUrl || ''),
      durationSec: Number(rawTrack.durationSec || 0),
      isPreviewOnly: Boolean(rawTrack.isPreview),
    };
  }, []);

  const drainNativePlayedHistoryRef = useRef(null);
  const drainingHistoryRef = useRef(false);

  const drainNativePlayedHistory = useCallback(async (explicitUid = '') => {
    if (!isNativeAudioRef.current || drainingHistoryRef.current) return;
    const activeUid = explicitUid || uidRef.current;
    // Wait until auth uid is available so drained tracks are never dropped before login loads
    if (!activeUid) return;
    drainingHistoryRef.current = true;
    try {
      const res = await NativeMusicPlayer.drainPlayedHistory();
      const items = Array.isArray(res?.items) ? res.items : [];
      if (items.length === 0) return;

      let latestRecent = null;
      for (const entry of items) {
        const track = parseNativeTrackObj(entry);
        if (!track?.id) continue;
        const playedAt =
          typeof entry?.playedAt === 'string' && entry.playedAt.trim()
            ? entry.playedAt.trim()
            : new Date().toISOString();
        const listenedSeconds = Math.max(1, Math.round(Number(entry?.listenedSeconds || 12)));
        latestRecent = await recordRecentlyPlayedLocalAndFirestore(activeUid, track, { playedAt });
        fetch('/api/music/stats', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: activeUid,
            song: track,
            listenedSeconds,
          }),
        }).catch(() => {});
      }
      if (Array.isArray(latestRecent) && latestRecent.length > 0) {
        setRecentlyPlayed(latestRecent);
      }
    } catch {
      // Non-fatal: history remains queued on native side if bridge call failed
    } finally {
      drainingHistoryRef.current = false;
    }
  }, [parseNativeTrackObj]);

  useEffect(() => {
    drainNativePlayedHistoryRef.current = drainNativePlayedHistory;
  }, [drainNativePlayedHistory]);

  const logListeningIfReady = useCallback((activeTrack) => {
    if (!activeTrack) return;
    // On Capacitor Android, MusicPlaybackService natively tracks play time (including screen-off)
    // and commits to SharedPreferences for drainNativePlayedHistory() to avoid double-counting.
    if (isNativeAudioRef.current) return;
    const activeSource = getEffectiveStreamUrl(activeTrack, settingsRef.current);
    const activeUid = uidRef.current;
    if (
      playLoggedForSessionRef.current !== activeTrack.id &&
      listenedSecondsRef.current >= (activeSource?.isPreview ? 8 : 12)
    ) {
      playLoggedForSessionRef.current = activeTrack.id;
      recordRecentlyPlayedLocalAndFirestore(activeUid, activeTrack).then((updatedRecent) => {
        if (Array.isArray(updatedRecent) && updatedRecent.length > 0) {
          setRecentlyPlayed(updatedRecent);
        }
      });
      fetch('/api/music/stats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: activeUid,
          song: activeTrack,
          listenedSeconds: Math.round(listenedSecondsRef.current),
        }),
      }).catch(() => {});
    }
  }, []);

  // Initialize Capacitor native Media3 ExoPlayer bridge once (authoritative engine on Android APK)
  useEffect(() => {
    if (!canUseNativeMusicPlayer()) return undefined;
    isNativeAudioRef.current = true;
    setIsNativeAudio(true);

    let disposed = false;
    const listeners = [];

    const parseNativeTrack = (rawTrack) => {
      if (!rawTrack) return null;
      if (rawTrack.rawJson) {
        try {
          const parsed = JSON.parse(rawTrack.rawJson);
          if (parsed && parsed.id) return parsed;
        } catch {}
      }
      if (!rawTrack.id) return null;
      return {
        id: String(rawTrack.id),
        title: String(rawTrack.title || 'Unknown Track'),
        primaryArtistsText: String(rawTrack.artist || 'GaneshSpace Music'),
        albumName: String(rawTrack.album || ''),
        image: String(rawTrack.artworkUrl || ''),
        streamUrl: String(rawTrack.streamUrl || ''),
        durationSec: Number(rawTrack.durationSec || 0),
        isPreviewOnly: Boolean(rawTrack.isPreview),
      };
    };

    const hydrateFromNativeState = async () => {
      try {
        await NativeMusicPlayer.initialize();
        const qRes = await NativeMusicPlayer.getQueue().catch(() => null);
        const st = await NativeMusicPlayer.getCurrentState().catch(() => null);
        if (disposed) return;
        const parsedQueue = Array.isArray(qRes?.tracks)
          ? qRes.tracks.map(parseNativeTrack).filter(Boolean)
          : [];
        if (parsedQueue.length > 0) {
          nativeRestoredRef.current = true;
          queueRef.current = parsedQueue;
          setQueue(parsedQueue);
          const idx = Math.min(
            Math.max(0, Number(st?.currentIndex ?? 0)),
            parsedQueue.length - 1
          );
          queueIndexRef.current = idx;
          setQueueIndex(idx);
          currentTrackRef.current = parsedQueue[idx];
        }
        if (st) {
          setIsPlaying(Boolean(st.isPlaying));
          isPlayingRef.current = Boolean(st.isPlaying);
          setIsBuffering(Boolean(st.isBuffering));
          if (Number.isFinite(st.positionMs) && st.positionMs >= 0) {
            setCurrentTime(st.positionMs / 1000);
            lastNativePosMsRef.current = st.positionMs;
          }
          if (Number.isFinite(st.durationMs) && st.durationMs > 0) {
            setDuration(st.durationMs / 1000);
          }
          if (st.repeatMode === 'off' || st.repeatMode === 'all' || st.repeatMode === 'one') {
            repeatModeRef.current = st.repeatMode;
            setRepeatMode(st.repeatMode);
          }
          if (typeof st.shuffle === 'boolean') {
            shuffleRef.current = st.shuffle;
            setShuffle(st.shuffle);
          }
          if (typeof st.playbackRate === 'number' && st.playbackRate > 0) {
            playbackRateRef.current = st.playbackRate;
            setPlaybackRateState(st.playbackRate);
          }
          if (st.error) {
            setPlaybackError(String(st.error));
          }
        }
        // Catch up any songs played while screen was off or before reload
        drainNativePlayedHistoryRef.current?.();
      } catch {}
    };

    const bind = (eventName, handler) => {
      NativeMusicPlayer.addListener(eventName, handler)
        .then((handle) => {
          if (disposed) handle?.remove?.();
          else listeners.push(handle);
        })
        .catch(() => {});
    };

    bind('playbackStateChanged', (evt) => {
      if (disposed) return;
      const playing = Boolean(evt?.isPlaying);
      isPlayingRef.current = playing;
      setIsPlaying(playing);
      if (playing) {
        setPlaybackError('');
      }
      lastTimeUpdateTsRef.current = Date.now();
    });

    bind('bufferingChanged', (evt) => {
      if (disposed) return;
      setIsBuffering(Boolean(evt?.isBuffering));
    });

    bind('currentTrackChanged', (evt) => {
      if (disposed) return;
      const parsed = parseNativeTrack(evt?.track);
      const nextIdx = typeof evt?.index === 'number' ? evt.index : -1;
      if (nextIdx >= 0 && nextIdx < (queueRef.current || []).length) {
        queueIndexRef.current = nextIdx;
        setQueueIndex(nextIdx);
      } else if (parsed?.id) {
        const matchIdx = (queueRef.current || []).findIndex(
          (t) => String(t?.id || '') === String(parsed.id)
        );
        if (matchIdx >= 0) {
          queueIndexRef.current = matchIdx;
          setQueueIndex(matchIdx);
        }
      }
      if (parsed) {
        currentTrackRef.current = parsed;
      }
      listenedSecondsRef.current = 0;
      playLoggedForSessionRef.current = '';
      lastNativePosMsRef.current = 0;
      lastTimeUpdateTsRef.current = Date.now();
      setPlaybackError('');
      if (typeof document === 'undefined' || !document.hidden) {
        setCurrentTime(0);
      }
      if (Number(parsed?.durationSec) > 0) {
        setDuration(Number(parsed.durationSec));
      }
    });

    bind('positionChanged', (evt) => {
      if (disposed) return;
      const posMs = Number(evt?.positionMs || 0);
      const durMs = Number(evt?.durationMs || 0);
      if (durMs > 0 && (typeof document === 'undefined' || !document.hidden)) {
        setDuration(durMs / 1000);
      }
      if (isPlayingRef.current) {
        const ts = Date.now();
        const prevTs = lastTimeUpdateTsRef.current || ts;
        const dtSec = Math.min(2.5, Math.max(0, (ts - prevTs) / 1000));
        lastTimeUpdateTsRef.current = ts;
        listenedSecondsRef.current += dtSec;
        logListeningIfReady(currentTrackRef.current);
      }
      lastNativePosMsRef.current = posMs;
      if (typeof document === 'undefined' || !document.hidden) {
        setCurrentTime(posMs / 1000);
      }
    });

    bind('durationChanged', (evt) => {
      if (disposed) return;
      const durMs = Number(evt?.durationMs || 0);
      if (durMs > 0) setDuration(durMs / 1000);
    });

    bind('playbackError', (evt) => {
      if (disposed) return;
      const msg = evt?.message ? String(evt.message) : 'Track playback issue — advancing...';
      setPlaybackError(msg);
      if (evt?.fatal) {
        setIsPlaying(false);
        setIsBuffering(false);
      }
    });

    bind('playedHistoryUpdated', () => {
      if (disposed) return;
      drainNativePlayedHistoryRef.current?.();
    });

    bind('queueChanged', (evt) => {
      if (disposed) return;
      const parsedQueue = Array.isArray(evt?.tracks)
        ? evt.tracks.map(parseNativeTrack).filter(Boolean)
        : null;
      if (parsedQueue && parsedQueue.length > 0) {
        queueRef.current = parsedQueue;
        setQueue(parsedQueue);
      }
      if (typeof evt?.currentIndex === 'number' && evt.currentIndex >= 0) {
        queueIndexRef.current = evt.currentIndex;
        setQueueIndex(evt.currentIndex);
      }
    });

    bind('queueNeedsMoreItems', () => {
      if (disposed || endlessPrefetchingRef.current) return;
      const liveQueue = queueRef.current || [];
      if (liveQueue.length === 0 || repeatModeRef.current === 'one') return;
      endlessPrefetchingRef.current = true;
      const seed = liveQueue[liveQueue.length - 1] || currentTrackRef.current;
      const reqId = radioRequestIdRef.current;
      fetchAndAppendRadioTracksRef.current?.(seed, liveQueue, reqId).finally(() => {
        endlessPrefetchingRef.current = false;
      });
    });

    hydrateFromNativeState();

    return () => {
      disposed = true;
      listeners.forEach((h) => {
        try {
          h?.remove?.();
        } catch {}
      });
    };
  }, [logListeningIfReady]);

  // Restore saved playback speed on mount before/outside auth restore
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedSpeed = window.localStorage.getItem(PLAYBACK_SPEED_STORAGE_KEY);
      if (savedSpeed !== null) {
        const rate = clampPlaybackRate(savedSpeed);
        playbackRateRef.current = rate;
        setPlaybackRateState(rate);
      }
    } catch {
      // Ignore storage read error
    }
  }, []);

  const reloadUserLibrary = useCallback(async (targetUid) => {
    if (!targetUid) return;
    const [s, favs, recent, recPls, pls, artists] = await Promise.all([
      getMusicSettings(targetUid),
      getFavoriteSongs(targetUid),
      getRecentlyPlayedSongs(targetUid),
      getRecentPlaylists(targetUid),
      getUserPlaylists(targetUid),
      getFollowedArtists(targetUid),
    ]);
    setSettings(s);
    setShuffle(Boolean(s.defaultShuffle));
    setRepeatMode(s.defaultRepeat || 'off');
    setFavorites(favs);
    setRecentlyPlayed(recent);
    setRecentPlaylists(recPls);
    setPlaylists(pls);
    setFollowedArtists(artists);
    // Drain any tracks played natively while screen was off / before load so they merge on top of Firestore history
    if (isNativeAudioRef.current) {
      drainNativePlayedHistoryRef.current?.(targetUid);
    }
  }, []);

  // Load persisted library & player state once auth settles or user switches
  useEffect(() => {
    let active = true;
    clearPlaybackRetryTimers();
    playbackAttemptIdRef.current += 1;

    if (!uid) {
      playerRestoredUidRef.current = '';
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
      }
      setQueue([]);
      setQueueIndex(-1);
      setIsPlaying(false);
      setIsBuffering(false);
      setCurrentTime(0);
      setDuration(0);
      setPlaybackError('');
      setIsExpandedState(false);
      isExpandedRef.current = false;
      setIsLyricsFullscreenState(false);
      isLyricsFullscreenRef.current = false;
      setSettings(DEFAULT_MUSIC_SETTINGS);
      setFavorites([]);
      setRecentlyPlayed([]);
      setRecentPlaylists([]);
      setPlaylists([]);
      setFollowedArtists([]);
      return () => {
        active = false;
      };
    }

    // Reset transient player state before loading this user's saved state
    // (Skip clearing queue/playing state when reconnecting to an active native Media3 service)
    if (!isNativeAudioRef.current || !nativeRestoredRef.current) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
      }
      if (!isNativeAudioRef.current) {
        setIsPlaying(false);
        setIsBuffering(false);
        setPlaybackError('');
        setQueue([]);
        setQueueIndex(-1);
      }
    }

    (async () => {
      const [s, favs, recent, recPls, pls, artists] = await Promise.all([
        getMusicSettings(uid),
        getFavoriteSongs(uid),
        getRecentlyPlayedSongs(uid),
        getRecentPlaylists(uid),
        getUserPlaylists(uid),
        getFollowedArtists(uid),
      ]);
      if (!active) return;
      setSettings(s);
      setShuffle(Boolean(s.defaultShuffle));
      setRepeatMode(s.defaultRepeat || 'off');
      setFavorites(favs);
      setRecentlyPlayed(recent);
      setRecentPlaylists(recPls);
      setPlaylists(pls);
      setFollowedArtists(artists);

      // Restore user-specific saved queue/volume/position
      if (typeof window !== 'undefined') {
        try {
          const storageKey = getPlayerStorageKey(uid);
          const raw = storageKey ? window.localStorage.getItem(storageKey) : null;
          if (raw) {
            const saved = JSON.parse(raw);
            if (!nativeRestoredRef.current && Array.isArray(saved.queue) && saved.queue.length > 0) {
              setQueue(saved.queue);
              setQueueIndex(Math.min(Math.max(0, Number(saved.queueIndex || 0)), saved.queue.length - 1));
              if (typeof saved.currentTime === 'number' && saved.currentTime > 0) {
                setCurrentTime(saved.currentTime);
              }
              const params = new URLSearchParams(window.location.search);
              if (params.get('player') === 'true') {
                isExpandedRef.current = true;
                setIsExpandedState(true);
              }
              if (params.get('lyrics_fullsc') === 'true') {
                isExpandedRef.current = true;
                setIsExpandedState(true);
                isLyricsFullscreenRef.current = true;
                setIsLyricsFullscreenState(true);
              }
            }
            if (typeof saved.volume === 'number') setVolumeState(saved.volume);
            if (typeof saved.isMuted === 'boolean') setIsMuted(saved.isMuted);
            if (typeof saved.shuffle === 'boolean') setShuffle(saved.shuffle);
            if (saved.repeatMode) setRepeatMode(saved.repeatMode);
            if (typeof saved.playbackRate === 'number') {
              const rate = clampPlaybackRate(saved.playbackRate);
              playbackRateRef.current = rate;
              setPlaybackRateState(rate);
            }
          }
        } catch {
          // Ignore corrupt cache
        }
        playerRestoredUidRef.current = uid;
      }
    })();

    // Probe server yt-dlp availability silently once
    fetch('/api/music/download')
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.ytDlpAvailable) setYtDlpAvailable(true);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [uid, clearPlaybackRetryTimers]);

  // Keep context synchronized if settings/preferences are updated externally (e.g. /preferences)
  useEffect(() => {
    if (typeof window === 'undefined' || !uid) return undefined;
    const onSettingsUpdated = () => {
      reloadUserLibrary(uid);
    };
    window.addEventListener('ganeshspace_music_settings_updated', onSettingsUpdated);
    return () => window.removeEventListener('ganeshspace_music_settings_updated', onSettingsUpdated);
  }, [uid, reloadUserLibrary]);

  // Save user-specific queue/volume/playback state safely (debounced & skipped during background ticks)
  const persistPlayerState = useCallback(() => {
    if (typeof window === 'undefined') return;
    const activeUid = uidRef.current;
    if (!activeUid || playerRestoredUidRef.current !== activeUid) return;
    try {
      const storageKey = getPlayerStorageKey(activeUid);
      if (!storageKey) return;
      const audio = audioRef.current;
      const liveTime = audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          queue: (queueRef.current || []).slice(0, 60),
          queueIndex: queueIndexRef.current,
          currentTime: Math.floor(liveTime || 0),
          volume: volumeRef.current,
          isMuted: isMutedRef.current,
          shuffle: shuffleRef.current,
          repeatMode: repeatModeRef.current,
          playbackRate: playbackRateRef.current,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, []);

  const currentTimeBucket = Math.floor(currentTime / 10);
  useEffect(() => {
    if (typeof window === 'undefined' || !uid) return undefined;
    if (playerRestoredUidRef.current !== uid) return undefined;
    if (typeof document !== 'undefined' && document.hidden) return undefined;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      persistPlayerState();
    }, 350);
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [uid, queue, queueIndex, currentTimeBucket, volume, isMuted, shuffle, repeatMode, playbackRate, persistPlayerState]);

  // Sync Audio volume & mute
  useEffect(() => {
    volumeRef.current = volume;
    isMutedRef.current = isMuted;
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = Boolean(isMuted);
    audio.volume = isMuted ? 0 : Math.min(1, Math.max(0, volume));
  }, [volume, isMuted]);

  // Sync Audio playbackRate live and enforce pitch preservation
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.playbackRate = playbackRate;
      if ('preservesPitch' in audio) audio.preservesPitch = true;
    } catch {
      // Ignore unsupported extreme speed errors
    }
    syncMediaSessionPositionState(audio);
  }, [playbackRate]);

  const enrichMissingStreamIfNeeded = useCallback(async (song, forceRefresh = false) => {
    if (!song) return song;
    if (song.customMediaUrl) return song;
    const needsFullUpgrade = needsStreamEnrichment(song, forceRefresh);
    if (!needsFullUpgrade && (song.streamUrl || song.itunesPreviewUrl)) return song;
    try {
      const res = await fetch(
        `/api/music/song/${encodeURIComponent(song.id)}?artworkSource=${settingsRef.current?.artworkSource || 'jiosaavn'}`
      );
      if (!res.ok) return song;
      const data = await res.json();
      if (data?.song) {
        const mergedSong = { ...song, ...data.song };
        const mergeEnriched = (list) =>
          Array.isArray(list) ? list.map((t) => (t.id === song.id ? { ...t, ...data.song } : t)) : list;
        queueRef.current = mergeEnriched(queueRef.current);
        if (currentTrackRef.current?.id === song.id) {
          currentTrackRef.current = { ...currentTrackRef.current, ...data.song };
        }
        // In background (screen off), skip triggering a full React tree re-render just for pre-enrichment;
        // queueRef already holds the updated stream URLs for playNext() & deck handoff.
        const isHiddenBg = typeof document !== 'undefined' && document.hidden;
        if (!isHiddenBg || currentTrackRef.current?.id === song.id) {
          setQueue(mergeEnriched);
        }
        // Push freshly resolved stream URL straight to Android Media3 ExoPlayer when running natively
        if (isNativeAudioRef.current) {
          const playableUrl = resolvePlayableUrlForTrack(mergedSong, settingsRef.current);
          if (playableUrl) {
            NativeMusicPlayer.updateTrackUrl({
              trackId: String(mergedSong.id),
              streamUrl: playableUrl,
              track: serializeTrackForNative(mergedSong, settingsRef.current),
            }).catch(() => {});
          }
        }
        return mergedSong;
      }
    } catch {
      // Handled by 5s retry & next-song fallback
    }
    return song;
  }, []);

  const scheduleRetryAndNext = useCallback(
    (songObj, attemptId) => {
      if (!songObj) return;
      if (attemptId !== playbackAttemptIdRef.current || trackStartedPlayingRef.current) return;
      if (retryActiveForAttemptRef.current === attemptId) return;
      retryActiveForAttemptRef.current = attemptId;
      clearPlaybackRetryTimers();

      // Do not run the 5-second retry or auto-skip to the next song on playback error.
      // Stop cleanly and surface a warning on the Player page.
      setIsBuffering(false);
      setIsPlaying(false);
      setPlaybackError('Playback stopped. Check your connection or tap Play to retry.');
    },
    [clearPlaybackRetryTimers]
  );

  useEffect(() => {
    scheduleRetryAndNextRef.current = scheduleRetryAndNext;
  }, [scheduleRetryAndNext]);

  // Single native <audio> element handoff: keeps Chromium's MediaSession & user-activation
  // continuity intact across arbitrary numbers of tracks when the screen is off.
  // Never await before audio.play() when a stream URL is already known.
  const startTrackInAudio = useCallback((song) => {
    if (!song) return Promise.resolve();
    pausedByVoiceRef.current = false;
    clearPlaybackRetryTimers();
    const attemptId = ++playbackAttemptIdRef.current;
    trackStartedPlayingRef.current = false;
    lastTimeUpdateTsRef.current = Date.now();
    currentTrackRef.current = song;

    const activeSettings = settingsRef.current;
    const initialSrc = getEffectiveStreamUrl(song, activeSettings);
    const isHiddenBg = typeof document !== 'undefined' && document.hidden;

    setPlaybackError('');
    setYoutubeMode(false);
    if (!isHiddenBg) {
      setCurrentTime(0);
    }
    setDuration(Number(song.durationSec || 0));
    listenedSecondsRef.current = 0;
    playLoggedForSessionRef.current = '';
    setIsBuffering(true);
    syncMediaSessionMetadata(song);
    try {
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'playing';
      }
    } catch {}

    const playResolvedSongSync = (resolvedSong, srcUrl) => {
      const audio = audioRef.current;
      if (!audio) return Promise.resolve();
      if (!srcUrl) {
        scheduleRetryAndNext(resolvedSong, attemptId);
        return Promise.resolve();
      }
      try {
        if (audio.src !== srcUrl) {
          audio.src = srcUrl;
        }
        audio.muted = Boolean(isMutedRef.current);
        audio.volume = isMutedRef.current
          ? 0
          : Math.min(1, Math.max(0, volumeRef.current));
        try {
          audio.playbackRate = playbackRateRef.current || 1;
          if ('preservesPitch' in audio) audio.preservesPitch = true;
        } catch {}

        return Promise.resolve(audio.play())
          .then(() => {
            if (attemptId !== playbackAttemptIdRef.current) return;
            try {
              audio.playbackRate = playbackRateRef.current || 1;
            } catch {}
            trackStartedPlayingRef.current = true;
            consecutiveFailCountRef.current = 0;
            clearPlaybackRetryTimers();
            setPlaybackError('');
            setIsPlaying(true);
            setIsBuffering(false);
            syncMediaSessionPositionState(audio);
          })
          .catch(() => {
            if (attemptId !== playbackAttemptIdRef.current) return;
            scheduleRetryAndNext(resolvedSong, attemptId);
          });
      } catch {
        if (attemptId === playbackAttemptIdRef.current) {
          scheduleRetryAndNext(resolvedSong, attemptId);
        }
        return Promise.resolve();
      }
    };

    const canPlaySynchronously =
      Boolean(initialSrc.url) && (!needsStreamEnrichment(song) || isHiddenBg);

    if (canPlaySynchronously) {
      return playResolvedSongSync(song, initialSrc.url);
    }

    return enrichMissingStreamIfNeeded(song).then((resolvedSong) => {
      if (attemptId !== playbackAttemptIdRef.current) return;
      const srcInfo = getEffectiveStreamUrl(resolvedSong, settingsRef.current);
      return playResolvedSongSync(resolvedSong, srcInfo.url);
    });
  }, [clearPlaybackRetryTimers, enrichMissingStreamIfNeeded, scheduleRetryAndNext]);

  const fetchAndAppendRadioTracks = useCallback(
    async (seedSong, baseQueue = [], reqId = null) => {
      if (!seedSong) return [];
      const activeQueue = Array.isArray(baseQueue) && baseQueue.length > 0 ? baseQueue : queueRef.current;
      const extraIds = radioExcludeIdsRef.current || [];
      const extraTitles = radioExcludeTitlesRef.current || [];
      const recent100 = (recentlyPlayedRef.current || []).slice(0, 100);
      const recent100Ids = recent100.map((t) => t?.id).filter(Boolean).map((v) => String(v));
      const recent100Titles = recent100.map((t) => t?.title).filter(Boolean);

      const excludeIds = Array.from(
        new Set([...activeQueue.map((t) => t?.id).filter(Boolean), ...extraIds, ...recent100Ids])
      );
      const excludeTitles = Array.from(
        new Set([...activeQueue.map((t) => t?.title).filter(Boolean), ...extraTitles, ...recent100Titles])
      );
      const prefLangs =
        (Array.isArray(userProfile?.preferredLanguages) && userProfile.preferredLanguages.length > 0
          ? userProfile.preferredLanguages
          : Array.isArray(settings?.preferredLanguages) && settings.preferredLanguages.length > 0
            ? settings.preferredLanguages
            : [settings?.preferredLanguage || 'hindi']);

      const incoming = await fetchAlgorithmicQueue({
        seedSong,
        excludeIds,
        excludeTitles,
        followedArtists,
        selectedArtists: userProfile?.selectedArtists || settings?.selectedArtists || [],
        preferredLanguages: prefLangs,
        artworkSource: settings?.artworkSource || 'jiosaavn',
        limit: 20,
      });

      if (reqId !== null && reqId !== radioRequestIdRef.current) return [];
      if (!Array.isArray(incoming) || incoming.length === 0) return [];

      const blockedIdSet = new Set([
        ...extraIds.map((idVal) => String(idVal)),
        ...recent100Ids,
      ]);
      const baseQueueSnapshot = Array.isArray(queueRef.current) ? queueRef.current : activeQueue;
      const syncSeenIds = new Set([
        ...baseQueueSnapshot.map((t) => String(t?.id || '')),
        ...blockedIdSet,
      ]);
      const syncTitleMatcher = createTitleMatcher([
        ...baseQueueSnapshot,
        ...extraTitles,
        ...recent100Titles,
      ]);

      const addedTracks = [];
      for (const t of incoming) {
        if (!t?.id || syncSeenIds.has(String(t.id))) continue;
        if (syncTitleMatcher.has(t)) continue;
        syncSeenIds.add(String(t.id));
        syncTitleMatcher.add(t);
        addedTracks.push(t);
      }
      if (addedTracks.length === 0) return [];

      const nextQueue = [...baseQueueSnapshot, ...addedTracks].slice(0, 120);
      queueRef.current = nextQueue;
      setQueue((prev) => {
        const seenIds = new Set([...prev.map((t) => String(t?.id || '')), ...blockedIdSet]);
        const titleMatcher = createTitleMatcher([...prev, ...extraTitles, ...recent100Titles]);
        const uniqueIncoming = addedTracks.filter((t) => {
          if (!t?.id || seenIds.has(String(t.id))) return false;
          if (titleMatcher.has(t)) return false;
          seenIds.add(String(t.id));
          titleMatcher.add(t);
          return true;
        });
        if (uniqueIncoming.length === 0) return prev;
        const merged = [...prev, ...uniqueIncoming].slice(0, 120);
        queueRef.current = merged;
        return merged;
      });
      if (isNativeAudioRef.current) {
        const serialized = addedTracks
          .map((t) => serializeTrackForNative(t, settingsRef.current))
          .filter(Boolean);
        if (serialized.length > 0) {
          NativeMusicPlayer.addToQueue({ tracks: serialized }).catch(() => {});
        }
        syncNativeQueueContext(nextQueue);
      }
      return addedTracks;
    },
    [
      followedArtists,
      settings?.artworkSource,
      settings?.preferredLanguage,
      settings?.preferredLanguages,
      settings?.selectedArtists,
      userProfile?.preferredLanguages,
      userProfile?.selectedArtists,
      syncNativeQueueContext,
    ]
  );

  useEffect(() => {
    fetchAndAppendRadioTracksRef.current = fetchAndAppendRadioTracks;
  }, [fetchAndAppendRadioTracks]);

  const pushQueueToNative = useCallback(
    async (list, startIndex, autoPlay = true) => {
      if (!isNativeAudioRef.current || !Array.isArray(list) || list.length === 0) return;
      const safeIdx = Math.min(Math.max(0, startIndex), list.length - 1);
      let workingList = list;
      const target = list[safeIdx];
      if (target && needsStreamEnrichment(target)) {
        const enriched = await enrichMissingStreamIfNeeded(target);
        if (enriched?.id) {
          workingList = list.map((t, i) => (i === safeIdx ? enriched : t));
          queueRef.current = workingList;
          currentTrackRef.current = enriched;
        }
      }
      const serialized = workingList
        .map((t) => serializeTrackForNative(t, settingsRef.current))
        .filter(Boolean);
      if (serialized.length === 0) return;
      setPlaybackError('');
      setYoutubeMode(false);
      setCurrentTime(0);
      setDuration(Number(workingList[safeIdx]?.durationSec || 0));
      listenedSecondsRef.current = 0;
      playLoggedForSessionRef.current = '';
      setIsBuffering(true);
      try {
        await NativeMusicPlayer.setQueue({
          tracks: serialized,
          startIndex: safeIdx,
          startPositionMs: 0,
          autoPlay: Boolean(autoPlay),
          repeatMode: repeatModeRef.current || 'off',
          shuffle: Boolean(shuffleRef.current),
          playbackRate: playbackRateRef.current || 1,
          volume: volumeRef.current ?? 0.85,
          muted: Boolean(isMutedRef.current),
        });
        syncNativeQueueContext(workingList);
      } catch (err) {
        setIsBuffering(false);
        setPlaybackError(err?.message || 'Unable to start native audio playback.');
      }
    },
    [enrichMissingStreamIfNeeded, syncNativeQueueContext]
  );

  const playSong = useCallback(
    async (song, newQueue = null, options = {}) => {
      if (!song) return;
      const shouldUseRadio =
        Boolean(options?.useRadioQueue) || !Array.isArray(newQueue) || newQueue.length <= 1;

      if (!shouldUseRadio) {
        radioRequestIdRef.current += 1;
        preQueueLengthRef.current = 0;
        radioExcludeIdsRef.current = [];
        radioExcludeTitlesRef.current = [];
        const idx = newQueue.findIndex((t) => t.id === song.id);
        const safeIdx = idx >= 0 ? idx : 0;
        queueRef.current = newQueue;
        queueIndexRef.current = safeIdx;
        setQueue(newQueue);
        setQueueIndex(safeIdx);
        if (isNativeAudioRef.current) {
          await pushQueueToNative(newQueue, safeIdx, true);
        } else {
          await startTrackInAudio(song);
        }
        return;
      }

      const reqId = ++radioRequestIdRef.current;
      const rawPreQueue = Array.isArray(options?.preQueue) ? options.preQueue : [];
      const seenPreIds = new Set([String(song.id)]);
      const preTitleMatcher = createTitleMatcher([song]);
      const cleanPreQueue = [];
      for (const item of rawPreQueue) {
        if (!item?.id || seenPreIds.has(String(item.id))) continue;
        if (preTitleMatcher.has(item)) continue;
        seenPreIds.add(String(item.id));
        preTitleMatcher.add(item);
        cleanPreQueue.push(item);
        if (cleanPreQueue.length >= 6) break;
      }

      const extraExcludes = Array.isArray(options?.excludeFromRadio) ? options.excludeFromRadio : [];
      radioExcludeIdsRef.current = Array.from(
        new Set(
          [...extraExcludes, ...cleanPreQueue, song]
            .map((t) => t?.id)
            .filter(Boolean)
            .map((v) => String(v))
        )
      ).slice(0, 60);
      radioExcludeTitlesRef.current = Array.from(
        new Set(
          [...extraExcludes, ...cleanPreQueue, song]
            .map((t) => t?.title)
            .filter(Boolean)
        )
      ).slice(0, 60);

      preQueueLengthRef.current = cleanPreQueue.length;
      const initialQueue = [...cleanPreQueue, song];
      const targetIdx = cleanPreQueue.length;
      queueRef.current = initialQueue;
      queueIndexRef.current = targetIdx;
      setQueue(initialQueue);
      setQueueIndex(targetIdx);
      if (isNativeAudioRef.current) {
        await pushQueueToNative(initialQueue, targetIdx, true);
      } else {
        await startTrackInAudio(song);
      }
      fetchAndAppendRadioTracks(song, initialQueue, reqId);
    },
    [startTrackInAudio, fetchAndAppendRadioTracks, pushQueueToNative]
  );

  const recordRecentPlaylist = useCallback(
    async (playlistMeta) => {
      if (!playlistMeta?.id) return;
      const next = await recordRecentPlaylistLocalAndFirestore(uid, playlistMeta);
      if (Array.isArray(next)) setRecentPlaylists(next);
    },
    [uid]
  );

  const playAlbumOrPlaylist = useCallback(
    async (tracks = [], { startIndex = 0, shuffleStart = false, playlistMeta = null } = {}) => {
      if (!Array.isArray(tracks) || tracks.length === 0) return;
      radioRequestIdRef.current += 1;
      preQueueLengthRef.current = 0;
      radioExcludeIdsRef.current = [];
      radioExcludeTitlesRef.current = [];
      if (playlistMeta?.id) {
        recordRecentPlaylist(playlistMeta);
      }
      const list = shuffleStart
        ? [...tracks].sort(() => Math.random() - 0.5)
        : [...tracks];
      if (shuffleStart) setShuffle(true);
      const targetIdx = Math.min(Math.max(0, startIndex), list.length - 1);
      queueRef.current = list;
      queueIndexRef.current = targetIdx;
      setQueue(list);
      setQueueIndex(targetIdx);
      if (isNativeAudioRef.current) {
        await pushQueueToNative(list, targetIdx, true);
      } else {
        await startTrackInAudio(list[targetIdx]);
      }
    },
    [startTrackInAudio, recordRecentPlaylist, pushQueueToNative]
  );

  const addToQueue = useCallback((songOrList) => {
    const items = (Array.isArray(songOrList) ? songOrList : [songOrList]).filter(Boolean);
    if (items.length === 0) return;
    let addedNative = [];
    setQueue((prev) => {
      const existingIds = new Set(prev.map((s) => s.id));
      const unique = items.filter((i) => !existingIds.has(i.id));
      addedNative = unique;
      const merged = [...prev, ...unique];
      if (prev.length === 0) {
        queueIndexRef.current = 0;
        setQueueIndex(0);
      }
      queueRef.current = merged;
      return merged;
    });
    if (isNativeAudioRef.current && addedNative.length > 0) {
      const serialized = addedNative
        .map((t) => serializeTrackForNative(t, settingsRef.current))
        .filter(Boolean);
      if (serialized.length > 0) {
        NativeMusicPlayer.addToQueue({ tracks: serialized }).catch(() => {});
      }
      syncNativeQueueContext();
    }
  }, [syncNativeQueueContext]);

  const playSongNext = useCallback(
    async (song) => {
      if (!song?.id) return;
      const prev = queueRef.current || [];
      const curIdx = queueIndexRef.current;

      // Nothing playing yet -> start this song directly with radio queue
      if (prev.length === 0 || curIdx < 0) {
        await playSong(song, null, { useRadioQueue: true });
        return;
      }

      // If requested song is already the very next track, keep queue as-is
      if (prev[curIdx + 1]?.id === song.id) {
        return;
      }

      // Remove any duplicate occurrence strictly after curIdx so we move/insert cleanly right after current song
      const beforeAndCurrent = prev.slice(0, curIdx + 1);
      const remainingUpcoming = prev
        .slice(curIdx + 1)
        .filter((item) => String(item?.id || '') !== String(song.id));

      const nextQueue = [...beforeAndCurrent, song, ...remainingUpcoming].slice(0, 120);
      queueRef.current = nextQueue;
      setQueue(nextQueue);
      if (isNativeAudioRef.current) {
        const ready = needsStreamEnrichment(song) ? await enrichMissingStreamIfNeeded(song) : song;
        NativeMusicPlayer.insertNext({
          track: serializeTrackForNative(ready, settingsRef.current),
        }).catch(() => {});
        syncNativeQueueContext(nextQueue);
      }
    },
    [playSong, enrichMissingStreamIfNeeded, syncNativeQueueContext]
  );

  const reorderQueue = useCallback((fromIndex, toIndex) => {
    const prev = queueRef.current || [];
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= prev.length ||
      toIndex >= prev.length ||
      fromIndex === toIndex
    ) {
      return;
    }

    const next = [...prev];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);

    const curIdx = queueIndexRef.current;
    let nextCurIdx = curIdx;
    if (curIdx === fromIndex) {
      nextCurIdx = toIndex;
    } else if (fromIndex < curIdx && toIndex >= curIdx) {
      nextCurIdx = curIdx - 1;
    } else if (fromIndex > curIdx && toIndex <= curIdx) {
      nextCurIdx = curIdx + 1;
    }

    if (preQueueLengthRef.current > 0) {
      if (fromIndex < preQueueLengthRef.current && toIndex >= preQueueLengthRef.current) {
        preQueueLengthRef.current = Math.max(0, preQueueLengthRef.current - 1);
      } else if (fromIndex >= preQueueLengthRef.current && toIndex < preQueueLengthRef.current) {
        preQueueLengthRef.current += 1;
      }
    }

    queueRef.current = next;
    queueIndexRef.current = nextCurIdx;
    setQueue(next);
    setQueueIndex(nextCurIdx);
    if (isNativeAudioRef.current) {
      NativeMusicPlayer.reorderQueue({ fromIndex, toIndex }).catch(() => {});
    }
  }, []);

  const removeFromQueue = useCallback(
    (index) => {
      const prev = queueRef.current || [];
      if (index < 0 || index >= prev.length) return;
      if (index < preQueueLengthRef.current) {
        preQueueLengthRef.current = Math.max(0, preQueueLengthRef.current - 1);
      }
      const next = prev.filter((_, i) => i !== index);
      const curIdx = queueIndexRef.current;
      queueRef.current = next;
      setQueue(next);
      if (next.length === 0) {
        queueIndexRef.current = -1;
        setQueueIndex(-1);
        setIsPlaying(false);
        if (isNativeAudioRef.current) {
          NativeMusicPlayer.stop().catch(() => {});
        } else if (audioRef.current) {
          audioRef.current.pause();
        }
      } else if (index < curIdx) {
        const nextIdx = Math.max(0, curIdx - 1);
        queueIndexRef.current = nextIdx;
        setQueueIndex(nextIdx);
        if (isNativeAudioRef.current) {
          NativeMusicPlayer.removeFromQueue({ index }).catch(() => {});
        }
      } else if (index === curIdx) {
        const nextIdx = Math.min(index, next.length - 1);
        queueIndexRef.current = nextIdx;
        setQueueIndex(nextIdx);
        if (isNativeAudioRef.current) {
          NativeMusicPlayer.removeFromQueue({ index }).catch(() => {});
        } else {
          startTrackInAudio(next[nextIdx]);
        }
      } else if (isNativeAudioRef.current) {
        NativeMusicPlayer.removeFromQueue({ index }).catch(() => {});
      }
    },
    [startTrackInAudio]
  );

  // URL ?player=true sync without page reload so Back minimizes full-screen player on Mobile & PC
  const setIsExpanded = useCallback((nextOrUpdater, options = {}) => {
    const next =
      typeof nextOrUpdater === 'function'
        ? Boolean(nextOrUpdater(isExpandedRef.current))
        : Boolean(nextOrUpdater);

    if (next === isExpandedRef.current) return;

    isExpandedRef.current = next;
    setIsExpandedState(next);
    if (!next && isLyricsFullscreenRef.current) {
      isLyricsFullscreenRef.current = false;
      setIsLyricsFullscreenState(false);
    }

    if (options?.skipHistory) return;

    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        const hasPlayerParam = url.searchParams.get('player') === 'true';
        if (next && !hasPlayerParam) {
          url.searchParams.set('player', 'true');
          window.history.pushState(
            { ...(window.history.state || {}), gsMusicPlayerExpanded: true },
            '',
            url.pathname + url.search + url.hash
          );
        } else if (!next && (hasPlayerParam || url.searchParams.get('lyrics_fullsc') === 'true')) {
          if (window.history.state?.gsMusicPlayerExpanded && !window.history.state?.gsMusicLyricsFullscreen) {
            window.history.back();
          } else {
            url.searchParams.delete('player');
            url.searchParams.delete('lyrics_fullsc');
            window.history.replaceState(
              window.history.state,
              '',
              url.pathname + url.search + url.hash
            );
          }
        }
      } catch {
        // Ignore URL history errors
      }
    }
  }, []);

  // URL ?lyrics_fullsc=true sync without reload for fullscreen lyrics view
  const setIsLyricsFullscreen = useCallback((nextOrUpdater) => {
    const next =
      typeof nextOrUpdater === 'function'
        ? Boolean(nextOrUpdater(isLyricsFullscreenRef.current))
        : Boolean(nextOrUpdater);

    if (next === isLyricsFullscreenRef.current) return;

    isLyricsFullscreenRef.current = next;
    setIsLyricsFullscreenState(next);
    if (next && !isExpandedRef.current) {
      isExpandedRef.current = true;
      setIsExpandedState(true);
    }

    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        const hasLyricsParam = url.searchParams.get('lyrics_fullsc') === 'true';
        if (next && !hasLyricsParam) {
          url.searchParams.set('player', 'true');
          url.searchParams.set('lyrics_fullsc', 'true');
          window.history.pushState(
            { ...(window.history.state || {}), gsMusicLyricsFullscreen: true },
            '',
            url.pathname + url.search + url.hash
          );
        } else if (!next && hasLyricsParam) {
          if (window.history.state?.gsMusicLyricsFullscreen) {
            window.history.back();
          } else {
            url.searchParams.delete('lyrics_fullsc');
            window.history.replaceState(
              window.history.state,
              '',
              url.pathname + url.search + url.hash
            );
          }
        }
      } catch {
        // Ignore URL history errors
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const hasLyricsParam = params.get('lyrics_fullsc') === 'true';
      const hasPlayerParam = params.get('player') === 'true' || hasLyricsParam;
      isLyricsFullscreenRef.current = hasLyricsParam;
      setIsLyricsFullscreenState(hasLyricsParam);
      isExpandedRef.current = hasPlayerParam;
      setIsExpandedState(hasPlayerParam);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const clearQueue = useCallback(() => {
    clearPlaybackRetryTimers();
    playbackAttemptIdRef.current += 1;
    plannedShuffleTargetRef.current = { queueLen: 0, forIndex: -1, nextIdx: -1 };
    if (isNativeAudioRef.current) {
      NativeMusicPlayer.stop().catch(() => {});
    }
    const el = audioRef.current;
    if (el) {
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {}
    }
    radioRequestIdRef.current += 1;
    preQueueLengthRef.current = 0;
    radioExcludeIdsRef.current = [];
    radioExcludeTitlesRef.current = [];
    queueRef.current = [];
    queueIndexRef.current = -1;
    setQueue([]);
    setQueueIndex(-1);
    setIsPlaying(false);
    setIsBuffering(false);
    setPlaybackError('');
    setCurrentTime(0);
    setDuration(0);
    setIsExpanded(false);
  }, [clearPlaybackRetryTimers, setIsExpanded]);

  const playNext = useCallback(({ forceAdvance = false } = {}) => {
    const q = queueRef.current;
    const idx = queueIndexRef.current;
    if (q.length === 0) return Promise.resolve();
    if (isNativeAudioRef.current) {
      return NativeMusicPlayer.next().catch(() => {});
    }
    try {
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'playing';
      }
    } catch {}
    const activeRepeat = repeatModeRef.current;
    const activeShuffle = shuffleRef.current;
    const activeTrack = currentTrackRef.current;

    if (!forceAdvance && activeRepeat === 'one' && activeTrack) {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        try {
          audioRef.current.playbackRate = playbackRateRef.current || 1;
        } catch {}
        setIsPlaying(true);
        return audioRef.current.play().catch(() => {});
      }
      return Promise.resolve();
    }

    let nextIdx = idx + 1;
    const preQueueCount = preQueueLengthRef.current || 0;
    const minActiveIdx = preQueueCount > 0 ? Math.min(preQueueCount, q.length) : 0;
    if (activeShuffle && q.length - minActiveIdx > 1) {
      const planned = plannedShuffleTargetRef.current;
      if (
        planned &&
        planned.forIndex === idx &&
        planned.queueLen === q.length &&
        planned.nextIdx >= minActiveIdx &&
        planned.nextIdx < q.length &&
        planned.nextIdx !== idx
      ) {
        nextIdx = planned.nextIdx;
      } else {
        do {
          nextIdx = minActiveIdx + Math.floor(Math.random() * (q.length - minActiveIdx));
        } while (nextIdx === idx);
      }
      plannedShuffleTargetRef.current = { queueLen: 0, forIndex: -1, nextIdx: -1 };
    } else if (nextIdx >= q.length) {
      if (activeRepeat === 'all' && q.length > 0 && !forceAdvance) {
        nextIdx = preQueueCount > 0 && preQueueCount < q.length ? preQueueCount : 0;
      } else {
        // Endless radio fallback: fetch more tracks only if prefetcher has not buffered them yet
        return (async () => {
          const seed = q[q.length - 1] || activeTrack;
          if (seed) {
            setIsBuffering(true);
            const reqId = radioRequestIdRef.current;
            const appended = await fetchAndAppendRadioTracks(seed, q, reqId);
            if (appended.length > 0) {
              queueIndexRef.current = q.length;
              setQueueIndex(q.length);
              await startTrackInAudio(appended[0]);
              return;
            }
          }
          if (q.length > 1) {
            queueIndexRef.current = 0;
            setQueueIndex(0);
            await startTrackInAudio(q[0]);
          } else {
            setIsBuffering(false);
            setIsPlaying(false);
          }
        })();
      }
    }

    queueIndexRef.current = nextIdx;
    setQueueIndex(nextIdx);
    return startTrackInAudio(q[nextIdx]);
  }, [startTrackInAudio, fetchAndAppendRadioTracks]);

  // Proactively prefetch next algorithmic radio tracks when nearing the end of any queue/playlist
  const queueLength = queue.length;
  useEffect(() => {
    if (!uid || !isPlaying || queueLength === 0 || repeatMode === 'one') return;
    if (queueIndex < queueLength - 5) return;
    if (endlessPrefetchingRef.current) return;

    endlessPrefetchingRef.current = true;
    const liveQueue = queueRef.current || [];
    const seed = liveQueue[liveQueue.length - 1] || currentTrackRef.current;
    const reqId = radioRequestIdRef.current;
    fetchAndAppendRadioTracks(seed, liveQueue, reqId).finally(() => {
      endlessPrefetchingRef.current = false;
    });
  }, [uid, isPlaying, queueLength, queueIndex, repeatMode, fetchAndAppendRadioTracks]);

  // Pre-resolve missing stream URLs for the next 3 tracks silently into queueRef so onEnded
  // always triggers audio.src = nextUrl; audio.play() synchronously with zero API await.
  useEffect(() => {
    const liveQueue = queueRef.current || [];
    if (!isPlaying || liveQueue.length === 0) return undefined;

    const preQueueCount = preQueueLengthRef.current || 0;
    const minActiveIdx = preQueueCount > 0 ? Math.min(preQueueCount, liveQueue.length) : 0;

    // In shuffle mode, pre-select the upcoming random index so its URL is ready before ended fires
    let primaryNextIdx = -1;
    if (shuffle && liveQueue.length - minActiveIdx > 1) {
      const prevPlan = plannedShuffleTargetRef.current;
      if (
        prevPlan &&
        prevPlan.forIndex === queueIndex &&
        prevPlan.queueLen === liveQueue.length &&
        prevPlan.nextIdx >= minActiveIdx &&
        prevPlan.nextIdx < liveQueue.length &&
        prevPlan.nextIdx !== queueIndex
      ) {
        primaryNextIdx = prevPlan.nextIdx;
      } else {
        let picked = queueIndex;
        while (picked === queueIndex) {
          picked = minActiveIdx + Math.floor(Math.random() * (liveQueue.length - minActiveIdx));
        }
        plannedShuffleTargetRef.current = {
          queueLen: liveQueue.length,
          forIndex: queueIndex,
          nextIdx: picked,
        };
        primaryNextIdx = picked;
      }
    }

    const candidates = [];
    if (primaryNextIdx >= 0 && liveQueue[primaryNextIdx]) {
      candidates.push(liveQueue[primaryNextIdx]);
    }
    for (let offset = 1; offset <= 3; offset += 1) {
      let targetIdx = queueIndex + offset;
      if (targetIdx >= liveQueue.length) {
        if (repeatMode === 'all' && liveQueue.length > 0) {
          targetIdx = targetIdx % liveQueue.length;
        } else {
          break;
        }
      }
      if (
        targetIdx !== queueIndex &&
        liveQueue[targetIdx] &&
        !candidates.some((c) => c.id === liveQueue[targetIdx].id)
      ) {
        candidates.push(liveQueue[targetIdx]);
      }
    }

    if (candidates.length === 0) return undefined;
    if (preEnrichedIdsRef.current.size > 250) {
      preEnrichedIdsRef.current.clear();
    }

    let active = true;
    (async () => {
      for (let i = 0; i < candidates.length; i += 1) {
        if (!active) return;
        const candidate = candidates[i];
        if (needsStreamEnrichment(candidate) && !preEnrichedIdsRef.current.has(candidate.id)) {
          preEnrichedIdsRef.current.add(candidate.id);
          await enrichMissingStreamIfNeeded(candidate);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [isPlaying, queueLength, queueIndex, shuffle, repeatMode, enrichMissingStreamIfNeeded]);

  useEffect(() => {
    playNextRef.current = playNext;
  }, [playNext]);

  const playPrevious = useCallback(async () => {
    const q = queueRef.current;
    const idx = queueIndexRef.current;
    if (q.length === 0) return;
    if (isNativeAudioRef.current) {
      await NativeMusicPlayer.previous().catch(() => {});
      return;
    }
    const prevIdx = idx - 1 < 0 ? (repeatModeRef.current === 'all' ? q.length - 1 : 0) : idx - 1;
    queueIndexRef.current = prevIdx;
    setQueueIndex(prevIdx);
    await startTrackInAudio(q[prevIdx]);
  }, [startTrackInAudio]);

  const togglePlayPause = useCallback(async () => {
    pausedByVoiceRef.current = false;
    if (!currentTrack) return;
    if (isNativeAudioRef.current) {
      if (isPlaying) {
        await NativeMusicPlayer.pause().catch(() => {});
      } else {
        await NativeMusicPlayer.resume().catch(async () => {
          await pushQueueToNative(queueRef.current, queueIndexRef.current, true);
        });
      }
      return;
    }
    const audio = audioRef.current;
    if (!audio || !audio.src) {
      await startTrackInAudio(currentTrack);
      return;
    }
    if (isPlaying) {
      clearPlaybackRetryTimers();
      playbackAttemptIdRef.current += 1;
      audio.pause();
      setIsPlaying(false);
      setIsBuffering(false);
    } else {
      try {
        await audio.play();
        trackStartedPlayingRef.current = true;
        consecutiveFailCountRef.current = 0;
        clearPlaybackRetryTimers();
        setPlaybackError('');
        setIsPlaying(true);
      } catch {
        const attemptId = ++playbackAttemptIdRef.current;
        scheduleRetryAndNext(currentTrack, attemptId);
      }
    }
  }, [currentTrack, isPlaying, startTrackInAudio, clearPlaybackRetryTimers, scheduleRetryAndNext, pushQueueToNative]);

  const seekTo = useCallback((sec) => {
    if (!Number.isFinite(sec)) return;
    if (isNativeAudioRef.current) {
      const clamped = Math.max(0, Math.min(sec, duration || sec));
      setCurrentTime(clamped);
      lastNativePosMsRef.current = Math.round(clamped * 1000);
      NativeMusicPlayer.seekTo({ positionMs: Math.round(clamped * 1000) }).catch(() => {});
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    const clamped = Math.max(0, Math.min(sec, audio.duration || duration || sec));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
    syncMediaSessionPositionState(audio);
  }, [duration]);

  const setVolume = useCallback((val) => {
    const v = Math.min(1, Math.max(0, Number(val)));
    setVolumeState(v);
    const nextMuted = v > 0 && isMuted ? false : isMuted;
    if (v > 0 && isMuted) setIsMuted(false);
    if (isNativeAudioRef.current) {
      NativeMusicPlayer.setVolume({ volume: v, muted: Boolean(nextMuted) }).catch(() => {});
    }
  }, [isMuted]);

  const toggleMute = useCallback(() => {
    setIsMuted((m) => {
      const next = !m;
      if (isNativeAudioRef.current) {
        NativeMusicPlayer.setVolume({ volume: volumeRef.current, muted: next }).catch(() => {});
      }
      return next;
    });
  }, []);
  const toggleShuffle = useCallback(() => {
    setShuffle((s) => {
      const next = !s;
      if (isNativeAudioRef.current) {
        NativeMusicPlayer.setShuffleMode({ enabled: next }).catch(() => {});
      }
      return next;
    });
  }, []);
  const cycleRepeat = useCallback(() => {
    setRepeatMode((m) => {
      const next = m === 'off' ? 'all' : m === 'all' ? 'one' : 'off';
      if (isNativeAudioRef.current) {
        NativeMusicPlayer.setRepeatMode({ mode: next }).catch(() => {});
      }
      return next;
    });
  }, []);

  const setPlaybackRate = useCallback((nextRate) => {
    const clamped = clampPlaybackRate(nextRate);
    playbackRateRef.current = clamped;
    setPlaybackRateState(clamped);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(PLAYBACK_SPEED_STORAGE_KEY, String(clamped));
      } catch {
        // Ignore storage errors
      }
    }
    if (isNativeAudioRef.current) {
      NativeMusicPlayer.setPlaybackRate({ rate: clamped }).catch(() => {});
      return;
    }
    const audio = audioRef.current;
    if (audio) {
      try {
        audio.playbackRate = clamped;
        if ('preservesPitch' in audio) audio.preservesPitch = true;
      } catch {}
      syncMediaSessionPositionState(audio);
    }
  }, []);

  const pauseForVoiceInput = useCallback(() => {
    if (isNativeAudioRef.current) {
      if (!isPlayingRef.current) return;
      pausedByVoiceRef.current = true;
      NativeMusicPlayer.pause().catch(() => {});
      return;
    }
    const audio = audioRef.current;
    if (!isPlayingRef.current && (!audio || audio.paused)) return;
    pausedByVoiceRef.current = true;
    clearPlaybackRetryTimers();
    playbackAttemptIdRef.current += 1;
    if (audio && !audio.paused) {
      audio.pause();
    }
    setIsPlaying(false);
    setIsBuffering(false);
  }, [clearPlaybackRetryTimers]);

  const resumeAfterVoiceInput = useCallback(async () => {
    if (!pausedByVoiceRef.current) return;
    pausedByVoiceRef.current = false;
    if (isNativeAudioRef.current) {
      await NativeMusicPlayer.resume().catch(() => {});
      return;
    }
    const audio = audioRef.current;
    const activeTrack = currentTrackRef.current;
    if (!activeTrack) return;
    if (!audio || !audio.src) {
      await startTrackInAudio(activeTrack);
      return;
    }
    try {
      try {
        audio.playbackRate = playbackRateRef.current || 1;
        if ('preservesPitch' in audio) audio.preservesPitch = true;
      } catch {}
      await audio.play();
      trackStartedPlayingRef.current = true;
      consecutiveFailCountRef.current = 0;
      clearPlaybackRetryTimers();
      setPlaybackError('');
      setIsPlaying(true);
      setIsBuffering(false);
      syncMediaSessionPositionState(audio);
    } catch {
      // Ignore autoplay blocks if browser rejects async resume
    }
  }, [startTrackInAudio, clearPlaybackRetryTimers]);

  const setSleepTimer = useCallback((minutes) => {
    const mins = Number(minutes) || 0;
    setSleepTimerMinutesState(mins);
    setSleepTimerRemainingSec(mins > 0 ? Math.round(mins * 60) : 0);
  }, []);

  useEffect(() => {
    if (sleepTimerRemainingSec <= 0) return;
    const interval = setInterval(() => {
      setSleepTimerRemainingSec((prev) => {
        if (prev <= 1) {
          if (isNativeAudioRef.current) {
            NativeMusicPlayer.pause().catch(() => {});
          } else if (audioRef.current) {
            audioRef.current.pause();
          }
          setIsPlaying(false);
          setSleepTimerMinutesState(0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [sleepTimerRemainingSec > 0]);

  // Keep refs fresh so single-mount MediaSession handlers never churn or reset mid-track
  useEffect(() => {
    playPreviousRef.current = playPrevious;
    seekToRef.current = seekTo;
    startTrackInAudioRef.current = startTrackInAudio;
  }, [playPrevious, seekTo, startTrackInAudio]);

  // Track active audio time + log validated listening event + attach single-mount listeners
  // (Only active in normal browser builds; inside Capacitor Android, NativeMusicPlayer owns playback)
  useEffect(() => {
    if (isNativeAudio) return undefined;
    const audio = audioRef.current;
    if (!audio) return undefined;

    const onTimeUpdate = () => {
      const now = audio.currentTime || 0;
      const ts = Date.now();
      const isHiddenBg = typeof document !== 'undefined' && document.hidden;

      if (!isHiddenBg) {
        setCurrentTime(now);
      }

      if (!audio.paused) {
        const prevTs = lastTimeUpdateTsRef.current || ts;
        const dtSec = Math.min(2, Math.max(0, (ts - prevTs) / 1000));
        lastTimeUpdateTsRef.current = ts;
        listenedSecondsRef.current += dtSec;

        if (!isHiddenBg && ts - lastMediaPosSyncRef.current >= 5000) {
          lastMediaPosSyncRef.current = ts;
          syncMediaSessionPositionState(audio);
        }
      } else {
        lastTimeUpdateTsRef.current = ts;
      }

      const activeTrack = currentTrackRef.current;
      const activeSource = effectiveSourceRef.current;
      const activeUid = uidRef.current;
      if (
        activeTrack &&
        playLoggedForSessionRef.current !== activeTrack.id &&
        listenedSecondsRef.current >= (activeSource?.isPreview ? 8 : 12)
      ) {
        playLoggedForSessionRef.current = activeTrack.id;
        recordRecentlyPlayedLocalAndFirestore(activeUid, activeTrack).then((updatedRecent) => {
          if (Array.isArray(updatedRecent) && updatedRecent.length > 0) {
            setRecentlyPlayed(updatedRecent);
          }
        });
        fetch('/api/music/stats', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: activeUid,
            song: activeTrack,
            listenedSeconds: Math.round(listenedSecondsRef.current),
          }),
        }).catch(() => {});
      }
    };

    const onLoadedMeta = () => {
      try {
        audio.playbackRate = playbackRateRef.current || 1;
        if ('preservesPitch' in audio) audio.preservesPitch = true;
      } catch {}
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
        syncMediaSessionPositionState(audio);
      }
      setIsBuffering(false);
    };

    const onEnded = () => {
      if (!trackStartedPlayingRef.current) return;
      // Preserve MediaSession 'playing' state and call playNext synchronously inside the
      // native ended event turn so Chrome Android / TWA keeps background audio continuity.
      try {
        if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
          navigator.mediaSession.playbackState = 'playing';
        }
      } catch {}
      setIsBuffering(true);
      playNextRef.current?.();
    };

    const onWaiting = () => {
      if (typeof document !== 'undefined' && document.hidden && isPlayingRef.current) return;
      setIsBuffering(true);
    };
    const onCanPlay = () => {
      setIsBuffering(false);
    };
    const onPlaying = () => {
      lastTimeUpdateTsRef.current = Date.now();
      try {
        if (audio.playbackRate !== (playbackRateRef.current || 1)) {
          audio.playbackRate = playbackRateRef.current || 1;
        }
      } catch {}
      trackStartedPlayingRef.current = true;
      consecutiveFailCountRef.current = 0;
      clearPlaybackRetryTimers();
      setPlaybackError('');
      setIsBuffering(false);
      setIsPlaying(true);
      syncMediaSessionPositionState(audio);
    };
    const onError = () => {
      // Ignore error fired when src is intentionally cleared on logout/clearQueue
      if (!audio.getAttribute('src')) return;
      const activeTrack = currentTrackRef.current;
      if (activeTrack) {
        scheduleRetryAndNextRef.current?.(activeTrack, playbackAttemptIdRef.current);
      } else {
        setIsPlaying(false);
        setIsBuffering(false);
        setPlaybackError('Audio stream error.');
      }
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMeta);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('error', onError);
    };
  }, [clearPlaybackRetryTimers, isNativeAudio]);

  // Browser Media Session API integration (disabled on Capacitor Android where native MediaSessionService owns it)
  useEffect(() => {
    if (isNativeAudio) return;
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (currentTrack) {
      syncMediaSessionMetadata(currentTrack);
    }
    try {
      // Keep 'playing' during brief buffering transitions so Android does not tear down lock-screen service
      navigator.mediaSession.playbackState =
        isPlaying || (currentTrack && isBuffering) ? 'playing' : currentTrack ? 'paused' : 'none';
    } catch {
      // Ignore unsupported playbackState environments
    }
  }, [currentTrack, isPlaying, isBuffering, isNativeAudio]);

  // Re-sync UI & lock-screen progress when unlocking screen / returning to foreground,
  // and persist state cleanly when moving into background.
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVisibilityChange = () => {
      if (document.hidden) {
        persistPlayerState();
        return;
      }
      if (isNativeAudioRef.current) {
        // Flush any songs played natively while the screen was off into Continue Listening + stats
        drainNativePlayedHistoryRef.current?.();
        NativeMusicPlayer.getQueue()
          .then((qRes) => {
            if (Array.isArray(qRes?.tracks) && qRes.tracks.length > 0) {
              const parsed = qRes.tracks
                .map((raw) => {
                  if (raw?.rawJson) {
                    try {
                      const p = JSON.parse(raw.rawJson);
                      if (p?.id) return p;
                    } catch {}
                  }
                  return raw?.id
                    ? {
                        id: String(raw.id),
                        title: String(raw.title || 'Unknown Track'),
                        primaryArtistsText: String(raw.artist || 'GaneshSpace Music'),
                        albumName: String(raw.album || ''),
                        image: String(raw.artworkUrl || ''),
                        streamUrl: String(raw.streamUrl || ''),
                        durationSec: Number(raw.durationSec || 0),
                        isPreviewOnly: Boolean(raw.isPreview),
                      }
                    : null;
                })
                .filter(Boolean);
              if (parsed.length > 0) {
                queueRef.current = parsed;
                setQueue(parsed);
              }
            }
            return NativeMusicPlayer.getCurrentState();
          })
          .then((st) => {
            if (!st) return;
            isPlayingRef.current = Boolean(st.isPlaying);
            setIsPlaying(Boolean(st.isPlaying));
            setIsBuffering(Boolean(st.isBuffering));
            if (typeof st.currentIndex === 'number' && st.currentIndex >= 0) {
              const liveQ = queueRef.current || [];
              if (st.currentIndex < liveQ.length) {
                queueIndexRef.current = st.currentIndex;
                setQueueIndex(st.currentIndex);
                currentTrackRef.current = liveQ[st.currentIndex];
              }
            }
            if (Number.isFinite(st.positionMs) && st.positionMs >= 0) {
              setCurrentTime(st.positionMs / 1000);
              lastNativePosMsRef.current = st.positionMs;
            }
            if (Number.isFinite(st.durationMs) && st.durationMs > 0) {
              setDuration(st.durationMs / 1000);
            }
          })
          .catch(() => {});
        return;
      }
      const audio = audioRef.current;
      if (!audio) return;
      setCurrentTime(audio.currentTime || 0);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
      syncMediaSessionPositionState(audio);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [persistPlayerState]);

  // Register MediaSession action handlers once using refs so Android lock-screen controls never churn
  useEffect(() => {
    if (isNativeAudio) return;
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', async () => {
        const audio = audioRef.current;
        if (!audio || !audio.src) {
          await startTrackInAudioRef.current?.(currentTrackRef.current);
          return;
        }
        try {
          await audio.play();
          trackStartedPlayingRef.current = true;
          consecutiveFailCountRef.current = 0;
          clearPlaybackRetryTimers();
          setPlaybackError('');
          setIsPlaying(true);
          syncMediaSessionPositionState(audio);
        } catch {
          const attemptId = ++playbackAttemptIdRef.current;
          scheduleRetryAndNextRef.current?.(currentTrackRef.current, attemptId);
        }
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        clearPlaybackRetryTimers();
        playbackAttemptIdRef.current += 1;
        if (audioRef.current) audioRef.current.pause();
        setIsPlaying(false);
        setIsBuffering(false);
      });
      navigator.mediaSession.setActionHandler('stop', () => {
        clearPlaybackRetryTimers();
        playbackAttemptIdRef.current += 1;
        if (audioRef.current) audioRef.current.pause();
        setIsPlaying(false);
        setIsBuffering(false);
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => playNextRef.current?.());
      navigator.mediaSession.setActionHandler('previoustrack', () => playPreviousRef.current?.());
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        const audio = audioRef.current;
        if (!audio) return;
        seekToRef.current?.((audio.currentTime || 0) - (details?.seekOffset || 10));
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const audio = audioRef.current;
        if (!audio) return;
        seekToRef.current?.((audio.currentTime || 0) + (details?.seekOffset || 10));
      });
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') seekToRef.current?.(details.seekTime);
      });
    } catch {
      // Ignore unsupported handlers
    }
  }, [clearPlaybackRetryTimers, isNativeAudio]);

  // Library actions
  const handleToggleFavorite = useCallback(
    async (song) => {
      const target = song || currentTrack;
      if (!target) return false;
      const res = await toggleFavoriteSong(uid, target);
      setFavorites(res.items);
      return res.isFavorite;
    },
    [currentTrack, uid]
  );

  const handleToggleFollowArtist = useCallback(
    async (artist) => {
      if (!artist) return false;
      const res = await toggleFollowArtist(uid, artist);
      setFollowedArtists(res.items);
      return res.isFollowed;
    },
    [uid]
  );

  const handleCreatePlaylist = useCallback(
    async (payload) => {
      const created = await createUserPlaylist(uid, payload);
      const list = await getUserPlaylists(uid);
      setPlaylists(list);
      return created;
    },
    [uid]
  );

  const handleAddToPlaylist = useCallback(
    async (playlistId, songsOrSingle) => {
      await addTrackToUserPlaylist(uid, playlistId, songsOrSingle);
      setPlaylists(await getUserPlaylists(uid));
    },
    [uid]
  );

  const handleRemoveFromPlaylist = useCallback(
    async (playlistId, songId) => {
      await removeTrackFromUserPlaylist(uid, playlistId, songId);
      setPlaylists(await getUserPlaylists(uid));
    },
    [uid]
  );

  const handleUpdatePlaylist = useCallback(
    async (playlistId, patch) => {
      await updateUserPlaylist(uid, playlistId, patch);
      setPlaylists(await getUserPlaylists(uid));
    },
    [uid]
  );

  const handleDeletePlaylist = useCallback(
    async (playlistId) => {
      const next = await deleteUserPlaylist(uid, playlistId);
      setPlaylists(next);
    },
    [uid]
  );

  const handleReorderPlaylistTrack = useCallback(
    async (playlistId, fromIdx, toIdx) => {
      await reorderPlaylistTrack(uid, playlistId, fromIdx, toIdx);
      setPlaylists(await getUserPlaylists(uid));
    },
    [uid]
  );

  const handleSaveSettings = useCallback(
    async (partial) => {
      const next = await saveMusicSettings(uid, partial);
      setSettings(next);
      return next;
    },
    [uid]
  );

  const value = {
    queue,
    queueIndex,
    currentTrack,
    effectiveSource,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    volume,
    isMuted,
    shuffle,
    repeatMode,
    isExpanded,
    setIsExpanded,
    isLyricsFullscreen,
    setIsLyricsFullscreen,
    showQueueDrawer,
    setShowQueueDrawer,
    showLyricsModal,
    setShowLyricsModal,
    playbackError,
    setPlaybackError,
    youtubeMode,
    setYoutubeMode,
    sleepTimerMinutes,
    sleepTimerRemainingSec,
    setSleepTimer,
    playSong,
    playAlbumOrPlaylist,
    addToQueue,
    playSongNext,
    reorderQueue,
    removeFromQueue,
    clearQueue,
    playNext,
    playPrevious,
    togglePlayPause,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    playbackRate,
    setPlaybackRate,
    pauseForVoiceInput,
    resumeAfterVoiceInput,
    settings,
    saveSettings: handleSaveSettings,
    favorites,
    favoriteIds,
    toggleFavorite: handleToggleFavorite,
    recentlyPlayed,
    recentPlaylists,
    recordRecentPlaylist,
    playlists,
    smartPlaylists,
    followedArtists,
    followedArtistIds,
    toggleFollowArtist: handleToggleFollowArtist,
    createPlaylist: handleCreatePlaylist,
    addToPlaylist: handleAddToPlaylist,
    removeFromPlaylist: handleRemoveFromPlaylist,
    updatePlaylist: handleUpdatePlaylist,
    deletePlaylist: handleDeletePlaylist,
    reorderPlaylistTrack: handleReorderPlaylistTrack,
    playlistPickerSong,
    openPlaylistPicker: (songOrList) => setPlaylistPickerSong(songOrList),
    closePlaylistPicker: () => setPlaylistPickerSong(null),
    shareItem,
    openShareModal: (payload) => setShareItem(payload || null),
    closeShareModal: () => setShareItem(null),
    settingsModalOpen,
    setSettingsModalOpen,
    ytDlpAvailable,
    refreshUserLibrary: () => reloadUserLibrary(uid),
  };

  return (
    <MusicPlayerContext.Provider value={value}>
      {children}
      {/* Only mount HTML5 <audio> outside Capacitor Android (inside APK, native Media3 ExoPlayer is authoritative) */}
      {!isNativeAudio && (
        <audio
          ref={audioRef}
          preload="auto"
          playsInline
          className="hidden"
        />
      )}
    </MusicPlayerContext.Provider>
  );
}
