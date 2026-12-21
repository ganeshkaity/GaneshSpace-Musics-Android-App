"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useDynamicRouteId } from '../../lib/native/dynamicRouteId';

export default function LanguageShortcutClient() {
  const router = useRouter();
  const id = useDynamicRouteId(1, 'hindi');
  useEffect(() => {
    router.replace(`/musics/language/${encodeURIComponent(id || 'hindi')}`);
  }, [id, router]);
  return null;
}
