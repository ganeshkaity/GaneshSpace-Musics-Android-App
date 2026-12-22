"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Download,
  ImagePlus,
  Link2,
  Loader2,
  MoreHorizontal,
  Share2,
  X,
} from 'lucide-react';
import { resolveCoverColor } from '../../hooks/music/useDominantColor';
import { formatDurationCompact } from '../../lib/music/matchers';
import { DEFAULT_BACKEND_ORIGIN, isCapacitorAndroid } from '../../lib/native/capacitorApiShim';
import { NativeMusicPlayer } from '../../lib/native/nativeMusicPlayer';

const APP_TARGET_PACKAGES = {
  whatsapp: 'com.whatsapp',
  instagram: 'com.instagram.android',
  facebook: 'com.facebook.katana',
};

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to encode image.'));
    reader.readAsDataURL(blob);
  });
}

const ALL_STYLES = [
  { id: 'tracklist', label: 'Card' },
  { id: 'poster', label: 'Poster' },
  { id: 'editorial', label: 'Paper' },
];

const RATIOS = [
  { id: '9:16', label: '9:16', width: 1080, height: 1920 },
  { id: '1:1', label: '1:1', width: 1080, height: 1080 },
  { id: '16:9', label: '16:9', width: 1280, height: 720 },
];

// Exactly 5 preset colors (+ custom color picker + custom image upload)
const BG_PRESETS = [
  { id: 'auto', label: 'Auto', color: null },
  { id: 'sky', label: 'Sky', color: '#b8d8f8' },
  { id: 'slate', label: 'Slate', color: '#3b4c5e' },
  { id: 'forest', label: 'Forest', color: '#143322' },
  { id: 'black', label: 'Black', color: '#0a0a0a' },
];

function WhatsAppIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.01c-.24.68-1.41 1.3-1.95 1.38-.5.07-1.13.1-1.82-.12-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.37-.14-.19-1.18-1.57-1.18-2.99 0-1.42.75-2.12 1.01-2.41.27-.29.58-.36.77-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.82 2.01.89 2.15.07.15.12.32.02.51-.1.19-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.75 1.24 1.62 2.01 1.11.99 2.05 1.3 2.34 1.44.29.15.46.12.63-.07.17-.19.73-.85.92-1.14.19-.29.39-.24.65-.15.27.1 1.69.8 1.98.94.29.15.48.22.55.34.07.12.07.7-.17 1.38z" />
    </svg>
  );
}

function InstagramIcon({ size = 21 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function FacebookIcon({ size = 21 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13.8 21v-8.1h2.7l.4-3.1h-3.1V7.8c0-.9.3-1.5 1.6-1.5h1.6V3.5c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1v2.3H7.9v3.1h2.7V21h3.2z" />
    </svg>
  );
}

function SmsIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20 3H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3.5L12 22l4.5-3H20a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-3 9.5H7v-1.8h10v1.8zm0-3.7H7V7h10v1.8z" />
    </svg>
  );
}

function parseHexToRgb(hex) {
  const clean = String(hex || '').replace('#', '').trim();
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  if (clean.length === 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }
  return { r: 20, g: 20, b: 20 };
}

function parseRgbString(str) {
  const match = String(str || '').match(/rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)/i);
  if (match) {
    return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]) };
  }
  if (String(str || '').startsWith('#')) return parseHexToRgb(str);
  return { r: 30, g: 40, b: 48 };
}

function isLightColor(colorStr) {
  const { r, g, b } = parseRgbString(colorStr);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.56;
}

function darkenRgb({ r, g, b }, factor = 0.45) {
  return `rgb(${Math.round(r * factor)}, ${Math.round(g * factor)}, ${Math.round(b * factor)})`;
}

function slugify(text) {
  return (
    String(text || 'gs-music')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 48) || 'gs-music'
  );
}

function loadImageCors(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const loadSrc = (resolvedSrc, revokeOnDone = false) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (revokeOnDone) {
          try {
            URL.revokeObjectURL(resolvedSrc);
          } catch {}
        }
        resolve(img);
      };
      img.onerror = () => {
        if (revokeOnDone) {
          try {
            URL.revokeObjectURL(resolvedSrc);
          } catch {}
        }
        resolve(null);
      };
      img.src = resolvedSrc;
    };

    if (typeof src === 'string' && src.startsWith('/api/') && typeof window !== 'undefined') {
      fetch(src)
        .then((r) => (r.ok ? r.blob() : null))
        .then((blob) => {
          if (blob) {
            loadSrc(URL.createObjectURL(blob), true);
          } else {
            resolve(null);
          }
        })
        .catch(() => resolve(null));
      return;
    }

    loadSrc(src, false);
  });
}

function toProxiedArtworkUrl(url) {
  if (!url) return '';
  if (url.startsWith('/') || url.startsWith('data:') || url.startsWith('blob:')) return url;
  return `/api/music/artwork-proxy?url=${encodeURIComponent(url)}`;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCoverImage(ctx, img, x, y, w, h, r = 0) {
  ctx.save();
  if (r > 0) {
    drawRoundedRect(ctx, x, y, w, h, r);
    ctx.clip();
  }
  if (!img) {
    ctx.fillStyle = '#222222';
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    return;
  }
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

function truncateText(ctx, text, maxWidth) {
  const clean = String(text || '');
  if (!clean) return '';
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let cut = clean;
  while (cut.length > 1 && ctx.measureText(`${cut}...`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut.trimEnd()}...`;
}

function drawScribbleLine(ctx, x, y, width, amp, color, lw) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  const steps = Math.max(5, Math.floor(width / 18));
  for (let i = 1; i <= steps; i++) {
    const px = x + (width * i) / steps;
    const py = y + Math.sin(i * 1.9 + x * 0.1) * amp;
    const cx = x + (width * (i - 0.5)) / steps;
    const cy = y - Math.cos(i * 2.2 + y * 0.1) * amp * 1.45;
    ctx.quadraticCurveTo(cx, cy, px, py);
  }
  ctx.stroke();
  ctx.restore();
}

function drawStarburst(ctx, cx, cy, r, color, lw) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(a) * r, cy - Math.sin(a) * r);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHandHeart(ctx, cx, cy, s, color, lw) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.55);
  ctx.bezierCurveTo(cx - s * 1.0, cy - s * 0.05, cx - s * 0.8, cy - s * 0.85, cx, cy - s * 0.25);
  ctx.bezierCurveTo(cx + s * 0.78, cy - s * 0.9, cx + s * 1.05, cy - s * 0.02, cx, cy + s * 0.55);
  ctx.stroke();
  ctx.restore();
}

function drawSparkle(ctx, cx, cy, r, color, lw) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + r * 0.14, cy - r * 0.14, cx + r, cy);
  ctx.quadraticCurveTo(cx + r * 0.14, cy + r * 0.14, cx, cy + r);
  ctx.quadraticCurveTo(cx - r * 0.14, cy + r * 0.14, cx - r, cy);
  ctx.quadraticCurveTo(cx - r * 0.14, cy - r * 0.14, cx, cy - r);
  ctx.stroke();
  ctx.restore();
}

function drawPaperBackground(ctx, W, H) {
  const unit = Math.min(W, H);
  const lw = Math.max(2, Math.round(unit * 0.0028));

  ctx.fillStyle = '#f8f7f2';
  ctx.fillRect(0, 0, W, H);

  // Ruled light-blue notebook lines
  const lineStep = Math.round(unit * 0.068);
  ctx.strokeStyle = 'rgba(130, 175, 220, 0.34)';
  ctx.lineWidth = Math.max(1.5, Math.round(unit * 0.0018));
  for (let y = lineStep; y < H; y += lineStep) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Helper for tilted lined note scrap
  const drawNoteScrap = (tx, ty, w, h, rot, fn) => {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(rot);
    ctx.shadowColor = 'rgba(0,0,0,0.08)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, -w / 2, -h / 2, w, h, 14);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.clip();
    ctx.strokeStyle = 'rgba(155, 165, 180, 0.25)';
    ctx.lineWidth = Math.max(1, unit * 0.0014);
    for (let ly = -h / 2 + lineStep * 0.65; ly < h / 2; ly += lineStep * 0.65) {
      ctx.beginPath();
      ctx.moveTo(-w / 2, ly);
      ctx.lineTo(w / 2, ly);
      ctx.stroke();
    }
    if (fn) fn(w, h);
    ctx.restore();
  };

  // Top-right note scrap with magenta/pink handwritten scribbles + starburst
  drawNoteScrap(W * 0.86, H * 0.04, W * 0.62, H * 0.16, 0.11, (w, h) => {
    const pink = '#b84f86';
    drawScribbleLine(ctx, -w * 0.34, -h * 0.04, w * 0.56, unit * 0.014, pink, lw);
    drawStarburst(ctx, w * 0.06, h * 0.22, unit * 0.026, pink, lw);
    drawScribbleLine(ctx, -w * 0.22, h * 0.24, w * 0.18, unit * 0.008, '#d474a5', lw * 0.85);
    ctx.strokeStyle = 'rgba(184, 79, 134, 0.35)';
    ctx.beginPath();
    ctx.moveTo(w * 0.16, -h * 0.45);
    ctx.lineTo(w * 0.16, h * 0.45);
    ctx.stroke();
  });

  // Top-left note scrap with dark ink sparkles & handwritten line
  drawNoteScrap(W * 0.02, H * 0.22, W * 0.24, H * 0.24, -0.17, (w, h) => {
    drawSparkle(ctx, w * 0.18, -h * 0.24, unit * 0.028, '#262626', lw);
    drawSparkle(ctx, w * 0.28, -h * 0.1, unit * 0.015, '#262626', lw * 0.85);
    drawScribbleLine(ctx, -w * 0.3, h * 0.08, w * 0.52, unit * 0.01, '#2f2f2f', lw * 0.9);
    drawScribbleLine(ctx, -w * 0.28, h * 0.25, w * 0.46, unit * 0.009, '#444444', lw * 0.8);
  });

  // Right-middle note scrap with coral/red handwritten script
  drawNoteScrap(W * 0.98, H * 0.44, W * 0.26, H * 0.3, 0.08, (w, h) => {
    const red = '#cf3f4a';
    drawScribbleLine(ctx, -w * 0.4, -h * 0.22, w * 0.62, unit * 0.013, red, lw);
    drawScribbleLine(ctx, -w * 0.38, -h * 0.04, w * 0.55, unit * 0.012, '#df5c66', lw * 0.9);
    drawScribbleLine(ctx, -w * 0.4, h * 0.14, w * 0.58, unit * 0.011, red, lw * 0.9);
    drawHandHeart(ctx, -w * 0.18, h * 0.32, unit * 0.022, red, lw * 0.85);
  });

  // Bottom-left note scrap with royal-blue handwritten script + double hearts
  drawNoteScrap(W * 0.08, H * 0.78, W * 0.34, H * 0.32, -0.22, (w, h) => {
    const blue = '#1f4ea3';
    drawHandHeart(ctx, -w * 0.02, -h * 0.28, unit * 0.032, blue, lw);
    drawHandHeart(ctx, -w * 0.18, -h * 0.36, unit * 0.018, '#3b6fc7', lw * 0.85);
    drawScribbleLine(ctx, -w * 0.36, -h * 0.06, w * 0.54, unit * 0.012, blue, lw * 0.95);
    drawScribbleLine(ctx, -w * 0.32, h * 0.12, w * 0.58, unit * 0.012, '#2a5ec2', lw * 0.9);
    drawScribbleLine(ctx, -w * 0.34, h * 0.28, w * 0.5, unit * 0.011, blue, lw * 0.9);
  });

  // Extra subtle handwritten accents directly on main notebook sheet
  drawScribbleLine(ctx, W * 0.14, H * 0.1, W * 0.16, unit * 0.008, '#1ed760', lw * 0.9);
  drawStarburst(ctx, W * 0.82, H * 0.86, unit * 0.02, '#1f4ea3', lw * 0.85);
  drawSparkle(ctx, W * 0.18, H * 0.92, unit * 0.018, '#cf3f4a', lw * 0.8);
}

export default function ShareModal({ item, onClose }) {
  const [mounted, setMounted] = useState(false);
  const [styleId, setStyleId] = useState('poster');
  const [ratioId, setRatioId] = useState('9:16');
  const [bgPresetId, setBgPresetId] = useState('auto');
  const [customColor, setCustomColor] = useState('#3b4c5e');
  const [customBgUrl, setCustomBgUrl] = useState('');
  const [autoColor, setAutoColor] = useState(null);
  const [loadingAssets, setLoadingAssets] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [pendingTarget, setPendingTarget] = useState(null); // { id, label } | null

  const colorInputRef = useRef(null);
  const bgFileInputRef = useRef(null);
  const lastBlobRef = useRef(null);
  const lastPreviewUrlRef = useRef('');

  const hasTracklist = Boolean(item && Array.isArray(item.tracks) && item.tracks.length > 0 && item.kind !== 'song');
  const availableStyles = useMemo(
    () => (hasTracklist ? ALL_STYLES : ALL_STYLES.filter((s) => s.id !== 'tracklist')),
    [hasTracklist]
  );

  useEffect(() => {
    setMounted(true);
    return () => {
      if (lastPreviewUrlRef.current) URL.revokeObjectURL(lastPreviewUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!item || typeof document === 'undefined') return undefined;
    const html = document.documentElement;
    const body = document.body;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyOverscroll = body.style.overscrollBehavior;
    const prevBodyPosition = body.style.position;
    const prevBodyTop = body.style.top;
    const prevBodyLeft = body.style.left;
    const prevBodyRight = body.style.right;
    const prevBodyWidth = body.style.width;

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (pendingTarget) {
          setPendingTarget(null);
        } else {
          onClose?.();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      html.style.overflow = prevHtmlOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevBodyOverscroll;
      body.style.position = prevBodyPosition;
      body.style.top = prevBodyTop;
      body.style.left = prevBodyLeft;
      body.style.right = prevBodyRight;
      body.style.width = prevBodyWidth;
      window.scrollTo(0, scrollY);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [item, onClose, pendingTarget]);

  const shareUrl = useMemo(() => {
    if (!item) return '';
    const publicOrigin = DEFAULT_BACKEND_ORIGIN.replace(/\/+$/, '');
    if (item.url) {
      if (item.url.startsWith('http://') || item.url.startsWith('https://')) {
        try {
          const parsed = new URL(item.url);
          if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
            return `${publicOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`;
          }
          return item.url;
        } catch {
          return item.url;
        }
      }
      const rel = item.url.startsWith('/') ? item.url : `/${item.url}`;
      return `${publicOrigin}${rel}`;
    }
    const kindPath =
      item.kind === 'album'
        ? `/musics/album/${encodeURIComponent(item.id || '')}`
        : item.kind === 'playlist'
          ? `/musics/playlist/${encodeURIComponent(item.id || '')}`
          : `/musics/song/${encodeURIComponent(item.id || '')}`;
    return `${publicOrigin}${kindPath}`;
  }, [item]);

  const kindLabel = useMemo(() => {
    if (!item) return 'GaneshSpace Music';
    if (item.kind === 'album') return 'Album on GaneshSpace Music';
    if (item.kind === 'playlist') return 'Playlist on GaneshSpace Music';
    return 'Song on GaneshSpace Music';
  }, [item]);

  const shareMessage = useMemo(() => {
    if (!item) return '';
    const title = item.title || 'Music';
    const sub = item.subtitle ? ` by ${item.subtitle}` : '';
    if (item.kind === 'album') {
      return `Check out the album "${title}"${sub} on GaneshSpace Music:\n${shareUrl}`;
    }
    if (item.kind === 'playlist') {
      return `Check out the playlist "${title}"${item.subtitle ? ` (${item.subtitle})` : ''} on GaneshSpace Music:\n${shareUrl}`;
    }
    return `Listen to "${title}"${sub} on GaneshSpace Music:\n${shareUrl}`;
  }, [item, shareUrl]);

  // Reset options when opening for a new item
  useEffect(() => {
    if (!item) return;
    const canShowCard = Array.isArray(item.tracks) && item.tracks.length > 0 && item.kind !== 'song';
    setStyleId(canShowCard ? 'tracklist' : 'poster');
    setRatioId('9:16');
    setBgPresetId('auto');
    setCustomBgUrl('');
    setCopied(false);
    setStatusMsg('');
    setLoadingAssets(true);
    setAutoColor(null);

    let active = true;
    resolveCoverColor(item.image || '')
      .then((pal) => {
        if (!active) return;
        setAutoColor(pal?.topColor || 'rgb(44, 58, 72)');
      })
      .catch(() => {
        if (active) setAutoColor('rgb(44, 58, 72)');
      })
      .finally(() => {
        if (active) setLoadingAssets(false);
      });

    return () => {
      active = false;
    };
  }, [item?.id, item?.kind, item?.image]);

  const activeOuterBg = useMemo(() => {
    if (bgPresetId === 'custom') return customColor;
    if (bgPresetId === 'auto') return autoColor || 'rgb(44, 58, 72)';
    const preset = BG_PRESETS.find((p) => p.id === bgPresetId);
    return preset?.color || autoColor || 'rgb(44, 58, 72)';
  }, [bgPresetId, customColor, autoColor]);

  // Render crisp high-resolution share card onto offscreen canvas
  useEffect(() => {
    if (!item || loadingAssets || typeof document === 'undefined') return undefined;
    let active = true;
    setRendering(true);

    const ratio = RATIOS.find((r) => r.id === ratioId) || RATIOS[0];
    const W = ratio.width;
    const H = ratio.height;
    const isSquare = ratio.id === '1:1';
    const isWide = ratio.id === '16:9';
    const resolvedStyle = styleId === 'tracklist' && !hasTracklist ? 'poster' : styleId;

    (async () => {
      const topTracks = hasTracklist ? item.tracks.slice(0, 4) : [];
      const [coverImg, customBgImg, blackLogoImg, whiteLogoImg, ...trackImgs] = await Promise.all([
        loadImageCors(toProxiedArtworkUrl(item.image || '')),
        customBgUrl ? loadImageCors(customBgUrl) : Promise.resolve(null),
        loadImageCors('/icons/black_logo.png'),
        loadImageCors('/icons/white_logo.png'),
        ...topTracks.map((t) => loadImageCors(toProxiedArtworkUrl(t?.image || ''))),
      ]);

      if (!active) return;

      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const drawBrandLogo = (x, y, size, useDarkLogo) => {
        const logoImg = useDarkLogo ? blackLogoImg : whiteLogoImg;
        if (logoImg) {
          ctx.drawImage(logoImg, x, y, size, size);
        }
        ctx.fillStyle = useDarkLogo ? '#111111' : '#ffffff';
        ctx.font = `800 ${Math.round(size * 0.56)}px Inter, system-ui, sans-serif`;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillText('GS Music', x + size + Math.round(size * 0.28), y + size / 2 + 1);
      };

      const outerIsLight = isLightColor(activeOuterBg);

      // 1. Background
      if (customBgImg) {
        drawCoverImage(ctx, customBgImg, 0, 0, W, H, 0);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(0, 0, W, H);
      } else if (resolvedStyle === 'editorial') {
        drawPaperBackground(ctx, W, H);
      } else if (resolvedStyle === 'tracklist') {
        const rgb = parseRgbString(activeOuterBg);
        const grad = ctx.createLinearGradient(0, 0, W * 0.8, H);
        grad.addColorStop(0, activeOuterBg);
        grad.addColorStop(1, outerIsLight ? '#e8edf2' : darkenRgb(rgb, 0.35));
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);
      } else {
        ctx.fillStyle = activeOuterBg;
        ctx.fillRect(0, 0, W, H);
      }

      // 2. Foreground Card
      if (resolvedStyle === 'editorial') {
        const cardW = isWide ? H * 0.62 : isSquare ? W * 0.62 : W * 0.66;
        const pad = Math.round(cardW * 0.068);
        const artSize = cardW - pad * 2;
        const cardH = artSize + pad * 2 + Math.round(cardW * 0.28);

        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.rotate(-0.045);

        ctx.shadowColor = 'rgba(0,0,0,0.18)';
        ctx.shadowBlur = 46;
        ctx.shadowOffsetY = 18;
        ctx.fillStyle = '#faf9f2';
        drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, Math.round(cardW * 0.036));
        ctx.fill();
        ctx.shadowColor = 'transparent';

        drawCoverImage(ctx, coverImg, -cardW / 2 + pad, -cardH / 2 + pad, artSize, artSize, 12);

        const textTop = -cardH / 2 + pad + artSize + Math.round(cardW * 0.052);
        ctx.fillStyle = '#111111';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = `900 ${Math.round(cardW * 0.072)}px Inter, system-ui, sans-serif`;
        ctx.fillText(truncateText(ctx, item.title, artSize), -cardW / 2 + pad, textTop);

        ctx.fillStyle = '#525252';
        ctx.font = `500 ${Math.round(cardW * 0.045)}px Inter, system-ui, sans-serif`;
        ctx.fillText(
          truncateText(ctx, item.subtitle || kindLabel, artSize),
          -cardW / 2 + pad,
          textTop + Math.round(cardW * 0.095)
        );

        drawBrandLogo(
          -cardW / 2 + pad,
          cardH / 2 - pad - Math.round(cardW * 0.072),
          Math.round(cardW * 0.07),
          true
        );
        ctx.restore();
      } else if (resolvedStyle === 'poster') {
        const cardW = isWide ? H * 0.72 : isSquare ? W * 0.72 : W * 0.88;
        const pad = Math.round(cardW * 0.036);
        const artSize = cardW - pad * 2;
        const cardH = artSize + pad * 2 + Math.round(cardW * 0.27);
        const cx = (W - cardW) / 2;
        const cy = (H - cardH) / 2;

        const outerRgb = parseRgbString(activeOuterBg);
        const cardBg = customBgImg
          ? 'rgba(20, 24, 28, 0.88)'
          : darkenRgb(outerRgb, 0.52);
        const cardIsLight = isLightColor(cardBg);

        ctx.save();
        ctx.fillStyle = cardBg;
        drawRoundedRect(ctx, cx, cy, cardW, cardH, Math.round(cardW * 0.04));
        ctx.fill();
        ctx.restore();

        drawCoverImage(ctx, coverImg, cx + pad, cy + pad, artSize, artSize, Math.round(cardW * 0.022));

        const textTop = cy + pad + artSize + Math.round(cardW * 0.045);
        ctx.fillStyle = cardIsLight ? '#111111' : '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = `900 ${Math.round(cardW * 0.072)}px Inter, system-ui, sans-serif`;
        ctx.fillText(truncateText(ctx, item.title, artSize), cx + pad, textTop);

        ctx.fillStyle = cardIsLight ? '#525252' : 'rgba(255,255,255,0.72)';
        ctx.font = `500 ${Math.round(cardW * 0.044)}px Inter, system-ui, sans-serif`;
        ctx.fillText(
          truncateText(ctx, item.subtitle || kindLabel, artSize),
          cx + pad,
          textTop + Math.round(cardW * 0.09)
        );

        drawBrandLogo(
          cx + pad,
          cy + cardH - pad - Math.round(cardW * 0.068),
          Math.round(cardW * 0.066),
          cardIsLight
        );
      } else {
        // Tracklist Card (playlists/albums/Just Arrived cards only)
        const cardW = isWide ? Math.round(W * 0.78) : Math.round(W * 0.86);
        const padX = isWide ? Math.round(cardW * 0.048) : Math.round(cardW * 0.056);
        const padY = isWide ? Math.round(H * 0.048) : Math.round(cardW * 0.054);
        const headerArt = isWide
          ? Math.round(H * 0.21)
          : isSquare
            ? Math.round(cardW * 0.22)
            : Math.round(cardW * 0.27);
        const gapAfterHeader = isWide ? Math.round(H * 0.032) : Math.round(cardW * 0.046);
        const logoSize = isWide
          ? Math.round(H * 0.052)
          : isSquare
            ? Math.round(cardW * 0.046)
            : Math.round(cardW * 0.052);
        const gapBeforeLogo = isWide ? Math.round(H * 0.022) : Math.round(cardW * 0.032);
        const footerH = gapBeforeLogo + logoSize;

        const maxCardH = Math.round(H * (isWide ? 0.88 : isSquare ? 0.86 : 0.84));
        const maxRowsBudget = Math.max(
          80,
          maxCardH - padY * 2 - headerArt - gapAfterHeader - footerH
        );
        const idealRowH = isWide
          ? Math.round(H * 0.11)
          : isSquare
            ? Math.round(cardW * 0.12)
            : Math.round(cardW * 0.135);
        const rowH = Math.min(idealRowH, Math.floor(maxRowsBudget / Math.max(1, topTracks.length)));
        const rowsHeight = topTracks.length * rowH;

        const cardH = Math.min(
          maxCardH,
          padY * 2 + headerArt + gapAfterHeader + rowsHeight + footerH
        );
        const cx = Math.round((W - cardW) / 2);
        const cy = Math.round((H - cardH) / 2);

        const useDarkLogo = outerIsLight && !customBgImg;
        const primaryText = useDarkLogo ? '#111111' : '#ffffff';
        const secondaryText = useDarkLogo ? '#404040' : 'rgba(255,255,255,0.74)';
        const surfaceFill = useDarkLogo ? 'rgba(255,255,255,0.62)' : 'rgba(18,22,26,0.52)';

        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.28)';
        ctx.shadowBlur = 40;
        ctx.shadowOffsetY = 16;
        ctx.fillStyle = surfaceFill;
        drawRoundedRect(ctx, cx, cy, cardW, cardH, Math.round(Math.min(cardW, cardH) * 0.045));
        ctx.fill();
        ctx.restore();

        drawCoverImage(
          ctx,
          coverImg,
          cx + padX,
          cy + padY,
          headerArt,
          headerArt,
          Math.round(headerArt * 0.09)
        );
        const hTextX = cx + padX + headerArt + Math.round(headerArt * 0.22);
        const hTextW = Math.max(120, cx + cardW - padX - hTextX);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = primaryText;
        ctx.font = `900 ${Math.round(headerArt * 0.24)}px Inter, system-ui, sans-serif`;
        ctx.fillText(
          truncateText(ctx, item.title, hTextW),
          hTextX,
          cy + padY + Math.round(headerArt * 0.22)
        );

        ctx.fillStyle = secondaryText;
        ctx.font = `600 ${Math.round(headerArt * 0.135)}px Inter, system-ui, sans-serif`;
        ctx.fillText(
          truncateText(ctx, item.subtitle || kindLabel, hTextW),
          hTextX,
          cy + padY + Math.round(headerArt * 0.56)
        );

        let rowY = cy + padY + headerArt + gapAfterHeader;
        const thumb = Math.round(rowH * 0.72);
        const thumbGap = Math.round(thumb * 0.36);
        const titleFontSize = Math.max(18, Math.round(rowH * 0.3));
        const subFontSize = Math.max(14, Math.round(rowH * 0.22));
        topTracks.forEach((t, idx) => {
          drawCoverImage(
            ctx,
            trackImgs[idx],
            cx + padX,
            rowY + Math.round((rowH - thumb) / 2),
            thumb,
            thumb,
            Math.max(6, Math.round(thumb * 0.14))
          );
          const tx = cx + padX + thumb + thumbGap;
          const tw = Math.max(120, cx + cardW - padX - tx);

          ctx.fillStyle = primaryText;
          ctx.font = `700 ${titleFontSize}px Inter, system-ui, sans-serif`;
          ctx.fillText(
            truncateText(ctx, t.title || 'Track', tw),
            tx,
            rowY + Math.round(rowH * 0.17)
          );

          ctx.fillStyle = secondaryText;
          ctx.font = `500 ${subFontSize}px Inter, system-ui, sans-serif`;
          ctx.fillText(
            truncateText(ctx, t.primaryArtistsText || t.subtitle || 'Unknown Artist', tw),
            tx,
            rowY + Math.round(rowH * 0.54)
          );
          rowY += rowH;
        });

        const brandFontSize = Math.round(logoSize * 0.56);
        ctx.font = `800 ${brandFontSize}px Inter, system-ui, sans-serif`;
        const brandTextW = ctx.measureText('GS Music').width;
        const brandGap = Math.round(logoSize * 0.28);
        const totalBrandW = logoSize + brandGap + brandTextW;
        drawBrandLogo(
          cx + cardW - padX - totalBrandW,
          cy + cardH - padY - logoSize,
          logoSize,
          useDarkLogo
        );
      }

      canvas.toBlob((blob) => {
        if (!active || !blob) return;
        lastBlobRef.current = blob;
        const nextUrl = URL.createObjectURL(blob);
        if (lastPreviewUrlRef.current) {
          URL.revokeObjectURL(lastPreviewUrlRef.current);
        }
        lastPreviewUrlRef.current = nextUrl;
        setPreviewUrl(nextUrl);
        setRendering(false);
      }, 'image/png');
    })();

    return () => {
      active = false;
    };
  }, [item, loadingAssets, styleId, hasTracklist, ratioId, activeOuterBg, bgPresetId, customBgUrl, kindLabel]);

  const handleCopyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(shareMessage);
      setCopied(true);
      setStatusMsg('Copied text and link to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatusMsg('Unable to copy automatically.');
    }
  }, [shareMessage]);

  const handleShareLinkOnly = useCallback(async () => {
    if (!shareUrl) return;
    if (isCapacitorAndroid()) {
      try {
        await NativeMusicPlayer.shareContent({
          title: item?.title || 'GaneshSpace Music',
          text: shareUrl,
        });
        return;
      } catch {}
    }
    try {
      if (navigator.share) {
        await navigator.share({ url: shareUrl });
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setStatusMsg('Link copied to clipboard.');
    } catch {
      setStatusMsg('Unable to share link.');
    }
  }, [item?.title, shareUrl]);

  const handleDownloadImage = useCallback(async () => {
    const blob = lastBlobRef.current;
    if (!blob) return;
    const fileName = `gs-music-${slugify(item?.title)}.png`;

    if (isCapacitorAndroid()) {
      try {
        const imageBase64 = await blobToBase64(blob);
        const res = await NativeMusicPlayer.saveImageToGallery({
          imageBase64,
          fileName,
          mimeType: 'image/png',
        });
        setStatusMsg(
          res?.location
            ? `Saved to Gallery (${res.location}).`
            : 'Saved PNG to Gallery.'
        );
      } catch (err) {
        setStatusMsg(err?.message || 'Unable to save PNG on this phone.');
      }
      return;
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusMsg('Image saved.');
  }, [item?.title]);

  // System share with image + text + link (native FileProvider Intent inside Capacitor Android)
  const shareImageWithSystem = useCallback(
    async (targetHint = '', targetPackage = '') => {
      const blob = lastBlobRef.current;
      const fileName = `gs-music-${slugify(item?.title)}.png`;

      if (isCapacitorAndroid() && blob) {
        try {
          const imageBase64 = await blobToBase64(blob);
          await NativeMusicPlayer.shareContent({
            title: item?.title || 'GaneshSpace Music',
            text: shareMessage,
            imageBase64,
            fileName,
            mimeType: 'image/png',
            targetPackage: targetPackage || '',
          });
          return;
        } catch (err) {
          setStatusMsg(err?.message || 'Unable to open share menu.');
          return;
        }
      }

      if (blob) {
        const file = new File([blob], fileName, {
          type: 'image/png',
        });
        try {
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: item?.title || 'GaneshSpace Music',
              text: shareMessage,
              files: [file],
            });
            return;
          }
        } catch (err) {
          if (err?.name === 'AbortError') return;
        }
      }

      try {
        if (navigator.share) {
          await navigator.share({
            title: item?.title || 'GaneshSpace Music',
            text: shareMessage,
            url: shareUrl,
          });
          return;
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }

      handleDownloadImage();
      setStatusMsg(
        targetHint
          ? `Image saved — open ${targetHint} and share it.`
          : 'Image saved (direct share is unavailable on this browser).'
      );
    },
    [item?.title, shareMessage, shareUrl, handleDownloadImage]
  );

  const handleWhatsAppChat = useCallback(() => {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(shareMessage)}`,
      '_blank',
      'noopener,noreferrer'
    );
  }, [shareMessage]);

  const handleFacebookPost = useCallback(() => {
    window.open(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
        shareUrl
      )}&quote=${encodeURIComponent(shareMessage)}`,
      '_blank',
      'noopener,noreferrer'
    );
  }, [shareUrl, shareMessage]);

  const handleSms = useCallback(() => {
    window.location.href = `sms:?&body=${encodeURIComponent(shareMessage)}`;
  }, [shareMessage]);

  const shareOnlyImage = useCallback(
    async (targetHint = '', targetPackage = '') => {
      const blob = lastBlobRef.current;
      if (!blob) return;
      const fileName = `gs-music-${slugify(item?.title)}.png`;

      if (isCapacitorAndroid()) {
        try {
          const imageBase64 = await blobToBase64(blob);
          await NativeMusicPlayer.shareContent({
            title: item?.title || 'GaneshSpace Music',
            text: '',
            imageBase64,
            fileName,
            mimeType: 'image/png',
            targetPackage: targetPackage || '',
          });
          return;
        } catch (err) {
          setStatusMsg(err?.message || 'Unable to share image.');
          return;
        }
      }

      const file = new File([blob], fileName, {
        type: 'image/png',
      });
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file] });
          return;
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
      handleDownloadImage();
      setStatusMsg(
        targetHint
          ? `Image saved — open ${targetHint} and post it.`
          : 'Image saved.'
      );
    },
    [item?.title, handleDownloadImage]
  );

  const handleTargetChoice = useCallback(
    async (choice) => {
      const target = pendingTarget;
      setPendingTarget(null);
      if (!target) return;
      const pkg = APP_TARGET_PACKAGES[target.id] || '';

      if (choice === 'image') {
        await shareOnlyImage(target.label, pkg);
        return;
      }

      if (choice === 'link') {
        if (target.id === 'whatsapp') {
          handleWhatsAppChat();
          return;
        }
        if (target.id === 'facebook') {
          handleFacebookPost();
          return;
        }
        if (target.id === 'messages') {
          handleSms();
          return;
        }
        if (isCapacitorAndroid()) {
          try {
            await NativeMusicPlayer.shareContent({
              title: item?.title || 'GaneshSpace Music',
              text: shareMessage,
              targetPackage: pkg,
            });
            return;
          } catch {}
        }
        try {
          if (navigator.share) {
            await navigator.share({
              title: item?.title || 'GaneshSpace Music',
              text: shareMessage,
              url: shareUrl,
            });
            return;
          }
        } catch (err) {
          if (err?.name === 'AbortError') return;
        }
        await handleCopyLink();
        return;
      }

      // choice === 'both': image + text + link
      await shareImageWithSystem(target.label, pkg);
    },
    [
      pendingTarget,
      shareOnlyImage,
      shareImageWithSystem,
      handleWhatsAppChat,
      handleFacebookPost,
      handleSms,
      handleCopyLink,
      item?.title,
      shareMessage,
      shareUrl,
    ]
  );

  const handleCustomBgUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomBgUrl(reader.result);
        setBgPresetId('custom-img');
      }
    };
    reader.readAsDataURL(file);
  };

  if (!mounted || !item) return null;

  const previewAspectClass =
    ratioId === '1:1'
      ? 'aspect-square max-h-[300px] sm:max-h-[320px]'
      : ratioId === '16:9'
        ? 'aspect-video max-h-[240px] sm:max-h-[260px]'
        : 'aspect-[9/16] max-h-[330px] sm:max-h-[360px]';

  return createPortal(
    <div
      className="fixed inset-0 z-[260] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={`Share ${item.title}`}
        className="w-full sm:max-w-lg max-h-[94vh] bg-[#161616] border border-white/15 rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-white/10 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-white truncate">
              Share {item.kind === 'album' ? 'Album' : item.kind === 'playlist' ? 'Playlist' : 'Song'}
            </h2>
            <p className="text-[11px] text-neutral-400 truncate">{item.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
            aria-label="Close share modal"
          >
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          {/* Style & Ratio Switchers */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-4 border-b border-white/10">
              {availableStyles.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStyleId(st.id)}
                  className={`pb-1.5 font-bold border-b-2 transition cursor-pointer ${
                    styleId === st.id
                      ? 'border-[#1ed760] text-white'
                      : 'border-transparent text-neutral-500 hover:text-neutral-200'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {RATIOS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRatioId(r.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold transition cursor-pointer ${
                    ratioId === r.id
                      ? 'bg-white text-black'
                      : 'bg-white/[0.08] text-neutral-300 hover:bg-white/[0.14]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          {/* Live Rendered Canvas Preview + Skeleton Loader */}
          <div className="flex items-center justify-center py-1 min-h-[250px] sm:min-h-[300px]">
            {loadingAssets || !previewUrl ? (
              <div
                className={`${previewAspectClass} w-auto max-w-full rounded-xl bg-white/[0.08] animate-pulse flex items-center justify-center min-w-[200px]`}
              >
                <Loader2 size={24} className="animate-spin text-neutral-400" />
              </div>
            ) : (
              <div className="relative flex items-center justify-center">
                <img
                  src={previewUrl}
                  alt={`Share card preview for ${item.title}`}
                  className={`${previewAspectClass} w-auto max-w-full rounded-xl shadow-2xl object-contain transition-opacity duration-200 ${
                    rendering ? 'opacity-70' : 'opacity-100'
                  }`}
                />
                {rendering && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/25">
                    <Loader2 size={22} className="animate-spin text-white" />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Exactly 5 Colours + Color Picker + Image Upload */}
          {styleId !== 'editorial' && (
            <div className="flex items-center justify-center gap-2.5 flex-wrap pt-1">
              {BG_PRESETS.map((preset) => {
                const selected = bgPresetId === preset.id;
                const swatchBg = preset.id === 'auto' ? autoColor || '#3b4c5e' : preset.color;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setCustomBgUrl('');
                      setBgPresetId(preset.id);
                    }}
                    title={preset.label}
                    aria-label={`Background ${preset.label}`}
                    style={{ backgroundColor: swatchBg }}
                    className={`w-7 h-7 rounded-full border-2 transition cursor-pointer ${
                      selected
                        ? 'border-white scale-110'
                        : 'border-white/25 hover:border-white/60'
                    }`}
                  />
                );
              })}

              {/* Custom Color Picker */}
              <button
                type="button"
                onClick={() => colorInputRef.current?.click()}
                title="Custom Color"
                aria-label="Pick custom background color"
                className={`w-7 h-7 rounded-full border-2 transition cursor-pointer ${
                  bgPresetId === 'custom'
                    ? 'border-white scale-110'
                    : 'border-white/25 hover:border-white/60'
                }`}
                style={{
                  background:
                    bgPresetId === 'custom'
                      ? customColor
                      : 'conic-gradient(#1ed760, #38bdf8, #f59e0b, #ef4444, #1ed760)',
                }}
              />
              <input
                ref={colorInputRef}
                type="color"
                value={customColor}
                onChange={(e) => {
                  setCustomBgUrl('');
                  setCustomColor(e.target.value);
                  setBgPresetId('custom');
                }}
                className="sr-only"
              />

              {/* Custom Background Image */}
              <button
                type="button"
                onClick={() => bgFileInputRef.current?.click()}
                title="Upload background image"
                aria-label="Upload custom background image"
                className={`w-7 h-7 rounded-full border-2 flex items-center justify-center bg-white/10 text-neutral-200 hover:bg-white/20 transition cursor-pointer ${
                  bgPresetId === 'custom-img' ? 'border-[#1ed760] text-[#1ed760]' : 'border-white/25'
                }`}
              >
                <ImagePlus size={13} />
              </button>
              <input
                ref={bgFileInputRef}
                type="file"
                accept="image/*"
                onChange={handleCustomBgUpload}
                className="sr-only"
              />
            </div>
          )}

          {statusMsg && (
            <p className="text-center text-xs font-medium text-[#1ed760]">{statusMsg}</p>
          )}
        </div>

        {/* Share Targets Bar */}
        <div className="border-t border-white/10 px-3 sm:px-4 py-3.5 shrink-0">
          <div className="flex items-start gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex flex-col items-center gap-1.5 min-w-[62px] shrink-0 text-[11px] font-medium text-neutral-300 hover:text-white cursor-pointer"
            >
              <span className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center transition">
                {copied ? <Check size={18} className="text-[#1ed760]" /> : <Link2 size={18} />}
              </span>
              <span className="whitespace-nowrap">{copied ? 'Copied' : 'Copy link'}</span>
            </button>

            <button
              type="button"
              onClick={handleShareLinkOnly}
              className="flex flex-col items-center gap-1.5 min-w-[62px] shrink-0 text-[11px] font-medium text-neutral-300 hover:text-white cursor-pointer"
            >
              <span className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center transition">
                <Share2 size={18} />
              </span>
              <span className="whitespace-nowrap">Share link</span>
            </button>

            <button
              type="button"
              onClick={() => setPendingTarget({ id: 'whatsapp', label: 'WhatsApp' })}
              className="flex flex-col items-center gap-1.5 min-w-[62px] shrink-0 text-[11px] font-medium text-neutral-300 hover:text-white cursor-pointer"
            >
              <span className="w-11 h-11 rounded-full bg-[#25D366] text-white flex items-center justify-center transition hover:opacity-90">
                <WhatsAppIcon size={22} />
              </span>
              <span className="whitespace-nowrap">WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={() => setPendingTarget({ id: 'instagram', label: 'Instagram' })}
              className="flex flex-col items-center gap-1.5 min-w-[62px] shrink-0 text-[11px] font-medium text-neutral-300 hover:text-white cursor-pointer"
            >
              <span
                className="w-11 h-11 rounded-full text-white flex items-center justify-center transition hover:opacity-90"
                style={{
                  background:
                    'linear-gradient(135deg, #feda75 0%, #fa7e1e 25%, #d62976 55%, #962fbf 80%, #4f5bd5 100%)',
                }}
              >
                <InstagramIcon size={21} />
              </span>
              <span className="whitespace-nowrap">Instagram</span>
            </button>

            <button
              type="button"
              onClick={() => setPendingTarget({ id: 'facebook', label: 'Facebook' })}
              className="flex flex-col items-center gap-1.5 min-w-[62px] shrink-0 text-[11px] font-medium text-neutral-300 hover:text-white cursor-pointer"
            >
              <span className="w-11 h-11 rounded-full bg-[#1877F2] text-white flex items-center justify-center transition hover:opacity-90">
                <FacebookIcon size={21} />
              </span>
              <span className="whitespace-nowrap">Facebook</span>
            </button>

            <button
              type="button"
              onClick={() => setPendingTarget({ id: 'messages', label: 'Messages' })}
              className="flex flex-col items-center gap-1.5 min-w-[62px] shrink-0 text-[11px] font-medium text-neutral-300 hover:text-white cursor-pointer"
            >
              <span className="w-11 h-11 rounded-full bg-[#34C759] text-white flex items-center justify-center transition hover:opacity-90">
                <SmsIcon size={20} />
              </span>
              <span className="whitespace-nowrap">Messages</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadImage}
              disabled={!previewUrl}
              className="flex flex-col items-center gap-1.5 min-w-[62px] shrink-0 text-[11px] font-medium text-neutral-300 hover:text-white cursor-pointer disabled:opacity-50"
            >
              <span className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center transition">
                <Download size={18} />
              </span>
              <span className="whitespace-nowrap">Save PNG</span>
            </button>

            <button
              type="button"
              onClick={() => shareImageWithSystem('')}
              className="flex flex-col items-center gap-1.5 min-w-[62px] shrink-0 text-[11px] font-medium text-neutral-300 hover:text-white cursor-pointer"
            >
              <span className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center transition">
                <MoreHorizontal size={18} />
              </span>
              <span className="whitespace-nowrap">More</span>
            </button>
          </div>
        </div>
      </div>

      {/* Choice Modal for App Share Targets: Only Image / Only Link / Both */}
      {pendingTarget && (
        <div
          className="fixed inset-0 z-[270] bg-black/70 flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setPendingTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-label={`Choose how to share to ${pendingTarget.label}`}
            className="w-full max-w-xs bg-[#181818] border border-white/15 rounded-xl p-5 text-white space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white truncate">
                Share to {pendingTarget.label}
              </h3>
              <button
                type="button"
                onClick={() => setPendingTarget(null)}
                className="p-1 rounded text-neutral-400 hover:text-white cursor-pointer"
                aria-label="Cancel share choice"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleTargetChoice('image')}
                disabled={!previewUrl}
                className="w-full py-2.5 px-4 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-sm font-semibold text-white text-left transition cursor-pointer disabled:opacity-50"
              >
                Only Image
              </button>
              <button
                type="button"
                onClick={() => handleTargetChoice('link')}
                className="w-full py-2.5 px-4 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-sm font-semibold text-white text-left transition cursor-pointer"
              >
                Only Link
              </button>
              <button
                type="button"
                onClick={() => handleTargetChoice('both')}
                disabled={!previewUrl}
                className="w-full py-2.5 px-4 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-sm font-bold text-[#0a0a0a] text-left transition cursor-pointer disabled:opacity-50"
              >
                Both
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}
