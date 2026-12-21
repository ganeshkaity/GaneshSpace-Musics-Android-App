"use client";

import { useEffect } from 'react';
import { isCapacitorAndroid } from './capacitorApiShim';
import { NativeMusicPlayer } from './nativeMusicPlayer';

export const DEFAULT_STATUS_BAR_COLOR = '#121212';
export const DEFAULT_NAV_BAR_COLOR = '#121212';

const LAYER_ORDER = ['base', 'page', 'player', 'lyrics', 'modal'];
const activeLayers = new Map();
let lastAppliedColor = '';

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex(r, g, b) {
  const toHex = (v) => clampByte(v).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Normalizes `#rgb`, `#rrggbb`, `rgb(r,g,b)`, or `rgba(r,g,b,a)` (blended over `#121212`)
 * into a 6-digit lowercase `#rrggbb` hex string for `<meta name="theme-color">` and Android.
 */
export function normalizeToHexColor(input, fallback = DEFAULT_STATUS_BAR_COLOR) {
  if (typeof input !== 'string') return fallback;
  const s = input.trim().toLowerCase();
  if (!s) return fallback;

  if (s.startsWith('#')) {
    const clean = s.slice(1);
    if (clean.length === 3 && /^[0-9a-f]{3}$/.test(clean)) {
      return `#${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`;
    }
    if (clean.length === 6 && /^[0-9a-f]{6}$/.test(clean)) {
      return `#${clean}`;
    }
    return fallback;
  }

  const rgbaMatch = s.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/
  );
  if (rgbaMatch) {
    const r = Number(rgbaMatch[1]);
    const g = Number(rgbaMatch[2]);
    const b = Number(rgbaMatch[3]);
    const a = rgbaMatch[4] !== undefined ? Math.max(0, Math.min(1, Number(rgbaMatch[4]))) : 1;
    // Blend alpha over #121212 (18, 18, 18) so translucent tints match rendered page tops
    const br = r * a + 18 * (1 - a);
    const bg = g * a + 18 * (1 - a);
    const bb = b * a + 18 * (1 - a);
    return rgbToHex(br, bg, bb);
  }

  return fallback;
}

function getEffectiveColor() {
  for (let i = LAYER_ORDER.length - 1; i >= 0; i -= 1) {
    const layer = LAYER_ORDER[i];
    if (activeLayers.has(layer)) {
      return activeLayers.get(layer);
    }
  }
  return DEFAULT_STATUS_BAR_COLOR;
}

export function applyEffectiveStatusBarColor(force = false) {
  if (typeof window === 'undefined') return;
  const hex = getEffectiveColor();
  if (!force && hex === lastAppliedColor) return;
  lastAppliedColor = hex;

  try {
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', hex);
  } catch {}

  if (isCapacitorAndroid()) {
    try {
      NativeMusicPlayer.setSystemBarColor({
        color: hex,
        navColor: DEFAULT_NAV_BAR_COLOR,
      }).catch(() => {});
    } catch {}
  }
}

/**
 * Sets the active status bar color for a given UI layer (`page`, `player`, `lyrics`, `modal`).
 * Higher layers automatically override lower layers and restore them cleanly on close/unmount.
 */
export function useStatusBarColor(color, layer = 'page', enabled = true) {
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (!enabled) {
      if (activeLayers.delete(layer)) {
        applyEffectiveStatusBarColor();
      }
      return undefined;
    }
    const hex = normalizeToHexColor(color, DEFAULT_STATUS_BAR_COLOR);
    activeLayers.set(layer, hex);
    applyEffectiveStatusBarColor();

    return () => {
      if (activeLayers.get(layer) === hex) {
        activeLayers.delete(layer);
        applyEffectiveStatusBarColor();
      }
    };
  }, [color, layer, enabled]);
}
