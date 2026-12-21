import { Inter } from 'next/font/google';
import './globals.css';
import { AuthProvider } from './context/AuthContext';
import { MusicPlayerProvider } from './context/MusicPlayerContext';
import { PwaInstallProvider } from './context/PwaInstallContext';
import GlobalMusicPlayer from './components/music/player/GlobalMusicPlayer';
import { PushNotificationRuntime } from './components/auth/PushNotificationPrompt';
import OfflineRuntime from './components/common/OfflineRuntime';
import TwaUpdateGate from './components/common/TwaUpdateGate';
import BackgroundActivityModal from './components/common/BackgroundActivityModal';
import MobileInstallPrompt from './components/common/MobileInstallPrompt';
import CapacitorRuntime from './components/common/CapacitorRuntime';

const inter = Inter({ subsets: ['latin'] });

export const metadata = {
  title: 'GaneshSpace Music - Music Player',
  description:
    'Trending Indian hits, lossless artwork matching, synced lyrics, playlists, and persistent playback.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'GaneshSpace Music',
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icons/icon-192x192.png', type: 'image/png', sizes: '192x192' },
      { url: '/icons/icon-512x512.png', type: 'image/png', sizes: '512x512' },
    ],
    shortcut: '/favicon.ico',
    apple: [
      { url: '/icons/icon-152x152.png', sizes: '152x152', type: 'image/png' },
      { url: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
  },
};

export const viewport = {
  themeColor: '#121212',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192x192.png" />
        <link rel="apple-touch-icon" href="/icons/icon-192x192.png" />
        <meta name="theme-color" content="#121212" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      </head>
      <body className={`bg-[#121212] text-white min-h-screen ${inter.className}`} suppressHydrationWarning>
        <CapacitorRuntime />
        <PwaInstallProvider>
          <AuthProvider>
            <MusicPlayerProvider>
              {children}
              <GlobalMusicPlayer />
              <PushNotificationRuntime />
              <OfflineRuntime />
              <TwaUpdateGate />
              <BackgroundActivityModal />
              <MobileInstallPrompt />
            </MusicPlayerProvider>
          </AuthProvider>
        </PwaInstallProvider>
      </body>
    </html>
  );
}
