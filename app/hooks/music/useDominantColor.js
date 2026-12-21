"use client";

import { useEffect, useState } from 'react';

const COLOR_CACHE = new Map();

const DEFAULT_PALETTE = {
  topColor: 'rgb(38, 22, 34)',
  midColor: 'rgb(20, 14, 20)',
  bottomColor: 'rgb(11, 12, 16)',
  cardColor: 'rgb(52, 32, 46)',
  accentHex: '#1ed760',
};

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
    }
    h /= 6;
  }
  return [h * 360, s * 100, l * 100];
}

function hslToRgbString(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  l = Math.max(0, Math.min(100, l)) / 100;

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return `rgb(${Math.round((r + m) * 255)}, ${Math.round((g + m) * 255)}, ${Math.round(
    (b + m) * 255
  )})`;
}

function extractDominantFromImg(imgEl) {
  const canvas = document.createElement('canvas');
  const size = 28;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(imgEl, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  // Bucket colors by 24-deg hue / saturation weighting so the vibrant poster color wins over dark backgrounds
  const buckets = new Map();
  let totalR = 0;
  let totalG = 0;
  let totalB = 0;
  let totalCount = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a < 180) continue;

    totalR += r;
    totalG += g;
    totalB += b;
    totalCount += 1;

    const [h, s, l] = rgbToHsl(r, g, b);
    if (l < 10 || l > 90) continue;

    const bucketKey = `${Math.round(h / 18)}_${s > 22 ? 'v' : 'm'}`;
    // Give colorful poster regions stronger weight than gray/black pixels
    const weight = s > 20 ? 1 + (s / 35) : 0.35;
    const prev = buckets.get(bucketKey) || { rSum: 0, gSum: 0, bSum: 0, wSum: 0 };
    prev.rSum += r * weight;
    prev.gSum += g * weight;
    prev.bSum += b * weight;
    prev.wSum += weight;
    buckets.set(bucketKey, prev);
  }

  let bestR = totalCount ? totalR / totalCount : 48;
  let bestG = totalCount ? totalG / totalCount : 24;
  let bestB = totalCount ? totalB / totalCount : 38;
  let maxW = 0;

  for (const b of buckets.values()) {
    if (b.wSum > maxW) {
      maxW = b.wSum;
      bestR = b.rSum / b.wSum;
      bestG = b.gSum / b.wSum;
      bestB = b.bSum / b.wSum;
    }
  }

  const [h, s, l] = rgbToHsl(bestR, bestG, bestB);
  const safeSat = s < 12 ? Math.max(s, 14) : Math.min(Math.max(s, 36), 68);
  const topLightness = Math.min(Math.max(l * 0.42, 18), 28);

  return {
    topColor: hslToRgbString(h, safeSat, topLightness),
    midColor: hslToRgbString(h, Math.max(safeSat * 0.85, 16), 11),
    bottomColor: 'rgb(11, 12, 16)',
    cardColor: hslToRgbString(h, Math.min(safeSat * 0.9, 62), Math.min(topLightness + 6, 32)),
    accentHex: '#1ed760',
    hue: Math.round(h),
    sat: Math.round(safeSat),
    light: Math.round(topLightness),
  };
}

const COVER_COLOR_INFLIGHT = new Map();

export function resolveCoverColor(imageUrl) {
  if (!imageUrl || typeof window === 'undefined') {
    return Promise.resolve(null);
  }
  if (COLOR_CACHE.has(imageUrl)) {
    return Promise.resolve(COLOR_CACHE.get(imageUrl));
  }
  if (COVER_COLOR_INFLIGHT.has(imageUrl)) {
    return COVER_COLOR_INFLIGHT.get(imageUrl);
  }

  const p = new Promise((resolve) => {
    const load = (src, allowProxyFallback, revokeOnDone = false) => {
      if (src.startsWith('/api/') && !revokeOnDone) {
        fetch(src)
          .then((r) => (r.ok ? r.blob() : null))
          .then((blob) => {
            if (blob) {
              load(URL.createObjectURL(blob), false, true);
            } else {
              resolve(null);
            }
          })
          .catch(() => resolve(null));
        return;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const extracted = extractDominantFromImg(img);
          COLOR_CACHE.set(imageUrl, extracted);
          resolve(extracted);
        } catch {
          if (allowProxyFallback) {
            load(`/api/music/artwork-proxy?url=${encodeURIComponent(imageUrl)}`, false);
          } else {
            resolve(null);
          }
        } finally {
          if (revokeOnDone) {
            try {
              URL.revokeObjectURL(src);
            } catch {}
          }
        }
      };
      img.onerror = () => {
        if (revokeOnDone) {
          try {
            URL.revokeObjectURL(src);
          } catch {}
        }
        if (allowProxyFallback) {
          load(`/api/music/artwork-proxy?url=${encodeURIComponent(imageUrl)}`, false);
        } else {
          resolve(null);
        }
      };
      img.src = src;
    };
    load(imageUrl, true);
  }).finally(() => {
    COVER_COLOR_INFLIGHT.delete(imageUrl);
  });

  COVER_COLOR_INFLIGHT.set(imageUrl, p);
  return p;
}

export function buildDeepCardGradient({ hue, sat = 48 } = {}) {
  if (typeof hue !== 'number' || !Number.isFinite(hue)) {
    return 'linear-gradient(180deg, #1b1b1b 0%, #141414 100%)';
  }
  const h = ((Math.round(hue) % 360) + 360) % 360;
  const s = Math.min(72, Math.max(40, Math.round(sat)));
  return `linear-gradient(180deg, hsl(${h}, ${s}%, 26%) 0%, hsl(${h}, ${Math.max(26, Math.round(s * 0.72))}%, 14%) 48%, #141414 100%)`;
}

export function useDominantColor(imageUrl) {
  const [palette, setPalette] = useState(() =>
    imageUrl && COLOR_CACHE.has(imageUrl) ? COLOR_CACHE.get(imageUrl) : DEFAULT_PALETTE
  );

  useEffect(() => {
    if (!imageUrl || typeof window === 'undefined') {
      setPalette(DEFAULT_PALETTE);
      return;
    }
    if (COLOR_CACHE.has(imageUrl)) {
      setPalette(COLOR_CACHE.get(imageUrl));
      return;
    }

    let cancelled = false;
    const load = (src, allowProxyFallback, revokeOnDone = false) => {
      if (src.startsWith('/api/') && !revokeOnDone) {
        fetch(src)
          .then((r) => (r.ok ? r.blob() : null))
          .then((blob) => {
            if (!cancelled && blob) {
              load(URL.createObjectURL(blob), false, true);
            }
          })
          .catch(() => {});
        return;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled) {
          if (revokeOnDone) {
            try {
              URL.revokeObjectURL(src);
            } catch {}
          }
          return;
        }
        try {
          const extracted = extractDominantFromImg(img);
          COLOR_CACHE.set(imageUrl, extracted);
          setPalette(extracted);
        } catch {
          if (allowProxyFallback) {
            load(`/api/music/artwork-proxy?url=${encodeURIComponent(imageUrl)}`, false);
          } else {
            setPalette(DEFAULT_PALETTE);
          }
        } finally {
          if (revokeOnDone) {
            try {
              URL.revokeObjectURL(src);
            } catch {}
          }
        }
      };
      img.onerror = () => {
        if (revokeOnDone) {
          try {
            URL.revokeObjectURL(src);
          } catch {}
        }
        if (!cancelled && allowProxyFallback) {
          load(`/api/music/artwork-proxy?url=${encodeURIComponent(imageUrl)}`, false);
        }
      };
      img.src = src;
    };

    // Start directly via proxy if external URL lacks guaranteed CORS, or try direct first
    load(imageUrl, true);

    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  return palette;
}
