import React from 'react';
import OfflineView from '../components/common/OfflineView';

export const metadata = {
  title: 'You Are Offline - GaneshSpace Music',
  description: 'No internet connection detected. Check your network and try again.',
};

export default function OfflinePage() {
  return <OfflineView mode="page" />;
}
