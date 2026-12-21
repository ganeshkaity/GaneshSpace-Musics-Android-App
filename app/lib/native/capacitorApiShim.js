"use client";

import { Capacitor, CapacitorHttp } from '@capacitor/core';

export const DEFAULT_BACKEND_ORIGIN =
  (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_BACKEND_ORIGIN) ||
  'https://ganeshspacemusics.vercel.app';

let shimInstalled = false;

export function isCapacitorNative() {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(Capacitor.isNativePlatform());
  } catch {
    return false;
  }
}

export function isCapacitorAndroid() {
  if (typeof window === 'undefined') return false;
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function resolveBackendApiUrl(urlOrPath) {
  if (!urlOrPath || typeof urlOrPath !== 'string') return urlOrPath;
  if (urlOrPath.startsWith('/api/')) {
    return `${DEFAULT_BACKEND_ORIGIN.replace(/\/+$/, '')}${urlOrPath}`;
  }
  return urlOrPath;
}

function base64ToUint8Array(base64) {
  const clean = String(base64 || '').replace(/^data:[^;]+;base64,/, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function isBinaryContentType(contentType = '') {
  const ct = String(contentType || '').toLowerCase();
  return (
    ct.startsWith('image/') ||
    ct.startsWith('audio/') ||
    ct.startsWith('video/') ||
    ct.includes('octet-stream') ||
    ct.includes('application/pdf') ||
    ct.includes('application/zip')
  );
}

/**
 * Installs a targeted window.fetch shim inside Capacitor native builds that routes
 * ONLY relative `/api/...` requests through native Android OkHttp (CapacitorHttp.request)
 * to `https://ganeshspacemusics.vercel.app/api/...`, bypassing WebView CORS without
 * altering Firebase Firestore, Firebase Auth, streaming audio, or browser builds.
 */
export function installCapacitorApiShim() {
  if (shimInstalled || typeof window === 'undefined' || !isCapacitorNative()) {
    return;
  }
  const originalFetch = window.fetch.bind(window);
  shimInstalled = true;

  window.fetch = async function gsCapacitorFetch(input, init = {}) {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input?.url || '';

    // Leave every non-/api/ request completely untouched (Firebase, CDN, local RSC assets, etc.)
    if (!rawUrl || !rawUrl.startsWith('/api/')) {
      return originalFetch(input, init);
    }

    const fullUrl = resolveBackendApiUrl(rawUrl);
    const method = (init?.method || (typeof input === 'object' && input?.method) || 'GET').toUpperCase();

    const headers = {};
    const mergeHeaders = (src) => {
      if (!src) return;
      if (typeof Headers !== 'undefined' && src instanceof Headers) {
        src.forEach((v, k) => {
          headers[k] = v;
        });
      } else if (Array.isArray(src)) {
        src.forEach(([k, v]) => {
          headers[k] = v;
        });
      } else if (typeof src === 'object') {
        Object.entries(src).forEach(([k, v]) => {
          if (v !== undefined && v !== null) headers[k] = String(v);
        });
      }
    };
    if (typeof input === 'object' && input?.headers) mergeHeaders(input.headers);
    if (init?.headers) mergeHeaders(init.headers);

    let data = undefined;
    if (init?.body !== undefined && init?.body !== null && method !== 'GET' && method !== 'HEAD') {
      if (typeof init.body === 'string') {
        const ct = String(headers['Content-Type'] || headers['content-type'] || '');
        if (ct.includes('application/json') || init.body.trim().startsWith('{') || init.body.trim().startsWith('[')) {
          try {
            data = JSON.parse(init.body);
            if (!ct) headers['Content-Type'] = 'application/json';
          } catch {
            data = init.body;
          }
        } else {
          data = init.body;
        }
      } else {
        data = init.body;
      }
    }

    const isArtworkOrBinary = rawUrl.startsWith('/api/music/artwork-proxy') || rawUrl.startsWith('/api/music/song-download');

    try {
      const nativeRes = await CapacitorHttp.request({
        url: fullUrl,
        method,
        headers,
        data,
        responseType: isArtworkOrBinary ? 'blob' : 'text',
        connectTimeout: 15000,
        readTimeout: 25000,
      });

      const resHeaders = new Headers();
      if (nativeRes?.headers && typeof nativeRes.headers === 'object') {
        Object.entries(nativeRes.headers).forEach(([k, v]) => {
          if (v === undefined || v === null) return;
          const lower = k.toLowerCase();
          // Strip transfer/encoding headers since CapacitorHttp already decodes body
          if (lower === 'content-encoding' || lower === 'content-length' || lower === 'transfer-encoding') {
            return;
          }
          resHeaders.set(k, Array.isArray(v) ? v.join(', ') : String(v));
        });
      }

      const contentType = resHeaders.get('content-type') || '';
      const status = Number(nativeRes?.status) || 200;

      if (status === 204 || status === 304) {
        return new Response(null, { status, headers: resHeaders });
      }

      if (isArtworkOrBinary || isBinaryContentType(contentType)) {
        const bytes =
          typeof nativeRes?.data === 'string'
            ? base64ToUint8Array(nativeRes.data)
            : new Uint8Array();
        return new Response(bytes, { status, headers: resHeaders });
      }

      const bodyText =
        typeof nativeRes?.data === 'string'
          ? nativeRes.data
          : JSON.stringify(nativeRes?.data ?? '');
      if (!resHeaders.has('content-type') && typeof nativeRes?.data === 'object') {
        resHeaders.set('content-type', 'application/json');
      }
      return new Response(bodyText, { status, headers: resHeaders });
    } catch (err) {
      // Fallback to standard fetch in case a plugin call fails unexpectedly
      try {
        return await originalFetch(fullUrl, init);
      } catch {
        throw err;
      }
    }
  };
}
