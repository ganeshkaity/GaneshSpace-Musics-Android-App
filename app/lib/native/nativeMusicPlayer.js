"use client";

import { registerPlugin } from '@capacitor/core';
import { isCapacitorAndroid } from './capacitorApiShim';

/**
 * @typedef {Object} NativeTrack
 * @property {string} id
 * @property {string} title
 * @property {string} [primaryArtistsText]
 * @property {string} [subtitle]
 * @property {string} [albumName]
 * @property {string} [image]
 * @property {string} [streamUrl]
 * @property {number} [durationSec]
 * @property {boolean} [isPreviewOnly]
 * @property {string} [customMediaUrl]
 * @property {Object<string, string>} [streamUrlsByQuality]
 * @property {string} [itunesPreviewUrl]
 * @property {string} [rawJson]
 */

/**
 * @typedef {Object} NativePlayerState
 * @property {boolean} isPlaying
 * @property {boolean} isBuffering
 * @property {number} positionMs
 * @property {number} durationMs
 * @property {number} currentIndex
 * @property {number} queueLength
 * @property {'off' | 'all' | 'one'} repeatMode
 * @property {boolean} shuffle
 * @property {number} playbackRate
 * @property {number} volume
 * @property {boolean} muted
 * @property {NativeTrack | null} currentTrack
 * @property {string} [error]
 */

/** @type {any} */
export const NativeMusicPlayer = registerPlugin('NativeMusicPlayer');

/** @type {any} */
export const NativeGoogleAuth = registerPlugin('NativeGoogleAuth');

export function canUseNativeMusicPlayer() {
  return isCapacitorAndroid();
}

export function resolvePlayableUrlForTrack(song, settings) {
  if (!song) return '';
  if (song.customMediaUrl) return song.customMediaUrl;
  const qMap = song.streamUrlsByQuality || {};
  const prefQ = settings?.audioQuality || '320kbps';
  const saavn =
    qMap[prefQ] ||
    qMap['320kbps'] ||
    qMap['160kbps'] ||
    qMap['96kbps'] ||
    song.streamUrl ||
    '';
  if (saavn) return saavn;
  if (song.itunesPreviewUrl) return song.itunesPreviewUrl;
  return '';
}

export function serializeTrackForNative(song, settings) {
  if (!song) return null;
  const streamUrl = resolvePlayableUrlForTrack(song, settings);
  // Keep lightweight payload on the bridge (full original fields persisted in rawJson without huge duplicate arrays)
  return {
    id: String(song.id || ''),
    title: String(song.title || 'Unknown Track'),
    artist: String(song.primaryArtistsText || song.subtitle || 'GaneshSpace Music'),
    album: String(song.albumName || 'GaneshSpace'),
    artworkUrl: String(song.image || song.jiosaavnImage || ''),
    streamUrl: String(streamUrl || ''),
    durationSec: Number(song.durationSec || 0),
    isPreview: Boolean(song.isPreviewOnly || (!song.streamUrl && song.itunesPreviewUrl)),
    rawJson: JSON.stringify(song),
  };
}
