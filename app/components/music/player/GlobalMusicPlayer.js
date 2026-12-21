"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  Heart,
  ListMusic,
  Mic2,
  ChevronDown,
  X,
  Disc3,
  PlusCircle,
  CheckCircle2,
  Trash2,
  SlidersHorizontal,
  GripHorizontal,
  Youtube,
  ExternalLink,
  Radio,
  MoreVertical,
  Timer,
  Share2,
  MonitorSpeaker,
  Check,
  Download,
  Languages,
  RefreshCw,
  Gauge,
  User,
  ChevronRight,
  AlertTriangle,
  PanelBottom,
  PictureInPicture2,
} from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import { useAuth } from '../../../context/AuthContext';
import { formatCompactCount, formatDurationCompact } from '../../../lib/music/matchers';
import {
  buildOpenInTwaIntentUrl,
  openBackgroundActivityModal,
  useTwaEnvironment,
} from '../../common/BackgroundActivityModal';
import { useDominantColor } from '../../../hooks/music/useDominantColor';
import { useStatusBarColor } from '../../../lib/native/statusBarColor';
import PlaylistModal from './PlaylistModal';
import MusicSettingsModal from './MusicSettingsModal';
import YouTubeOfficialEmbed from './YouTubeOfficialEmbed';
import ShareModal from '../ShareModal';

function DesktopCoverSlidingLyric({
  parsedLines = [],
  activeLyricIndex = -1,
  activeLyricText = '',
  currentTime = 0,
  duration = 0,
  fallbackLabel = '',
  onOpenFull,
}) {
  const outerRef = useRef(null);
  const textRef = useRef(null);
  const [maxShiftPx, setMaxShiftPx] = useState(0);
  const prevRef = useRef({ key: null, text: '' });
  const [outgoing, setOutgoing] = useState(null);

  const hasSynced = Array.isArray(parsedLines) && parsedLines.length > 0;
  const lineKey = hasSynced ? `idx-${activeLyricIndex}` : `plain-${activeLyricText}`;

  useEffect(() => {
    const prev = prevRef.current;
    if (prev.key !== null && prev.key !== lineKey && prev.text) {
      setOutgoing({ key: `${prev.key}-out-${Date.now()}`, text: prev.text });
      const timer = setTimeout(() => setOutgoing(null), 320);
      prevRef.current = { key: lineKey, text: activeLyricText };
      return () => clearTimeout(timer);
    }
    prevRef.current = { key: lineKey, text: activeLyricText };
    return undefined;
  }, [lineKey, activeLyricText]);

  useLayoutEffect(() => {
    const outer = outerRef.current;
    const inner = textRef.current;
    if (!outer || !inner) {
      setMaxShiftPx(0);
      return;
    }
    const overflow = Math.max(0, inner.scrollWidth - outer.clientWidth);
    setMaxShiftPx(overflow > 4 ? overflow + 8 : 0);
  }, [activeLyricText, lineKey]);

  const lineProgress = useMemo(() => {
    if (!hasSynced) return 1;
    if (activeLyricIndex < 0 || !parsedLines[activeLyricIndex]) return 0;
    const startSec = Number(parsedLines[activeLyricIndex].timeSec || 0);
    const nextSec =
      parsedLines[activeLyricIndex + 1]?.timeSec ??
      Math.max(startSec + 4, Number(duration || 0) || startSec + 5);
    const span = Math.max(0.6, nextSec - startSec);
    return Math.min(1, Math.max(0, (currentTime - startSec) / span));
  }, [hasSynced, parsedLines, activeLyricIndex, currentTime, duration]);

  const words = useMemo(() => {
    const tokens = String(activeLyricText || '').trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return [];
    const totalChars = Math.max(1, tokens.reduce((acc, t) => acc + t.length, 0));
    let cursor = 0;
    return tokens.map((token, idx) => {
      const start = cursor / totalChars;
      cursor += token.length;
      const end = cursor / totalChars;
      return { token, idx, start, end };
    });
  }, [activeLyricText]);

  const shiftX = useMemo(() => {
    if (maxShiftPx <= 0) return 0;
    if (lineProgress <= 0.12) return 0;
    if (lineProgress >= 0.88) return maxShiftPx;
    return maxShiftPx * ((lineProgress - 0.12) / 0.76);
  }, [maxShiftPx, lineProgress]);

  if (!activeLyricText) {
    return (
      <div className="hidden md:flex w-full max-w-[390px] h-8 items-center justify-center text-center px-2">
        <p className="text-xs font-medium text-white/45 truncate">{fallbackLabel}</p>
      </div>
    );
  }

  return (
    <button
      type="button"
      ref={outerRef}
      onClick={onOpenFull}
      title="Open Fullscreen Lyrics"
      className={`hidden md:flex relative w-full max-w-[390px] h-9 items-center overflow-hidden px-1 cursor-pointer group ${
        maxShiftPx > 0 ? 'justify-start' : 'justify-center'
      }`}
    >
      {outgoing && (
        <span
          key={outgoing.key}
          aria-hidden="true"
          className="animate-gs-lyric-out absolute inset-x-0 text-center text-sm lg:text-base font-bold text-white/75 whitespace-nowrap pointer-events-none truncate"
        >
          {outgoing.text}
        </span>
      )}

      <span
        key={lineKey}
        ref={textRef}
        style={
          maxShiftPx > 0
            ? { transform: `translateX(-${shiftX}px)`, transition: 'transform 220ms linear' }
            : undefined
        }
        className="animate-gs-lyric-in inline-flex items-baseline gap-1 whitespace-nowrap text-sm lg:text-base tracking-tight"
      >
        {hasSynced ? (
          activeLyricIndex < 0 ? (
            <span className="font-normal text-white/45">{activeLyricText}</span>
          ) : (
            words.map((w) => {
              const reached = lineProgress >= w.start;
              return (
                <span
                  key={`${lineKey}-w-${w.idx}`}
                  className={`transition-colors duration-200 ${
                    reached ? 'font-black text-white' : 'font-normal text-white/40'
                  }`}
                >
                  {w.token}
                </span>
              );
            })
          )
        ) : (
          <span className="font-bold text-white/90 group-hover:text-white transition-colors">
            {activeLyricText}
          </span>
        )}
      </span>
    </button>
  );
}

export default function GlobalMusicPlayer() {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const { currentUser } = useAuth();
  const {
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
    playbackError,
    youtubeMode,
    setYoutubeMode,
    sleepTimerMinutes,
    sleepTimerRemainingSec,
    setSleepTimer,
    playSong,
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
    favoriteIds,
    toggleFavorite,
    openPlaylistPicker,
    shareItem,
    openShareModal,
    closeShareModal,
    settings,
    saveSettings,
    setSettingsModalOpen,
  } = useMusicPlayer();

  const palette = useDominantColor(currentTrack?.image || '');

  // Overlay popovers / drawers
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showTimerMenu, setShowTimerMenu] = useState(false);
  const [showSpeedModal, setShowSpeedModal] = useState(false);
  const [showArtistsModal, setShowArtistsModal] = useState(false);
  const [showVolumePopover, setShowVolumePopover] = useState(false);
  const [showQueueSheet, setShowQueueSheet] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [downloadingSong, setDownloadingSong] = useState(false);
  const {
    isBatteryRestricted: twaBatteryRestricted,
    isAndroidBrowser,
    isTwaInstalled,
  } = useTwaEnvironment();

  // Lyrics state (automatically fetched as soon as song playback starts)
  const [lyricsData, setLyricsData] = useState(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsError, setLyricsError] = useState(false);
  const [lyricsRetryNonce, setLyricsRetryNonce] = useState(0);
  const fullLyricsActiveLineRef = useRef(null);
  const fullLyricsScrollRef = useRef(null);
  const expandedScrollRef = useRef(null);

  // Swipe / Drag gesture tracking on Expanded Player (touch + desktop pointer)
  const [gestureOffset, setGestureOffset] = useState({ x: 0, y: 0 });
  const [isGestureDragging, setIsGestureDragging] = useState(false);
  const gestureRef = useRef({ active: false, startX: 0, startY: 0, startTime: 0, mode: null });

  // Track metadata cache for expanded player Credits & Metadata section
  const [trackDetailMeta, setTrackDetailMeta] = useState(null);
  const trackDetailCacheRef = useRef(new Map());

  // Queue Drag-to-Reorder state (supports mouse & mobile touch via Pointer Events with live tracking)
  const queueScrollRef = useRef(null);
  const queueRowRefs = useRef([]);
  const queueDragStateRef = useRef({
    active: false,
    currentIdx: null,
    dragKey: null,
    grabOffset: 0,
    clientY: 0,
  });
  const [draggingQueueKey, setDraggingQueueKey] = useState(null);
  const [dragTranslateY, setDragTranslateY] = useState(0);
  const [dragPointerTick, setDragPointerTick] = useState(0);

  // Bottom dock timeline drag / wheel scrub state
  const dockTimelineRef = useRef(null);
  const dockTimelineDragRef = useRef({ active: false, pointerId: null });
  const dockJustSeekedAtRef = useRef(0);
  const [isDockTimelineScrubbing, setIsDockTimelineScrubbing] = useState(false);
  const dockPlaybackSnapshotRef = useRef({ currentTime: 0, duration: 0, seekTo: null });
  dockPlaybackSnapshotRef.current = { currentTime, duration, seekTo };

  useEffect(() => {
    const tid = currentTrack?.id;
    if (!tid || !isExpanded) {
      return undefined;
    }
    if (trackDetailCacheRef.current.has(tid)) {
      setTrackDetailMeta(trackDetailCacheRef.current.get(tid));
      return undefined;
    }
    setTrackDetailMeta(currentTrack);
    let active = true;
    fetch(`/api/music/song/${encodeURIComponent(tid)}?artworkSource=${settings.artworkSource || 'jiosaavn'}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d?.song) return;
        trackDetailCacheRef.current.set(tid, d.song);
        setTrackDetailMeta(d.song);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentTrack, isExpanded, settings.artworkSource]);

  const syncDragTranslate = () => {
    const state = queueDragStateRef.current;
    const scroller = queueScrollRef.current;
    if (!state.active || !scroller || state.currentIdx === null) return;
    const rowEl = queueRowRefs.current[state.currentIdx];
    if (!rowEl) return;
    const scrollerTop = scroller.getBoundingClientRect().top;
    const naturalTop = scrollerTop + rowEl.offsetTop - scroller.scrollTop;
    const desiredTop = state.clientY - state.grabOffset;
    setDragTranslateY(desiredTop - naturalTop);
  };

  useLayoutEffect(() => {
    if (draggingQueueKey) {
      syncDragTranslate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draggingQueueKey, queue, dragPointerTick]);

  const startQueueRowDrag = (e, fromIndex, rowKey) => {
    e.preventDefault();
    e.stopPropagation();
    const scroller = queueScrollRef.current;
    const rowEl = queueRowRefs.current[fromIndex];
    const scrollerTop = scroller ? scroller.getBoundingClientRect().top : 0;
    const naturalTop =
      scroller && rowEl
        ? scrollerTop + rowEl.offsetTop - scroller.scrollTop
        : rowEl?.getBoundingClientRect().top || e.clientY;

    queueDragStateRef.current = {
      active: true,
      currentIdx: fromIndex,
      dragKey: rowKey,
      grabOffset: e.clientY - naturalTop,
      clientY: e.clientY,
    };
    setDraggingQueueKey(rowKey);
    setDragTranslateY(0);
    setDragPointerTick((t) => t + 1);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const moveQueueRowDrag = (e) => {
    const state = queueDragStateRef.current;
    if (!state.active) return;
    e.preventDefault();
    const clientY = e.clientY;
    state.clientY = clientY;
    const scroller = queueScrollRef.current;
    if (scroller) {
      const box = scroller.getBoundingClientRect();
      if (clientY < box.top + 42) scroller.scrollTop -= 10;
      else if (clientY > box.bottom - 42) scroller.scrollTop += 10;

      const curIdx = state.currentIdx;
      let targetIdx = curIdx;
      // Check upward crossings
      for (let i = curIdx - 1; i >= 0; i -= 1) {
        const el = queueRowRefs.current[i];
        if (!el) continue;
        const centerY = box.top + el.offsetTop - scroller.scrollTop + el.offsetHeight / 2;
        if (clientY < centerY) {
          targetIdx = i;
        } else {
          break;
        }
      }
      // Check downward crossings
      if (targetIdx === curIdx) {
        for (let i = curIdx + 1; i < queue.length; i += 1) {
          const el = queueRowRefs.current[i];
          if (!el) continue;
          const centerY = box.top + el.offsetTop - scroller.scrollTop + el.offsetHeight / 2;
          if (clientY > centerY) {
            targetIdx = i;
          } else {
            break;
          }
        }
      }

      if (targetIdx !== curIdx) {
        state.currentIdx = targetIdx;
        reorderQueue(curIdx, targetIdx);
      }
    }
    setDragPointerTick((t) => t + 1);
  };

  const endQueueRowDrag = () => {
    const state = queueDragStateRef.current;
    if (!state.active) return;
    queueDragStateRef.current = {
      active: false,
      currentIdx: null,
      dragKey: null,
      grabOffset: 0,
      clientY: 0,
    };
    setDraggingQueueKey(null);
    setDragTranslateY(0);
  };

  // Floating mini-player magnetic side-snapping coordinates & drag state
  const FLOATING_PILL_W = 176;
  const FLOATING_PILL_H = 52;
  const FLOATING_SIDE_MARGIN = 12;
  const FLOATING_POS_STORAGE_KEY = 'gs_floating_pill_pos_v1';
  const [floatingPos, setFloatingPos] = useState({ x: 12, y: 160, side: 'right' });
  const [isFloatingDragging, setIsFloatingDragging] = useState(false);
  const [isOverFloatingClose, setIsOverFloatingClose] = useState(false);
  const isOverFloatingCloseRef = useRef(false);
  const dragStateRef = useRef({
    dragging: false,
    moved: false,
    startX: 0,
    startY: 0,
    offsetX: 0,
    offsetY: 0,
    currX: 12,
    currY: 160,
  });

  const playerArtistsList = useMemo(() => {
    if (!currentTrack) return [];
    if (Array.isArray(currentTrack.artists) && currentTrack.artists.length > 0) {
      const seen = new Set();
      return currentTrack.artists.filter((a) => {
        const key = String(a?.id || a?.name || '').toLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
    const raw = String(currentTrack.primaryArtistsText || currentTrack.subtitle || '').trim();
    if (!raw) return [];
    return raw
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean)
      .map((name) => ({
        id: name,
        name,
        image: '',
      }));
  }, [currentTrack]);

  const navigateFromPlayer = (href) => {
    setShowMoreMenu(false);
    setShowQueueSheet(false);
    setShowArtistsModal(false);
    setShowSpeedModal(false);
    setIsExpanded(false, { skipHistory: true });
    router.push(href);
  };

  const computeSnappedFloatingPos = (rawX, rawY, forcedSide = null) => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 390;
    const h = typeof window !== 'undefined' ? window.innerHeight : 800;
    const side =
      forcedSide === 'left' || forcedSide === 'right'
        ? forcedSide
        : rawX + FLOATING_PILL_W / 2 < w / 2
          ? 'left'
          : 'right';
    const x =
      side === 'left'
        ? FLOATING_SIDE_MARGIN
        : Math.max(FLOATING_SIDE_MARGIN, w - FLOATING_PILL_W - FLOATING_SIDE_MARGIN);
    const maxY = Math.max(68, h - FLOATING_PILL_H - 20);
    const y = Math.min(maxY, Math.max(68, rawY));
    return { x, y, side };
  };

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    let initialSide = 'right';
    let initialY = window.innerHeight - FLOATING_PILL_H - 88;
    try {
      const saved = JSON.parse(window.localStorage.getItem(FLOATING_POS_STORAGE_KEY) || 'null');
      if (saved && (saved.side === 'left' || saved.side === 'right')) {
        initialSide = saved.side;
      }
      if (saved && Number.isFinite(Number(saved.y))) {
        initialY = Number(saved.y);
      }
    } catch {}
    setFloatingPos(computeSnappedFloatingPos(0, initialY, initialSide));

    const onResize = () => {
      setFloatingPos((prev) => computeSnappedFloatingPos(prev.x, prev.y, prev.side));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Lock background page scroll & disable mobile pull-to-refresh whenever expanded player or fullscreen lyrics is open
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const locked = Boolean(currentTrack && (isExpanded || isLyricsFullscreen));
    if (!locked) return undefined;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverscroll = document.documentElement.style.overscrollBehaviorY;
    const prevBodyOverscroll = document.body.style.overscrollBehaviorY;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehaviorY = 'none';
    document.body.style.overscrollBehaviorY = 'none';
  return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overscrollBehaviorY = prevHtmlOverscroll;
      document.body.style.overscrollBehaviorY = prevBodyOverscroll;
    };
  }, [currentTrack, isExpanded, isLyricsFullscreen]);

  // Reset expanded scroll position whenever track changes or player opens
  useEffect(() => {
    if (expandedScrollRef.current) {
      expandedScrollRef.current.scrollTop = 0;
    }
  }, [currentTrack?.id, isExpanded]);

  // Fetch lyrics automatically when the song starts playing
  useEffect(() => {
    if (!currentTrack?.title) {
      setLyricsData(null);
      setLyricsError(false);
      setLyricsLoading(false);
      return;
    }
    let active = true;
    setLyricsLoading(true);
    setLyricsError(false);
    const params = new URLSearchParams({
      id: currentTrack.id || '',
      title: currentTrack.title || '',
      artist: currentTrack.primaryArtistsText || '',
      album: currentTrack.albumName || '',
      duration: String(currentTrack.durationSec || 0),
    });
    if (lyricsRetryNonce > 0) params.set('refresh', 'true');
    fetch(`/api/music/lyrics?${params.toString()}`)
      .then((r) => {
        if (!r.ok) throw new Error('Lyrics request failed');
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
        if (active) setLyricsLoading(false);
      });
  return () => {
      active = false;
    };
  }, [
    lyricsRetryNonce,
    currentTrack?.id,
    currentTrack?.title,
    currentTrack?.primaryArtistsText,
    currentTrack?.albumName,
    currentTrack?.durationSec,
  ]);

  const parsedLines = lyricsData?.parsedLines || [];
  const activeLyricIndex = useMemo(() => {
    if (parsedLines.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < parsedLines.length; i += 1) {
      if (currentTime >= parsedLines[i].timeSec - 0.25) idx = i;
      else break;
    }
    return idx;
  }, [parsedLines, currentTime]);

  useEffect(() => {
    if (
      isLyricsFullscreen &&
      settings.lyricsAutoScroll &&
      activeLyricIndex >= 0 &&
      fullLyricsActiveLineRef.current &&
      fullLyricsScrollRef.current
    ) {
      const container = fullLyricsScrollRef.current;
      const el = fullLyricsActiveLineRef.current;
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      const delta = eRect.top - cRect.top - (cRect.height / 2 - eRect.height / 2);
      container.scrollTo({
        top: Math.max(0, container.scrollTop + delta),
        behavior: 'smooth',
      });
    }
  }, [isLyricsFullscreen, activeLyricIndex, settings.lyricsAutoScroll]);

  const showDesktopCoverLyrics = settings?.desktopCoverLyrics !== false;
  const activeLyricText = useMemo(() => {
    if (activeLyricIndex >= 0 && parsedLines[activeLyricIndex]) {
      return parsedLines[activeLyricIndex].text;
    }
    if (parsedLines[0]?.text) return parsedLines[0].text;
    if (lyricsData?.plainLyrics) {
    return (
        lyricsData.plainLyrics
          .split(/\r?\n/)
          .map((s) => s.trim())
          .find(Boolean) || ''
      );
    }
    return '';
  }, [activeLyricIndex, parsedLines, lyricsData]);

  const previewLyricsSnippet = useMemo(() => {
    if (parsedLines.length > 0) {
      const start = Math.max(0, activeLyricIndex >= 0 ? activeLyricIndex : 0);
      return parsedLines.slice(start, start + 6);
    }
    if (lyricsData?.plainLyrics) {
      return lyricsData.plainLyrics
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 6)
        .map((text, idx) => ({ timeSec: -1, text, key: idx }));
    }
    return [];
  }, [parsedLines, activeLyricIndex, lyricsData]);

  // Keyboard shortcuts inside Expanded Player / Fullscreen Lyrics (Space = Play/Pause, Left/Right Arrow = Previous/Next)
  useEffect(() => {
    if (!currentTrack || (!isExpanded && !isLyricsFullscreen)) return undefined;
    const onKeyDown = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target;
      const tag = (target?.tagName || '').toLowerCase();
      if (['input', 'textarea', 'select'].includes(tag) || target?.isContentEditable) {
        return;
      }
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        playNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        playPrevious();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTrack, isExpanded, isLyricsFullscreen, togglePlayPause, playNext, playPrevious]);

  // Non-passive touch gestures on mobile expanded player: stops browser pull-to-refresh & smoothly drags down to minimize
  useEffect(() => {
    const scroller = expandedScrollRef.current;
    if (!currentTrack || !isExpanded || isLyricsFullscreen || !scroller) return undefined;

    let touchState = {
      active: false,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      startTime: 0,
      startedAtTop: false,
      mode: null,
    };

    const onTouchStart = (e) => {
      if (e.touches.length !== 1) return;
      const target = e.target;
      const tag = (target?.tagName || '').toLowerCase();
      if (['input', 'button', 'a', 'select', 'textarea', 'iframe'].includes(tag)) return;
      if (target?.closest?.('button, a, input, select, textarea, iframe, [data-no-gesture="true"]')) {
        return;
      }
      const t = e.touches[0];
      touchState = {
        active: true,
        startX: t.clientX,
        startY: t.clientY,
        lastX: t.clientX,
        lastY: t.clientY,
        startTime: Date.now(),
        startedAtTop: scroller.scrollTop <= 2,
        mode: null,
      };
    };

    const onTouchMove = (e) => {
      if (!touchState.active || e.touches.length !== 1) return;
      const t = e.touches[0];
      touchState.lastX = t.clientX;
      touchState.lastY = t.clientY;
      const dx = t.clientX - touchState.startX;
      const dy = t.clientY - touchState.startY;

      if (!touchState.mode) {
        if (touchState.startedAtTop && dy > 8 && Math.abs(dy) > Math.abs(dx) * 1.1) {
          touchState.mode = 'vertical-down';
          setIsGestureDragging(true);
        } else if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.25) {
          touchState.mode = 'horizontal';
          setIsGestureDragging(true);
        } else if (dy < -10) {
          // Swiping up to scroll down to Lyrics preview: hand straight back to native scroll
          touchState.active = false;
          setIsGestureDragging(false);
          setGestureOffset({ x: 0, y: 0 });
          return;
        }
      }

      if (touchState.mode === 'vertical-down') {
        if (e.cancelable) e.preventDefault();
        setGestureOffset({ x: 0, y: Math.max(0, dy * 0.78) });
      } else if (touchState.mode === 'horizontal') {
        if (e.cancelable) e.preventDefault();
        setGestureOffset({ x: dx * 0.45, y: 0 });
      }
    };

    const onTouchEnd = () => {
      if (!touchState.active) return;
      const dx = touchState.lastX - touchState.startX;
      const dy = touchState.lastY - touchState.startY;
      const elapsed = Date.now() - touchState.startTime;
      const mode = touchState.mode;
      touchState.active = false;
      touchState.mode = null;
      setIsGestureDragging(false);
      setGestureOffset({ x: 0, y: 0 });

      if (mode === 'vertical-down') {
        if (dy >= 75 || (dy >= 38 && elapsed < 260)) {
          setIsExpanded(false);
        }
      } else if (mode === 'horizontal') {
        if (dx <= -60) playNext();
        else if (dx >= 60) playPrevious();
      }
    };

    scroller.addEventListener('touchstart', onTouchStart, { passive: true });
    scroller.addEventListener('touchmove', onTouchMove, { passive: false });
    scroller.addEventListener('touchend', onTouchEnd, { passive: true });
    scroller.addEventListener('touchcancel', onTouchEnd, { passive: true });

  return () => {
      scroller.removeEventListener('touchstart', onTouchStart);
      scroller.removeEventListener('touchmove', onTouchMove);
      scroller.removeEventListener('touchend', onTouchEnd);
      scroller.removeEventListener('touchcancel', onTouchEnd);
      setIsGestureDragging(false);
      setGestureOffset({ x: 0, y: 0 });
    };
  }, [currentTrack, isExpanded, isLyricsFullscreen, playNext, playPrevious, setIsExpanded]);

  // Desktop mouse click-and-drag swipe / minimize handlers (touch handled natively above)
  const onGestureStart = (e) => {
    if (e.pointerType === 'touch') return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (['input', 'button', 'a', 'select', 'textarea', 'iframe'].includes(tag)) return;
    if (e.target?.closest?.('button, a, input, [data-no-gesture="true"]')) return;
    if (e.button && e.button !== 0) return;
    gestureRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startTime: Date.now(),
      mode: null,
    };
  };

  const onGestureMove = (e) => {
    if (e.pointerType === 'touch' || !gestureRef.current.active) return;
    const dx = e.clientX - gestureRef.current.startX;
    const dy = e.clientY - gestureRef.current.startY;
    const scrollTop = expandedScrollRef.current?.scrollTop || 0;

    if (!gestureRef.current.mode) {
      if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        gestureRef.current.mode = 'horizontal';
        setIsGestureDragging(true);
      } else if (dy > 14 && Math.abs(dy) > Math.abs(dx) * 1.2 && scrollTop <= 2) {
        gestureRef.current.mode = 'vertical-down';
        setIsGestureDragging(true);
      } else if (Math.abs(dy) > 18 && dy < 0) {
        gestureRef.current.active = false;
        setIsGestureDragging(false);
        setGestureOffset({ x: 0, y: 0 });
        return;
      }
    }

    if (gestureRef.current.mode === 'horizontal') {
      setGestureOffset({ x: dx * 0.45, y: 0 });
    } else if (gestureRef.current.mode === 'vertical-down' && dy > 0) {
      setGestureOffset({ x: 0, y: dy * 0.72 });
    }
  };

  const onGestureEnd = (e) => {
    if (e.pointerType === 'touch') return;
    if (!gestureRef.current.active) {
      setIsGestureDragging(false);
      setGestureOffset({ x: 0, y: 0 });
      return;
    }
    const dx = e.clientX - gestureRef.current.startX;
    const dy = e.clientY - gestureRef.current.startY;
    const elapsed = Date.now() - (gestureRef.current.startTime || Date.now());
    const mode = gestureRef.current.mode;
    gestureRef.current = { active: false, startX: 0, startY: 0, startTime: 0, mode: null };
    setIsGestureDragging(false);
    setGestureOffset({ x: 0, y: 0 });

    if (mode === 'horizontal') {
      if (dx <= -60) playNext();
      else if (dx >= 60) playPrevious();
    } else if (mode === 'vertical-down' && (dy >= 75 || (dy >= 40 && elapsed < 260))) {
      setIsExpanded(false);
    }
  };

  // Floating mini-player magnetic drag handlers (tap to expand, drag & snap to left/right edge)
  const handleFloatingPointerDown = (e) => {
    if (typeof window === 'undefined') return;
    if (e.target.closest('button')) return;
    e.preventDefault();
    dragStateRef.current = {
      dragging: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: e.clientX - floatingPos.x,
      offsetY: e.clientY - floatingPos.y,
      currX: floatingPos.x,
      currY: floatingPos.y,
    };
    setIsFloatingDragging(true);
  };

  useEffect(() => {
    const onMove = (e) => {
      const st = dragStateRef.current;
      if (!st.dragging) return;
      if (Math.hypot(e.clientX - st.startX, e.clientY - st.startY) > 6) {
        st.moved = true;
      }
      const maxX = Math.max(FLOATING_SIDE_MARGIN, window.innerWidth - FLOATING_PILL_W - FLOATING_SIDE_MARGIN);
      const maxY = Math.max(68, window.innerHeight - FLOATING_PILL_H - 20);
      const nextX = Math.min(maxX, Math.max(FLOATING_SIDE_MARGIN, e.clientX - st.offsetX));
      const nextY = Math.min(maxY, Math.max(68, e.clientY - st.offsetY));
      st.currX = nextX;
      st.currY = nextY;
      setFloatingPos((prev) => ({ ...prev, x: nextX, y: nextY }));

      // Check proximity to bottom-center delete/close drop zone (only after real drag)
      if (st.moved) {
        const pillCx = nextX + FLOATING_PILL_W / 2;
        const pillCy = nextY + FLOATING_PILL_H / 2;
        const zoneCx = window.innerWidth / 2;
        const zoneCy = window.innerHeight - 56;
        const hit = Math.hypot(pillCx - zoneCx, pillCy - zoneCy) <= 78;
        if (hit !== isOverFloatingCloseRef.current) {
          isOverFloatingCloseRef.current = hit;
          setIsOverFloatingClose(hit);
        }
      }
    };
    const onUp = () => {
      const st = dragStateRef.current;
      if (!st.dragging) return;
      const wasTap = !st.moved;
      const shouldClose = st.moved && isOverFloatingCloseRef.current;
      st.dragging = false;
      isOverFloatingCloseRef.current = false;
      setIsOverFloatingClose(false);
      setIsFloatingDragging(false);
      if (shouldClose) {
        clearQueue();
        return;
      }
      if (wasTap) {
        setIsExpanded(true);
        return;
      }
      const snapped = computeSnappedFloatingPos(st.currX, st.currY);
      setFloatingPos(snapped);
      try {
        window.localStorage.setItem(
          FLOATING_POS_STORAGE_KEY,
          JSON.stringify({ side: snapped.side, y: snapped.y })
        );
      } catch {}
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [setIsExpanded, clearQueue]);

  const handleShareTrack = () => {
    if (!currentTrack) return;
    openShareModal({
      kind: 'song',
      id: currentTrack.id,
      title: currentTrack.title,
      subtitle: currentTrack.primaryArtistsText || currentTrack.subtitle || '',
      image: currentTrack.image || '',
      albumName: currentTrack.albumName || '',
      durationSec: currentTrack.durationSec || 0,
      language: currentTrack.language || '',
    });
  };

  const handleDownloadSong = async () => {
    if (!currentTrack || !effectiveSource?.url || downloadingSong) return;
    setDownloadingSong(true);
    try {
      const res = await fetch('/api/music/song-download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          streamUrl: effectiveSource.url,
          title: currentTrack.title || 'Song',
          album: currentTrack.albumName || '',
          releaseDate: currentTrack.releaseDate || currentTrack.year || '',
          artists: currentTrack.primaryArtistsText || '',
          imageUrl: currentTrack.image || '',
        }),
      });
      if (!res.ok) throw new Error('Download failed');

      const blob = await res.blob();
      const disp = res.headers.get('Content-Disposition') || '';
      const utfMatch = disp.match(/filename\*=UTF-8''([^;]+)/i);
      const fallbackMatch = disp.match(/filename="([^"]+)"/i);
      const clean = (s) => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim().replace(/\s+/g, '_');
      const defaultName = `${clean(currentTrack.title || 'Song')}_${clean(
        currentTrack.albumName || currentTrack.releaseDate || currentTrack.year || 'Single'
      )}_${clean(currentTrack.primaryArtistsText || 'Artist')}_GaneshSpace.m4a`;

      const fileName = utfMatch?.[1]
        ? decodeURIComponent(utfMatch[1])
        : fallbackMatch?.[1] || defaultName;

      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(dlUrl);
    } catch {
      // Fallback: open stream directly if blob download fails
      window.open(effectiveSource.url, '_blank', 'noopener,noreferrer');
    } finally {
      setDownloadingSong(false);
      setShowMoreMenu(false);
    }
  };

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const isFav = currentTrack ? favoriteIds.has(currentTrack.id) : false;

  const isImmersiveVideo =
    pathname.startsWith('/player') ||
    pathname.startsWith('/reader') ||
    pathname.startsWith('/audio-player');

  const fullLyricsSizeClass =
    settings.lyricsFontSize === 'lg'
      ? 'text-2xl sm:text-3xl leading-snug'
      : settings.lyricsFontSize === 'sm'
        ? 'text-base sm:text-lg leading-relaxed'
        : 'text-xl sm:text-2xl leading-snug';

  const isAuthOrOnboardingRoute =
    pathname.startsWith('/login') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/preferences');

  // Dynamically match Android status bar & browser theme-color when Player or Lyrics is fullscreen
  useStatusBarColor(
    palette.topColor,
    'player',
    Boolean(currentUser && !isAuthOrOnboardingRoute && currentTrack && isExpanded)
  );
  useStatusBarColor(
    palette.topColor,
    'lyrics',
    Boolean(currentUser && !isAuthOrOnboardingRoute && currentTrack && isLyricsFullscreen)
  );

  const seekDockTimelineAtClientX = (el, clientX) => {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    seekTo(ratio * (duration || 1));
  };

  useEffect(() => {
    const el = dockTimelineRef.current;
    if (!el) return undefined;

    const handleWheel = (e) => {
      const snap = dockPlaybackSnapshotRef.current;
      if (!snap.seekTo || !snap.duration) return;
      e.preventDefault();
      e.stopPropagation();

      const rawDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
      if (!rawDelta) return;

      const unitPx = e.deltaMode === 1 ? rawDelta * 32 : e.deltaMode === 2 ? rawDelta * 120 : rawDelta;
      const baseStepSec = Math.max(2.5, Math.min(8, snap.duration * 0.02));
      const deltaSec = (unitPx / 100) * baseStepSec;
      const nextTime = Math.min(snap.duration, Math.max(0, snap.currentTime + deltaSec));
      snap.seekTo(nextTime);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [currentTrack?.id, isExpanded, isAuthOrOnboardingRoute, settings.miniPlayerMode]);

  if (!currentUser || isAuthOrOnboardingRoute) {
    return null;
  }

  return (
    <>
      <PlaylistModal />
      <MusicSettingsModal />
      <ShareModal item={shareItem} onClose={closeShareModal} />

      {/* ========================================================================
          DEDICATED FULLSCREEN LYRICS PAGE VIEW (?lyrics_fullsc=true, NOT a modal)
      ======================================================================== */}
      {currentTrack && isLyricsFullscreen && (
        <div
          className="fixed inset-0 z-[130] text-white flex flex-col overflow-hidden transition-colors duration-700"
          style={{
            background: `linear-gradient(180deg, ${palette.topColor} 0%, ${palette.midColor} 65%, ${palette.bottomColor} 100%)`,
            overscrollBehaviorY: 'contain',
          }}
        >
          {/* Header */}
          <header className="flex items-center justify-between gap-3 px-4 sm:px-8 py-4 border-b border-white/10 shrink-0 max-w-5xl w-full mx-auto">
            <button
              type="button"
              onClick={() => setIsLyricsFullscreen(false)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer shrink-0"
              title="Back to Player"
            >
              <ChevronDown size={22} />
            </button>

            <div className="min-w-0 flex-1 text-center">
              <p className="text-sm sm:text-base font-black text-white truncate">{currentTrack.title}</p>
              <p className="text-xs text-white/75 truncate">{currentTrack.primaryArtistsText}</p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {['sm', 'md', 'lg'].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => saveSettings({ lyricsFontSize: sz })}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase cursor-pointer ${
                    settings.lyricsFontSize === sz
                      ? 'bg-white text-black'
                      : 'bg-white/10 text-white/80 hover:text-white'
                  }`}
                >
                  A{sz === 'lg' ? '+' : sz === 'sm' ? '-' : ''}
                </button>
              ))}
            </div>
          </header>

          {/* Scrollable Fullscreen Lyrics Body (scrollbar hidden cleanly) */}
          <div ref={fullLyricsScrollRef} className="flex-1 overflow-y-auto no-scrollbar px-5 sm:px-10 py-6 max-w-4xl w-full mx-auto">
            {lyricsLoading ? (
              <div className="space-y-4 py-8">
                {[80, 65, 90, 72, 85, 60].map((w, i) => (
                  <div key={i} style={{ width: `${w}%` }} className="h-6 rounded-lg bg-white/15 animate-pulse" />
                ))}
              </div>
            ) : parsedLines.length > 0 ? (
              <div className="space-y-4 pb-16">
                {parsedLines.map((line, i) => {
                  const isActive = i === activeLyricIndex;
                return (
                    <button
                      key={`${line.timeSec}-${i}`}
                      ref={isActive ? fullLyricsActiveLineRef : null}
                      type="button"
                      onClick={() => seekTo(line.timeSec)}
                      className={`block w-full text-left font-black transition-all duration-200 rounded-xl px-2 py-1 cursor-pointer hover:bg-white/5 ${fullLyricsSizeClass} ${
                        isActive
                          ? 'text-white scale-[1.01] origin-left'
                          : i < activeLyricIndex
                            ? 'text-white/40'
                            : 'text-white/70'
                      }`}
                    >
                      {line.text}
                    </button>
                  );
                })}
              </div>
            ) : lyricsData?.plainLyrics ? (
              <pre className={`whitespace-pre-wrap font-sans font-bold text-white/90 pb-16 ${fullLyricsSizeClass}`}>
                {lyricsData.plainLyrics}
              </pre>
            ) : (
              <div className="py-16 text-center space-y-3">
                <Mic2 size={34} className="text-white/50 mx-auto" />
                <p className="text-sm font-bold text-white/80">
                  {lyricsError ? 'Failed to load lyrics.' : 'No lyrics found for this song.'}
                </p>
                <button
                  type="button"
                  onClick={() => setLyricsRetryNonce((n) => n + 1)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-extrabold text-white transition cursor-pointer"
                >
                  <RefreshCw size={14} />
                  <span>Load Again</span>
                </button>
              </div>
            )}
          </div>

          {/* Bottom Persistent Controls Strip inside Fullscreen Lyrics */}
          <footer className="px-5 sm:px-8 py-4 border-t border-white/10 bg-black/25 backdrop-blur-md shrink-0">
            <div className="max-w-3xl mx-auto space-y-2.5">
              <div className="space-y-1">
                <input
                  type="range"
                  min={0}
                  max={Math.max(duration || 1, 1)}
                  step={0.25}
                  value={Math.min(currentTime, duration || 1)}
                  onChange={(e) => seekTo(Number(e.target.value))}
                  className="w-full h-1 rounded-full appearance-none cursor-pointer bg-white/25 accent-white"
                  style={{
                    background: `linear-gradient(to right, #ffffff ${progressPct}%, rgba(255,255,255,0.24) ${progressPct}%)`,
                  }}
                />
                <div className="flex justify-between text-[11px] font-medium text-white/65 tabular-nums">
                  <span>{formatDurationCompact(currentTime)}</span>
                  <span>{formatDurationCompact(duration)}</span>
                </div>
              </div>

              <div className="flex items-center justify-center gap-6">
                <button type="button" onClick={playPrevious} className="p-2 text-white cursor-pointer">
                  <SkipBack size={22} fill="currentColor" />
                </button>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center shadow-lg cursor-pointer"
                >
                  {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-0.5" />}
                </button>
                <button type="button" onClick={playNext} className="p-2 text-white cursor-pointer">
                  <SkipForward size={22} fill="currentColor" />
                </button>
              </div>
            </div>
          </footer>
        </div>
      )}

      {/* ========================================================================
          EXPANDED FULLSCREEN PLAYER (Mobile Stacked + Desktop 2-Column Responsive)
      ======================================================================== */}
      {currentTrack && isExpanded && !isLyricsFullscreen && (
        <div
          ref={expandedScrollRef}
          onPointerDown={onGestureStart}
          onPointerMove={onGestureMove}
          onPointerUp={onGestureEnd}
          onPointerCancel={onGestureEnd}
          className="fixed inset-0 z-[110] text-white flex flex-col overflow-x-hidden overflow-y-auto no-scrollbar transition-colors duration-700 select-none md:select-auto"
          style={{
            background: `linear-gradient(180deg, ${palette.topColor} 0%, ${palette.midColor} 58%, ${palette.bottomColor} 100%)`,
            overflowAnchor: 'none',
            overscrollBehaviorY: 'contain',
          }}
        >
          {/* Gesture visual translation wrapper */}
          <div
            className={`w-full max-w-[460px] md:max-w-5xl mx-auto px-5 md:px-10 pt-3 md:pt-6 pb-0 md:pb-8 flex flex-col min-h-full ${
              isGestureDragging ? 'transition-none' : 'transition-all duration-200 ease-out'
            }`}
            style={{
              transform: `translate3d(${gestureOffset.x}px, ${gestureOffset.y}px, 0)`,
              opacity: gestureOffset.y > 0 ? Math.max(0.45, 1 - gestureOffset.y / 420) : 1,
            }}
          >
            {/* TOP HEADER BAR */}
            <header className="flex items-center justify-between gap-3 py-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                className="p-2 -ml-2 rounded-full hover:bg-white/10 text-white transition cursor-pointer shrink-0"
                title="Minimize Player"
                aria-label="Minimize Player"
              >
                <ChevronDown size={24} />
              </button>

              <div className="min-w-0 flex-1 text-center leading-tight">
                <span className="text-[11px] font-medium text-white/75 block tracking-wide">
                  {queue.length > 1 ? 'Playing from Queue' : 'Playing from Library'}
                </span>
                <span className="text-xs font-extrabold text-white truncate block mt-0.5">
                  {currentTrack.albumName || currentTrack.title}
                </span>
              </div>

              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShowMoreMenu((m) => !m)}
                  className="p-2 -mr-2 rounded-full hover:bg-white/10 text-white transition cursor-pointer"
                  title="More Options"
                  aria-label="More Options"
                >
                  <MoreVertical size={20} />
                </button>

                {showMoreMenu && (
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowMoreMenu(false)}
                  />
                )}
                {showMoreMenu && (
                  <div className="absolute right-0 top-full mt-2 w-60 rounded-2xl bg-[#181818]/98 backdrop-blur-xl border border-white/15 shadow-2xl p-1.5 z-50 text-xs">
                    <button
                      type="button"
                      onClick={handleDownloadSong}
                      disabled={!effectiveSource?.url || downloadingSong}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 font-bold text-[#1ed760] text-left cursor-pointer disabled:opacity-40"
                    >
                      <Download size={14} />
                      <span>{downloadingSong ? 'Preparing Download...' : 'Download Song'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigateFromPlayer(`/musics/song/${encodeURIComponent(currentTrack.id)}`)}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                    >
                      <Disc3 size={14} className="text-sky-400" />
                      <span>Song Details</span>
                    </button>

                    {currentTrack.albumId && (
                      <button
                        type="button"
                        onClick={() => navigateFromPlayer(`/musics/album/${encodeURIComponent(currentTrack.albumId)}`)}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                      >
                        <ListMusic size={14} className="text-sky-400" />
                        <span>View Album</span>
                      </button>
                    )}

                    {playerArtistsList.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (playerArtistsList.length > 1) {
                            setShowMoreMenu(false);
                            setShowArtistsModal(true);
                          } else {
                            navigateFromPlayer(
                              `/musics/artist/${encodeURIComponent(
                                playerArtistsList[0].id || playerArtistsList[0].name
                              )}`
                            );
                          }
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                      >
                        <Radio size={14} className="text-sky-400" />
                        <span>{playerArtistsList.length > 1 ? 'View Artists' : 'View Artist'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        setShowSpeedModal(true);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Gauge size={14} className="text-[#1ed760]" />
                        <span>Playback Speed</span>
                      </span>
                      <span className="text-[11px] font-bold text-[#1ed760]">{playbackRate}x</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        saveSettings({ desktopCoverLyrics: !showDesktopCoverLyrics });
                        setShowMoreMenu(false);
                      }}
                      className="hidden md:flex w-full items-center justify-between px-3 py-2.5 rounded-xl hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Mic2 size={14} className="text-[#1ed760]" />
                        <span>Cover Lyrics</span>
                      </span>
                      <span
                        className={`text-[10px] uppercase font-bold ${
                          showDesktopCoverLyrics ? 'text-[#1ed760]' : 'text-neutral-400'
                        }`}
                      >
                        {showDesktopCoverLyrics ? 'On' : 'Off'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        cycleRepeat();
                        setShowMoreMenu(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        {repeatMode === 'one' ? <Repeat1 size={14} className="text-[#1ed760]" /> : <Repeat size={14} />}
                        <span>Repeat Mode</span>
                      </span>
                      <span className="text-[10px] uppercase text-[#1ed760] font-bold">{repeatMode}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setYoutubeMode((m) => !m);
                        setShowMoreMenu(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                    >
                      <Youtube size={14} className="text-rose-500" />
                      <span>{youtubeMode ? 'Switch to Audio Stream' : 'Play via YouTube Embed'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        setSettingsModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                    >
                      <SlidersHorizontal size={14} className="text-sky-400" />
                      <span>Music Settings</span>
                    </button>

                    {currentTrack.permaUrl && (
                      <a
                        href={currentTrack.permaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 font-semibold text-gray-300"
                      >
                        <ExternalLink size={14} />
                        <span>Official Source</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        clearQueue();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-rose-500/20 font-semibold text-rose-300 text-left cursor-pointer"
                    >
                      <X size={14} />
                      <span>Stop &amp; Clear Player</span>
                    </button>
                  </div>
                )}
              </div>
            </header>

            {/* MAIN CONTENT: First Screen Mobile & Desktop + Scrollable Details Below */}
            <div className="min-h-[calc(100dvh-132px)] md:min-h-[calc(100dvh-120px)] shrink-0 flex flex-col justify-between md:grid md:grid-cols-12 md:gap-10 md:items-center py-2 md:py-6">
              {/* LEFT SIDE (Mobile Top / Desktop Left Column): Cover Art + Desktop 1-Line Lyric */}
              <div className="md:col-span-5 flex flex-col items-center justify-center gap-4 my-auto md:my-0">
                {youtubeMode ? (
                  <div className="w-full max-w-[380px]">
                    <YouTubeOfficialEmbed
                      title={currentTrack.title}
                      artist={currentTrack.primaryArtistsText}
                      autoLoad
                    />
                  </div>
                ) : (
                  <div
                    className="relative w-full max-w-[min(340px,40dvh)] sm:max-w-[min(360px,42dvh)] md:max-w-[390px] aspect-square rounded-2xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.65)] bg-black/40 border border-white/10 touch-pan-y cursor-grab active:cursor-grabbing"
                    title="Swipe left/right to change track, drag down to minimize"
                  >
                    {currentTrack.image ? (
                      <img
                        src={currentTrack.image}
                        alt={currentTrack.title}
                        draggable={false}
                        className="w-full h-full object-cover pointer-events-none"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Disc3 size={76} className="text-white/40 animate-spin" style={{ animationDuration: '6s' }} />
                      </div>
                    )}

                    {effectiveSource.isPreview && (
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-amber-400 text-black text-[10px] font-black uppercase tracking-wider shadow">
                        Preview
                      </span>
                    )}
                  </div>
                )}

                {/* Live 1-line sliding & time-bolded lyric ONLY on Desktop (md+), toggled via 3-dot Cover Lyrics */}
                {showDesktopCoverLyrics && (
                  <DesktopCoverSlidingLyric
                    key={`cover-lyric-${currentTrack.id}`}
                    parsedLines={parsedLines}
                    activeLyricIndex={activeLyricIndex}
                    activeLyricText={activeLyricText}
                    currentTime={currentTime}
                    duration={duration}
                    fallbackLabel={effectiveSource.sourceLabel}
                    onOpenFull={() => setIsLyricsFullscreen(true)}
                  />
                )}
              </div>

              {/* RIGHT SIDE (Mobile Bottom Half / Desktop Right Column): Info + Controls + Bottom Sheet Preview */}
              <div className="md:col-span-7 flex flex-col justify-end md:justify-center gap-4 pt-4 md:pt-0">
                {/* SONG TITLE + ARTIST + FAVOURITE (Heart) & ADD TO PLAYLIST (+) */}
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => navigateFromPlayer(`/musics/song/${encodeURIComponent(currentTrack.id)}`)}
                      className="text-lg sm:text-[22px] font-black text-white hover:underline truncate block leading-snug text-left w-full cursor-pointer"
                    >
                      {currentTrack.title}
                    </button>
                    {playerArtistsList.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (playerArtistsList.length === 1) {
                            navigateFromPlayer(
                              `/musics/artist/${encodeURIComponent(
                                playerArtistsList[0].id || playerArtistsList[0].name
                              )}`
                            );
                          } else {
                            setShowArtistsModal(true);
                          }
                        }}
                        className="text-xs sm:text-sm text-white/75 hover:text-[#1ed760] hover:underline truncate block mt-0.5 text-left max-w-full transition cursor-pointer"
                        title={
                          playerArtistsList.length === 1
                            ? `Open ${playerArtistsList[0].name}`
                            : 'View all artists'
                        }
                      >
                        {playerArtistsList.map((a) => a.name).join(', ')}
                      </button>
                    ) : (
                      currentTrack.primaryArtistsText && (
                        <p className="text-xs sm:text-sm text-white/75 truncate mt-0.5">
                          {currentTrack.primaryArtistsText}
                        </p>
                      )
                    )}
                  </div>

                  {/* Favorite Heart + Add to Playlist */}
                  <div className="flex items-center gap-3.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleFavorite(currentTrack)}
                      className={`p-1.5 transition active:scale-90 cursor-pointer ${
                        isFav ? 'text-rose-500' : 'text-white/85 hover:text-white'
                      }`}
                      title={isFav ? 'Remove from Favorites' : 'Add to Favorites'}
                    >
                      <Heart size={24} fill={isFav ? 'currentColor' : 'none'} strokeWidth={2.2} />
                    </button>

                    <button
                      type="button"
                      onClick={() => openPlaylistPicker(currentTrack)}
                      className={`p-1 transition active:scale-90 cursor-pointer ${
                        isFav ? 'text-[#1ed760]' : 'text-white/90 hover:text-white'
                      }`}
                      title="Add to Playlist"
                    >
                      {isFav ? <CheckCircle2 size={26} strokeWidth={2.2} /> : <PlusCircle size={26} strokeWidth={2} />}
                    </button>
                  </div>
                </div>

                {playbackError && (
                  <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-100 text-[11px] space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-300" />
                      <span className="leading-snug">{playbackError}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {twaBatteryRestricted && (
                        <button
                          type="button"
                          onClick={openBackgroundActivityModal}
                          className="px-2.5 py-1 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-[#0a0a0a] font-bold shrink-0 cursor-pointer"
                        >
                          Allow Background Permission
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setYoutubeMode(true)}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold shrink-0 cursor-pointer"
                      >
                        YouTube
                      </button>
                    </div>
                  </div>
                )}

                {!twaBatteryRestricted && isAndroidBrowser && !playbackError && (
                  <p className="flex items-start gap-1.5 text-[11px] leading-snug text-amber-300/85">
                    <AlertTriangle size={12} className="shrink-0 mt-0.5 text-amber-400/90" />
                    {isTwaInstalled ? (
                      <span>
                        App is already installed.{' '}
                        <a
                          href={buildOpenInTwaIntentUrl(pathname || '/musics')}
                          className="text-[#1ed760] hover:text-[#1fdf64] underline underline-offset-2 font-semibold cursor-pointer"
                        >
                          Open in app
                        </a>
                      </span>
                    ) : (
                      <span>
                        For better playback and lock screen playback,{' '}
                        <Link
                          href="/install-app"
                          onClick={() => setIsExpanded(false)}
                          className="text-[#1ed760] hover:text-[#1fdf64] underline underline-offset-2 font-semibold cursor-pointer"
                        >
                          install GS Music app
                        </Link>
                        .
                      </span>
                    )}
                  </p>
                )}

                {/* SLIM WHITE PROGRESS BAR + TIMESTAMPS */}
                <div className="space-y-1.5 pt-1" data-no-gesture="true">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(duration || 1, 1)}
                    step={0.25}
                    value={Math.min(currentTime, duration || 1)}
                    onChange={(e) => seekTo(Number(e.target.value))}
                    aria-label="Seek Track"
                    className="w-full h-1 rounded-full appearance-none cursor-pointer bg-white/25 accent-white"
                    style={{
                      background: `linear-gradient(to right, #ffffff ${progressPct}%, rgba(255,255,255,0.24) ${progressPct}%)`,
                    }}
                  />
                  <div className="flex justify-between text-[11px] font-medium text-white/65 tabular-nums">
                    <span>{formatDurationCompact(currentTime)}</span>
                    <span>{formatDurationCompact(duration)}</span>
                  </div>
                </div>

                {/* 5-BUTTON TRANSPORT CONTROLS */}
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={toggleShuffle}
                    className={`relative p-2 transition cursor-pointer ${
                      shuffle ? 'text-[#1ed760]' : 'text-white/80 hover:text-white'
                    }`}
                    title="Shuffle"
                  >
                    <Shuffle size={22} />
                    {shuffle && (
                      <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#1ed760]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={playPrevious}
                    className="p-2 text-white hover:scale-105 active:scale-95 transition cursor-pointer"
                    title="Previous Track"
                  >
                    <SkipBack size={30} fill="currentColor" />
                  </button>

                  <button
                    type="button"
                    onClick={togglePlayPause}
                    className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center shadow-[0_8px_28px_rgba(0,0,0,0.45)] hover:scale-105 active:scale-95 transition cursor-pointer"
                    title={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isBuffering ? (
                      <div className="w-6 h-6 border-[3px] border-black border-t-transparent rounded-full animate-spin" />
                    ) : isPlaying ? (
                      <Pause size={28} fill="currentColor" />
                    ) : (
                      <Play size={28} fill="currentColor" className="ml-1" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={playNext}
                    className="p-2 text-white hover:scale-105 active:scale-95 transition cursor-pointer"
                    title="Next Track"
                  >
                    <SkipForward size={30} fill="currentColor" />
                  </button>

                  {/* Sleep Timer */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowTimerMenu((t) => !t)}
                      className={`relative p-2 transition cursor-pointer ${
                        sleepTimerRemainingSec > 0 ? 'text-[#1ed760]' : 'text-white/80 hover:text-white'
                      }`}
                      title={
                        sleepTimerRemainingSec > 0
                          ? `Sleep Timer: ${Math.ceil(sleepTimerRemainingSec / 60)}m left`
                          : 'Sleep Timer'
                      }
                    >
                      <Timer size={22} />
                      {sleepTimerRemainingSec > 0 && (
                        <span className="absolute -top-1 -right-1 px-1 rounded-full bg-[#1ed760] text-black text-[8px] font-black leading-tight">
                          {Math.ceil(sleepTimerRemainingSec / 60)}m
                        </span>
                      )}
                    </button>

                    {showTimerMenu && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setShowTimerMenu(false)} />
                        <div className="absolute right-0 bottom-full mb-2 w-44 rounded-2xl bg-[#181818]/98 backdrop-blur-xl border border-white/15 shadow-2xl p-1.5 z-50 text-xs">
                          <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                            Sleep Timer
                          </p>
                          {[0, 5, 15, 30, 45, 60].map((mins) => (
                            <button
                              key={mins}
                              type="button"
                              onClick={() => {
                                setSleepTimer(mins);
                                setShowTimerMenu(false);
                              }}
                              className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-white/10 font-semibold text-white cursor-pointer"
                            >
                              <span>{mins === 0 ? 'Turn Off' : `${mins} Minutes`}</span>
                              {sleepTimerMinutes === mins && mins > 0 && (
                                <Check size={13} className="text-[#1ed760]" />
                              )}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* SECONDARY UTILITY ROW (Device/Volume + Mini-Player Style | Share | Queue) */}
                <div className="flex items-center justify-between pt-1 relative">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setShowVolumePopover((v) => !v)}
                        className="p-2 -ml-2 text-white/80 hover:text-white transition cursor-pointer"
                        title="Audio Output & Volume"
                      >
                        <MonitorSpeaker size={19} />
                      </button>

                      {showVolumePopover && (
                        <>
                          <div className="fixed inset-0 z-40" onClick={() => setShowVolumePopover(false)} />
                          <div className="absolute left-0 bottom-full mb-2 w-60 rounded-2xl bg-[#181818]/98 backdrop-blur-xl border border-white/15 shadow-2xl p-3.5 z-50 space-y-3" data-no-gesture="true">
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span>Playback Volume</span>
                              <button
                                type="button"
                                onClick={toggleMute}
                                className="text-gray-300 hover:text-white cursor-pointer"
                              >
                                {isMuted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
                              </button>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={1}
                              step={0.02}
                              value={isMuted ? 0 : volume}
                              onChange={(e) => setVolume(Number(e.target.value))}
                              className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-white/20 accent-[#1ed760]"
                            />
                            <p className="text-[10px] text-gray-400">
                              Stream: {effectiveSource.sourceLabel} ({settings.audioQuality})
                            </p>
                          </div>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        saveSettings({
                          miniPlayerMode: settings.miniPlayerMode === 'floating' ? 'bar' : 'floating',
                        })
                      }
                      className={`p-2 transition cursor-pointer ${
                        settings.miniPlayerMode === 'floating'
                          ? 'text-[#1ed760] hover:text-[#1fdf64]'
                          : 'text-white/80 hover:text-white'
                      }`}
                      title={
                        settings.miniPlayerMode === 'floating'
                          ? 'Mini-player: Floating Pill (click to switch to Bottom Dock)'
                          : 'Mini-player: Bottom Dock (click to switch to Floating Pill)'
                      }
                      aria-label={
                        settings.miniPlayerMode === 'floating'
                          ? 'Switch mini-player to bottom dock'
                          : 'Switch mini-player to floating pill'
                      }
                    >
                      {settings.miniPlayerMode === 'floating' ? (
                        <PictureInPicture2 size={19} />
                      ) : (
                        <PanelBottom size={19} />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={handleShareTrack}
                      className="p-2 text-white/80 hover:text-white transition cursor-pointer relative"
                      title="Share Track"
                    >
                      <Share2 size={19} />
                      {shareCopied && (
                        <span className="absolute -top-7 right-0 px-2 py-0.5 rounded bg-white text-black text-[10px] font-bold whitespace-nowrap shadow">
                          Copied!
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowQueueSheet(true)}
                      className="p-2 -mr-2 text-white/80 hover:text-white transition cursor-pointer"
                      title={`Open Queue (${queue.length})`}
                    >
                      <ListMusic size={20} />
                    </button>
                  </div>
                </div>

                {/* Desktop Lyrics Preview header card inside right column */}
                <div
                  onClick={() => setIsLyricsFullscreen(true)}
                  className="hidden md:flex items-center justify-between rounded-2xl px-4 py-3.5 bg-white/[0.12] hover:bg-white/[0.18] backdrop-blur-md border border-white/15 cursor-pointer transition"
                >
                  <span className="text-sm font-extrabold text-white">Lyrics preview</span>
                  <span className="px-3 py-1 rounded-full bg-white/15 text-[11px] font-bold uppercase tracking-wider text-white">
                    Expand
                  </span>
                </div>
              </div>
            </div>

            {/* MOBILE LYRICS PREVIEW (Loaded immediately with song playback; tapping expands fullscreen ?lyrics_fullsc=true) */}
            <section
              className="md:hidden mt-4 mb-6 p-4 rounded-2xl border border-white/15 space-y-3 backdrop-blur-md shadow-xl shrink-0"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.13)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-extrabold text-white tracking-tight">
                  Lyrics preview
                </span>
                <button
                  type="button"
                  onClick={() => setIsLyricsFullscreen(true)}
                  className="w-8 h-8 rounded-full bg-black/25 hover:bg-black/40 text-white flex items-center justify-center cursor-pointer transition"
                  title="Expand Fullscreen Lyrics"
                  aria-label="Expand Fullscreen Lyrics"
                >
                  <Languages size={16} />
                </button>
              </div>

              <div
                onClick={() => setIsLyricsFullscreen(true)}
                className="space-y-2 pt-2 border-t border-white/10 cursor-pointer"
              >
                {lyricsLoading ? (
                  <div className="space-y-2 py-2">
                    <div className="h-3.5 w-3/4 rounded bg-white/20 animate-pulse" />
                    <div className="h-3.5 w-2/3 rounded bg-white/15 animate-pulse" />
                  </div>
                ) : previewLyricsSnippet.length > 0 ? (
                  <div className="h-[164px] overflow-hidden space-y-2">
                    {previewLyricsSnippet.map((line, i) => (
                      <p
                        key={`${line.timeSec}-${i}`}
                        className={`text-sm font-bold leading-snug ${
                          i === 0 ? 'text-white' : 'text-white/75'
                        }`}
                      >
                        {line.text}
                      </p>
                    ))}
                  </div>
                ) : (
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 py-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <p className="text-xs text-white/75 font-medium">
                      {lyricsError ? 'Failed to load lyrics.' : 'No lyrics found for this song.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setLyricsRetryNonce((n) => n + 1)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/20 hover:bg-white/30 text-xs font-extrabold text-white transition cursor-pointer"
                    >
                      <RefreshCw size={12} />
                      <span>Load Again</span>
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* CREDITS, METADATA & SONG DETAILS (Below Lyrics Preview) */}
            {(() => {
              const metaSong = trackDetailMeta?.id === currentTrack.id ? trackDetailMeta : currentTrack;
              const playCountNum = Number(metaSong?.playCount || 0);
              const totalDur = Number(metaSong?.durationSec || duration || 0);
              const metaLang = metaSong?.language || currentTrack?.language || '';
              const metaYear = metaSong?.releaseDate || metaSong?.year || '';
              const metaAlbum = metaSong?.albumName || currentTrack?.albumName || '';
              const metaAlbumId = metaSong?.albumId || currentTrack?.albumId || '';
              const metaLabel = metaSong?.label || metaSong?.copyright || '';
              return (
                <section className="mt-4 mb-6 rounded-2xl border border-white/15 bg-white/[0.10] backdrop-blur-md p-3.5 sm:p-5 space-y-4 shadow-xl shrink-0 w-full max-w-full min-w-0 overflow-hidden">
                  <div className="flex items-start sm:items-center justify-between gap-2.5 border-b border-white/10 pb-3 min-w-0">
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm sm:text-[15px] font-extrabold text-white tracking-tight truncate">
                        Credits &amp; Song Details
                      </h4>
                      <p className="text-[11px] text-white/65 truncate w-full">
                        {currentTrack.title}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateFromPlayer(`/musics/song/${encodeURIComponent(currentTrack.id)}`)}
                      className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#1ed760] hover:underline cursor-pointer shrink-0 whitespace-nowrap pt-0.5 sm:pt-0"
                    >
                      <span>Open Details</span>
                      <ChevronRight size={13} />
                    </button>
                  </div>

                  {/* Credits: Performing Artists */}
                  {playerArtistsList.length > 0 && (
                    <div className="space-y-2 min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">
                        Credits
                      </p>
                      <div className="flex flex-wrap gap-1.5 sm:gap-2 min-w-0">
                        {playerArtistsList.map((art, aIdx) => (
                          <button
                            key={`credit-art-${art.id || art.name}-${aIdx}`}
                            type="button"
                            onClick={() =>
                              navigateFromPlayer(
                                `/musics/artist/${encodeURIComponent(art.id || art.name)}`
                              )
                            }
                            className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 py-1.5 rounded-lg bg-black/25 hover:bg-black/45 border border-white/10 text-[11px] sm:text-xs font-semibold text-white hover:text-[#1ed760] transition cursor-pointer max-w-full min-w-0"
                          >
                            <span className="w-4 h-4 sm:w-5 sm:h-5 rounded-full overflow-hidden bg-white/10 flex items-center justify-center shrink-0">
                              {art.image ? (
                                <img src={art.image} alt={art.name} className="w-full h-full object-cover" />
                              ) : (
                                <User size={11} className="text-white/70" />
                              )}
                            </span>
                            <span className="truncate">{art.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Metadata Grid */}
                  <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 sm:gap-x-4 gap-y-3 pt-1 text-xs min-w-0">
                    {metaAlbum && (
                      <div className="space-y-0.5 min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-white/55">
                          Album
                        </dt>
                        <dd className="font-semibold text-white truncate">
                          {metaAlbumId ? (
                            <button
                              type="button"
                              onClick={() =>
                                navigateFromPlayer(`/musics/album/${encodeURIComponent(metaAlbumId)}`)
                              }
                              className="hover:text-[#1ed760] hover:underline truncate text-left w-full block cursor-pointer"
                            >
                              {metaAlbum}
                            </button>
                          ) : (
                            metaAlbum
                          )}
                        </dd>
                      </div>
                    )}

                    {playCountNum > 0 && (
                      <div className="space-y-0.5 min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-white/55">
                          Total Plays
                        </dt>
                        <dd className="font-bold text-[#1ed760] truncate">
                          {formatCompactCount(playCountNum)} plays
                        </dd>
                      </div>
                    )}

                    {totalDur > 0 && (
                      <div className="space-y-0.5 min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-white/55">
                          Duration
                        </dt>
                        <dd className="font-semibold text-white truncate">
                          {formatDurationCompact(totalDur)}
                        </dd>
                      </div>
                    )}

                    {metaLang && (
                      <div className="space-y-0.5 min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-white/55">
                          Language
                        </dt>
                        <dd className="font-semibold text-white capitalize truncate">{metaLang}</dd>
                      </div>
                    )}

                    {metaYear && (
                      <div className="space-y-0.5 min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-white/55">
                          Released
                        </dt>
                        <dd className="font-semibold text-white truncate">{metaYear}</dd>
                      </div>
                    )}

                    <div className="space-y-0.5 min-w-0">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-white/55">
                        Stream Source
                      </dt>
                      <dd className="font-semibold text-white truncate">
                        {effectiveSource?.sourceLabel || 'Audio Stream'}
                      </dd>
                    </div>
                  </dl>

                  {metaLabel && (
                    <p className="text-[11px] text-white/60 pt-2 border-t border-white/10 break-words">
                      {metaLabel}
                    </p>
                  )}
                </section>
              );
            })()}
          </div>

          {/* QUEUE SHEET OVERLAY */}
          {showQueueSheet && (
            <div
              className="fixed inset-0 z-[125] bg-black/75 backdrop-blur-md flex flex-col justify-end sm:justify-center sm:p-6"
              onClick={() => setShowQueueSheet(false)}
              data-no-gesture="true"
            >
              <div
                className="w-full max-w-xl mx-auto bg-[#161616] rounded-t-3xl sm:rounded-3xl border border-white/15 p-5 max-h-[80vh] flex flex-col shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between pb-3 border-b border-white/10">
                  <div>
                    <h4 className="text-sm font-extrabold flex items-center gap-2">
                      <ListMusic size={16} className="text-[#1ed760]" />
                      Up Next Queue ({queue.length})
                    </h4>
                    <p className="text-[10px] text-neutral-400 mt-0.5">
                      Drag to reorder
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        clearQueue();
                        setShowQueueSheet(false);
                      }}
                      className="text-xs text-rose-400 hover:text-rose-300 font-bold cursor-pointer"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowQueueSheet(false)}
                      className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 cursor-pointer"
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>
                <div
                  ref={queueScrollRef}
                  className="relative flex-1 overflow-y-auto no-scrollbar divide-y divide-white/5 mt-2 select-none"
                >
                  {(() => {
                    const seenKeys = new Map();
                    return queue.map((track, idx) => {
                      const active = idx === queueIndex;
                      const occ = (seenKeys.get(track.id) || 0) + 1;
                      seenKeys.set(track.id, occ);
                      const rowKey = `${track.id || 't'}-occ-${occ}`;
                      const isDragging = draggingQueueKey === rowKey;
                      const showPreQueueLabel = queueIndex > 0 && idx === 0;
                      const showNowPlayingLabel = queueIndex > 0 && idx === queueIndex;
                      const showUpNextLabel = idx === queueIndex + 1;
                      return (
                        <React.Fragment key={rowKey}>
                          {showPreQueueLabel && (
                            <div className="pt-1 pb-1.5 px-2 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                              Pre-Queue (Recently Listened)
                            </div>
                          )}
                          {showNowPlayingLabel && (
                            <div className="pt-3 pb-1.5 px-2 text-[10px] font-bold uppercase tracking-wider text-[#1ed760]">
                              Now Playing
                            </div>
                          )}
                          {showUpNextLabel && (
                            <div className="pt-3 pb-1.5 px-2 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                              Up Next
                            </div>
                          )}
                          <div
                            ref={(el) => {
                              queueRowRefs.current[idx] = el;
                            }}
                            style={
                              isDragging
                                ? { transform: `translate3d(0, ${dragTranslateY}px, 0)` }
                                : undefined
                            }
                            className={`flex items-center justify-between gap-2.5 py-2.5 px-2 rounded-xl ${
                              isDragging
                                ? 'relative z-30 bg-[#1c2822] border border-[#1ed760] shadow-[0_14px_34px_rgba(0,0,0,0.7)] scale-[1.01] transition-shadow'
                                : active
                                  ? 'bg-white/10 transition-transform duration-150'
                                  : 'hover:bg-white/5 transition-transform duration-150'
                            }`}
                          >
                            <button
                              type="button"
                              onPointerDown={(e) => startQueueRowDrag(e, idx, rowKey)}
                              onPointerMove={moveQueueRowDrag}
                              onPointerUp={endQueueRowDrag}
                              onPointerCancel={endQueueRowDrag}
                              className="p-1.5 -ml-1 rounded-lg text-neutral-400 hover:text-white cursor-grab active:cursor-grabbing touch-none shrink-0"
                              title="Drag to reorder"
                              aria-label={`Reorder ${track.title}`}
                            >
                              <GripHorizontal size={15} className="rotate-90" />
                            </button>

                            <button
                              type="button"
                              onClick={() => playSong(track, queue)}
                              className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              {active && (
                                <Radio size={14} className="text-[#1ed760] shrink-0 animate-pulse" />
                              )}
                              <img
                                src={track.image || '/logo.png'}
                                alt={track.title}
                                className="w-10 h-10 rounded-lg object-cover shrink-0 bg-black/40"
                              />
                              <div className="min-w-0 flex-1">
                                <p className={`text-xs font-bold truncate ${active ? 'text-[#1ed760]' : 'text-white'}`}>
                                  {track.title}
                                </p>
                                <p className="text-[11px] text-gray-400 truncate">
                                  {track.primaryArtistsText}
                                </p>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => removeFromQueue(idx)}
                              className="p-1.5 rounded-lg text-gray-500 hover:text-rose-400 hover:bg-white/5 cursor-pointer"
                              title="Remove from queue"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </React.Fragment>
                      );
                    });
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* PLAYBACK SPEED MODAL (0.25x - 10x, saved in cache) */}
          {showSpeedModal && (
            <div
              className="fixed inset-0 z-[125] bg-black/75 backdrop-blur-md flex flex-col justify-end sm:justify-center sm:p-6"
              onClick={() => setShowSpeedModal(false)}
              data-no-gesture="true"
            >
              <div
                className="w-full max-w-md mx-auto bg-[#161616] rounded-t-3xl sm:rounded-3xl border border-white/15 p-5 sm:p-6 shadow-2xl space-y-5"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between pb-3 border-b border-white/10">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-lg bg-[#1ed760]/15 text-[#1ed760] flex items-center justify-center shrink-0">
                      <Gauge size={16} />
                    </span>
                    <div>
                      <h4 className="text-sm font-extrabold text-white">Playback Speed</h4>
                      <p className="text-[11px] text-neutral-400">Saved for next songs and sessions</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSpeedModal(false)}
                    className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-white cursor-pointer"
                    aria-label="Close playback speed modal"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Current Speed + Fine Controls */}
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setPlaybackRate(Math.max(0.25, playbackRate - 0.25))}
                    disabled={playbackRate <= 0.25}
                    className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white disabled:opacity-40 transition cursor-pointer"
                  >
                    -0.25x
                  </button>
                  <div className="text-center">
                    <span className="text-3xl font-black tracking-tight text-[#1ed760]">
                      {playbackRate}x
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPlaybackRate(Math.min(10, playbackRate + 0.25))}
                    disabled={playbackRate >= 10}
                    className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white disabled:opacity-40 transition cursor-pointer"
                  >
                    +0.25x
                  </button>
                </div>

                {/* Slider 0.25x to 10x */}
                <div className="space-y-1.5">
                  <input
                    type="range"
                    min={0.25}
                    max={10}
                    step={0.25}
                    value={playbackRate}
                    onChange={(e) => setPlaybackRate(Number(e.target.value))}
                    className="w-full accent-[#1ed760] cursor-pointer h-1.5"
                    aria-label="Playback speed slider"
                  />
                  <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400">
                    <span>0.25x</span>
                    <span>1x</span>
                    <span>5x</span>
                    <span>10x</span>
                  </div>
                </div>

                {/* Quick Presets up to 10x */}
                <div className="grid grid-cols-5 gap-2">
                  {[0.5, 0.75, 1, 1.25, 1.5, 2, 3, 5, 8, 10].map((preset) => {
                    const active = Math.abs(playbackRate - preset) < 0.001;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPlaybackRate(preset)}
                        className={`py-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-[#1ed760] text-black border-[#1ed760]'
                            : 'bg-white/5 hover:bg-white/10 text-neutral-200 border-white/10'
                        }`}
                      >
                        {preset}x
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setPlaybackRate(1)}
                    className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white transition cursor-pointer"
                  >
                    Reset (1x)
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSpeedModal(false)}
                    className="px-5 py-2 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-bold transition cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ALL ARTISTS MODAL (When track has more than 1 artist) */}
          {showArtistsModal && playerArtistsList.length > 1 && (
            <div
              className="fixed inset-0 z-[125] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
              onClick={() => setShowArtistsModal(false)}
              data-no-gesture="true"
            >
              <div
                className="w-full sm:max-w-md bg-[#181818] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden text-white max-h-[80dvh] flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-black text-white">Artists</h3>
                    <p className="text-[11px] text-neutral-400 truncate max-w-[260px]">
                      {currentTrack.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowArtistsModal(false)}
                    className="p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                    aria-label="Close Artists Modal"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="p-3 overflow-y-auto no-scrollbar divide-y divide-white/[0.06]">
                  {playerArtistsList.map((artist, idx) => (
                    <button
                      key={`player-art-${artist.id || artist.name}-${idx}`}
                      type="button"
                      onClick={() =>
                        navigateFromPlayer(
                          `/musics/artist/${encodeURIComponent(artist.id || artist.name)}`
                        )
                      }
                      className="w-full flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-white/[0.07] transition group text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-full overflow-hidden bg-[#242424] border border-white/10 flex items-center justify-center shrink-0">
                          {artist.image ? (
                            <img
                              src={artist.image}
                              alt={artist.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User size={18} className="text-neutral-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white group-hover:text-[#1ed760] transition truncate">
                            {artist.name}
                          </p>
                          <p className="text-[11px] text-neutral-400">View Artist Profile</p>
                        </div>
                      </div>
                      <ChevronRight
                        size={16}
                        className="text-neutral-500 group-hover:text-[#1ed760] shrink-0"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================
          PERSISTENT MINI-PLAYER (Compact Bottom Dock Bar or Movable Floating Pill)
      ======================================================================== */}
      {currentTrack && !isExpanded && !isLyricsFullscreen && !isImmersiveVideo && (
        settings.miniPlayerMode === 'floating' ? (
          <>
          {/* Bottom vignette fading in while dragging the floating pill */}
          <div
            aria-hidden="true"
            className={`fixed inset-x-0 bottom-0 h-44 z-[93] pointer-events-none transition-opacity duration-200 ${
              isFloatingDragging ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              background: isOverFloatingClose
                ? 'linear-gradient(to top, rgba(24, 6, 10, 0.94) 0%, rgba(18, 6, 8, 0.62) 48%, rgba(0, 0, 0, 0) 100%)'
                : 'linear-gradient(to top, rgba(0, 0, 0, 0.9) 0%, rgba(0, 0, 0, 0.55) 48%, rgba(0, 0, 0, 0) 100%)',
            }}
          />

          {/* Bottom-center Delete/Close Drop Zone shown while dragging the floating pill */}
          <div
            aria-hidden={!isFloatingDragging}
            className={`fixed left-1/2 -translate-x-1/2 bottom-7 z-[94] pointer-events-none flex flex-col items-center gap-1.5 transition-all duration-200 ${
              isFloatingDragging
                ? 'opacity-100 translate-y-0 scale-100'
                : 'opacity-0 translate-y-6 scale-90'
            }`}
          >
            <div
              className={`w-14 h-14 rounded-full border-2 flex items-center justify-center backdrop-blur-xl shadow-2xl transition-all duration-150 ${
                isOverFloatingClose
                  ? 'bg-rose-500 border-rose-200 text-white scale-110'
                  : 'bg-[#161616]/90 border-white/35 text-neutral-200'
              }`}
            >
              <Trash2 size={22} />
            </div>
            <span
              className={`text-[10px] font-bold uppercase tracking-[0.12em] transition-colors ${
                isOverFloatingClose ? 'text-rose-300' : 'text-neutral-300'
              }`}
            >
              {isOverFloatingClose ? 'Release to close' : 'Close'}
            </span>
          </div>

          <div
            role="button"
            tabIndex={0}
            aria-label={`Now playing ${currentTrack.title}. Tap to open player or drag to dock left or right, or drop at bottom to close.`}
            onPointerDown={handleFloatingPointerDown}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setIsExpanded(true);
              }
            }}
            style={{
              left: `${floatingPos.x}px`,
              top: `${floatingPos.y}px`,
              width: `${FLOATING_PILL_W}px`,
              height: `${FLOATING_PILL_H}px`,
              transition: isFloatingDragging
                ? 'transform 120ms ease, opacity 120ms ease'
                : 'left 280ms cubic-bezier(0.22, 1, 0.36, 1), top 280ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms ease',
              transform: isOverFloatingClose
                ? 'scale(0.88)'
                : isFloatingDragging
                  ? 'scale(1.04)'
                  : 'scale(1)',
              opacity: isOverFloatingClose ? 0.72 : 1,
            }}
            className="fixed z-[95] rounded-full bg-[#141414]/95 backdrop-blur-2xl shadow-[0_12px_32px_rgba(0,0,0,0.65)] text-white select-none touch-none cursor-grab active:cursor-grabbing flex items-center gap-2 pl-2 pr-2.5"
          >
            {/* Song Timeline Perimeter Progress Border */}
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
              viewBox={`0 0 ${FLOATING_PILL_W} ${FLOATING_PILL_H}`}
            >
              <rect
                x="1.5"
                y="1.5"
                width={FLOATING_PILL_W - 3}
                height={FLOATING_PILL_H - 3}
                rx={(FLOATING_PILL_H - 3) / 2}
                ry={(FLOATING_PILL_H - 3) / 2}
                fill="none"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="2.5"
              />
              <rect
                x="1.5"
                y="1.5"
                width={FLOATING_PILL_W - 3}
                height={FLOATING_PILL_H - 3}
                rx={(FLOATING_PILL_H - 3) / 2}
                ry={(FLOATING_PILL_H - 3) / 2}
                fill="none"
                stroke="#1ed760"
                strokeWidth="2.5"
                strokeLinecap="round"
                pathLength="100"
                strokeDasharray="100"
                strokeDashoffset={Math.max(0, 100 - Math.min(100, Math.max(0, progressPct)))}
                style={{ transition: 'stroke-dashoffset 180ms linear' }}
              />
            </svg>

            <div className="relative w-9 h-9 rounded-full overflow-hidden shrink-0 bg-black/60 pointer-events-none">
              <img
                src={currentTrack.image || '/logo.png'}
                alt={currentTrack.title}
                draggable={false}
                className="w-full h-full object-cover"
              />
            </div>

            <p className="relative min-w-0 flex-1 text-xs font-extrabold tracking-tight text-white truncate pointer-events-none">
              {currentTrack.title}
            </p>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePlayPause();
              }}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="relative w-7 h-7 rounded-full bg-white hover:bg-neutral-200 text-[#0a0a0a] flex items-center justify-center shrink-0 cursor-pointer transition"
            >
              {isPlaying ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" className="ml-0.5" />}
            </button>
          </div>
          </>
        ) : (
          <div
            className="fixed left-0 right-0 bottom-0 z-[48] backdrop-blur-2xl border-t border-white/15 shadow-[0_-10px_35px_rgba(0,0,0,0.75)] text-white transition-colors duration-500"
            style={{ backgroundColor: palette.topColor }}
          >
            <div
              ref={dockTimelineRef}
              role="slider"
              aria-label="Seek timeline"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration || 0)}
              aria-valuenow={Math.round(currentTime || 0)}
              tabIndex={0}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.stopPropagation();
                dockTimelineDragRef.current = { active: true, pointerId: e.pointerId };
                setIsDockTimelineScrubbing(true);
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {}
                seekDockTimelineAtClientX(e.currentTarget, e.clientX);
              }}
              onPointerMove={(e) => {
                if (!dockTimelineDragRef.current.active) return;
                if (
                  dockTimelineDragRef.current.pointerId != null &&
                  e.pointerId !== dockTimelineDragRef.current.pointerId
                ) {
                  return;
                }
                e.stopPropagation();
                seekDockTimelineAtClientX(e.currentTarget, e.clientX);
              }}
              onPointerUp={(e) => {
                if (!dockTimelineDragRef.current.active) return;
                e.stopPropagation();
                seekDockTimelineAtClientX(e.currentTarget, e.clientX);
                dockTimelineDragRef.current = { active: false, pointerId: null };
                dockJustSeekedAtRef.current = Date.now();
                setIsDockTimelineScrubbing(false);
                try {
                  if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                } catch {}
              }}
              onPointerCancel={(e) => {
                if (!dockTimelineDragRef.current.active) return;
                dockTimelineDragRef.current = { active: false, pointerId: null };
                dockJustSeekedAtRef.current = Date.now();
                setIsDockTimelineScrubbing(false);
              }}
              onLostPointerCapture={() => {
                if (!dockTimelineDragRef.current.active) return;
                dockTimelineDragRef.current = { active: false, pointerId: null };
                setIsDockTimelineScrubbing(false);
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (Date.now() - dockJustSeekedAtRef.current < 250) return;
                seekDockTimelineAtClientX(e.currentTarget, e.clientX);
              }}
              className="h-1 md:h-[3px] w-full bg-white/15 cursor-pointer group touch-none select-none"
              title="Click, drag, or scroll to seek"
            >
              <div
                className={`h-full bg-white transition-all ${
                  isDockTimelineScrubbing ? 'h-1.5' : 'group-hover:h-1.5'
                }`}
                style={{
                  width: `${progressPct}%`,
                  ...(isDockTimelineScrubbing ? { transitionProperty: 'height' } : {}),
                }}
              />
            </div>

            <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 md:py-1 flex items-center justify-between gap-2 sm:gap-3">
              {/* Clickable Artwork + Title opens player */}
              <div
                onClick={() => setIsExpanded(true)}
                className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 cursor-pointer group"
              >
                <div className="relative w-9 h-9 md:w-8 md:h-8 rounded-lg overflow-hidden bg-black/30 shrink-0 border border-white/15">
                  {currentTrack.image ? (
                    <img
                      src={currentTrack.image}
                      alt={currentTrack.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <Disc3 size={16} className="m-auto mt-2 md:mt-2 text-white/70" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-extrabold text-white truncate md:leading-tight">
                      {currentTrack.title}
                    </p>
                    {effectiveSource.isPreview && (
                      <span className="px-1.5 py-0.2 rounded bg-amber-400 text-black text-[8px] font-black uppercase shrink-0">
                        Preview
                      </span>
                    )}
                  </div>
                  <p className={`text-[10px] truncate md:leading-tight ${playbackError ? 'text-amber-300 font-semibold' : 'text-white/70'}`}>
                    {playbackError || currentTrack.primaryArtistsText}
                  </p>
                </div>
              </div>

              {/* Center Playback Controls (Prev + Play/Pause + Next always visible on mobile & desktop) */}
              <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={toggleShuffle}
                  className={`hidden md:inline-flex p-1 rounded-full cursor-pointer ${
                    shuffle ? 'text-[#1ed760]' : 'text-white/70 hover:text-white'
                  }`}
                  title="Shuffle"
                >
                  <Shuffle size={14} />
                </button>
                <button
                  type="button"
                  onClick={playPrevious}
                  className="p-1 rounded-full text-white/90 hover:text-white hover:bg-white/10 cursor-pointer"
                  title="Previous Track"
                >
                  <SkipBack size={15} fill="currentColor" />
                </button>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="w-8 h-8 md:w-7 md:h-7 rounded-full bg-white text-black flex items-center justify-center shadow transition active:scale-95 cursor-pointer"
                  title={isPlaying ? 'Pause' : 'Play'}
                >
                  {isBuffering ? (
                    <div className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  ) : isPlaying ? (
                    <Pause size={14} fill="currentColor" />
                  ) : (
                    <Play size={14} fill="currentColor" className="ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={playNext}
                  className="p-1 rounded-full text-white/90 hover:text-white hover:bg-white/10 cursor-pointer"
                  title="Next Track"
                >
                  <SkipForward size={15} fill="currentColor" />
                </button>
                <button
                  type="button"
                  onClick={cycleRepeat}
                  className={`hidden md:inline-flex p-1 rounded-full cursor-pointer ${
                    repeatMode !== 'off' ? 'text-[#1ed760]' : 'text-white/70 hover:text-white'
                  }`}
                  title="Repeat"
                >
                  {repeatMode === 'one' ? <Repeat1 size={14} /> : <Repeat size={14} />}
                </button>
              </div>

              {/* Right Utility Buttons (Time, Close) */}
              <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                <span className="hidden lg:inline text-[11px] font-mono text-white/70 mr-1">
                  {formatDurationCompact(currentTime)} / {formatDurationCompact(duration)}
                </span>
                <button
                  type="button"
                  onClick={clearQueue}
                  className="p-1.5 md:p-1 rounded-full text-white/70 hover:text-rose-300 cursor-pointer"
                  title="Close Mini-Player"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
          </div>
        )
      )}
    </>
  );
}
