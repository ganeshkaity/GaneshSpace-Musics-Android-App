"use client";

import { usePathname, useParams } from 'next/navigation';

/**
 * Resolves the real dynamic route segment ID in both SSR/normal Next.js routing
 * and Capacitor static-exported fallback templates (where static param id === '_').
 */
export function useDynamicRouteId(segmentIndex = 2, fallback = '') {
  const params = useParams();
  const pathname = usePathname();

  const rawParam = params?.id ? decodeURIComponent(String(params.id)) : '';
  if (rawParam && rawParam !== '_') {
    return rawParam;
  }

  const activePath =
    pathname || (typeof window !== 'undefined' ? window.location.pathname : '');
  const parts = activePath.split('/').filter(Boolean);
  if (parts.length > segmentIndex && parts[segmentIndex] && parts[segmentIndex] !== '_') {
    try {
      return decodeURIComponent(parts[segmentIndex]);
    } catch {
      return parts[segmentIndex];
    }
  }

  return fallback;
}
