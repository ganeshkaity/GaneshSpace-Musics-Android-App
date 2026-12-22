<div align="center">
  <img src="public/icons/musics_logo.png" alt="GaneshSpace Music" width="84" height="84" />
  <h1>GaneshSpace Music</h1>
  <p>Cross-platform music streaming experience for Android and the Web, featuring native background audio, synced lyrics, smart radio queues, and Firebase cloud sync.</p>

  <p>
    <a href="https://github.com/ganeshkaity/GaneshSpace-Musics/releases/latest">
      <img src="https://img.shields.io/badge/Android_APK-v2.4_(Build_13)-1ED760?style=flat-square&logo=android&logoColor=000000" alt="Android APK v2.4" />
    </a>
    <a href="https://ganeshspacemusics.vercel.app">
      <img src="https://img.shields.io/badge/Web_App-Live-121212?style=flat-square&logo=vercel&logoColor=FFFFFF" alt="Web App Live" />
    </a>
    <img src="https://img.shields.io/badge/Android-7.0%2B_(API_24--35)-121212?style=flat-square" alt="Android API 24-35" />
  </p>

  <p>
    <a href="https://ganeshspacemusics.vercel.app">Web App</a> &nbsp;&middot;&nbsp;
    <a href="https://github.com/ganeshkaity/GaneshSpace-Musics/releases/latest">Download APK</a> &nbsp;&middot;&nbsp;
    <a href="CAPACITOR_ARCHITECTURE.md">Architecture Docs</a> &nbsp;&middot;&nbsp;
    <a href="https://ganeshspacemusics.vercel.app/privacy-policy">Privacy Policy</a>
  </p>
</div>

---

## Overview

**GaneshSpace Music** runs as two coordinated clients backed by a single Firebase project and Vercel API layer:

- **Android App (Capacitor 7 + Kotlin Media3):** Standalone APK compiled from a static Next.js 14 export with an authoritative native `ExoPlayer` `MediaSessionService`, native Firebase Cloud Messaging (`FirebaseMessagingService`), native Android `SpeechRecognizer` voice search, `MediaStore` share-card saving, and Credential Manager Google Sign-In.
- **Web App & PWA (Next.js 14 + Vercel):** Full browser and installable Progressive Web App hosted at [`ganeshspacemusics.vercel.app`](https://ganeshspacemusics.vercel.app), serving the shared `/api/*` backend, web push notifications via service worker, admin dashboard, and mobile deep-link handoff to the Android app.

---

## Tech Stack

<p align="left">
  <img src="https://skillicons.dev/icons?i=nextjs,react,tailwind,js,kotlin,androidstudio,firebase,vercel,nodejs,git,github&theme=dark" alt="Tech Stack" />
</p>

| Layer | Technologies |
| --- | --- |
| Frontend UI | Next.js `14.2`, React `18.2`, Tailwind CSS `3.4`, Lucide Icons |
| Android Shell & Bridge | Capacitor `7.6`, Kotlin `2.0.21`, Android System WebView (`minSdk 24`, `targetSdk 35`) |
| Native Audio Engine | AndroidX Media3 `1.5.1` (`ExoPlayer`, `HLS`, `MediaSessionService`) |
| Native Services | Firebase Messaging (FCM), Android Credential Manager, `SpeechRecognizer`, `MediaStore`, `FileProvider` |
| Backend & Hosting | Vercel Serverless `/api/*` routes, Node.js `22`, Next.js App Router |
| Auth & Database | Firebase Authentication (Email/Password, Google, Phone), Cloud Firestore |
| Web / PWA | Web App Manifest, Service Worker (`firebase-messaging-sw.js`), Web Push (VAPID) |
| Build Tooling | Gradle `8.11.1`, AGP `8.7.2`, JDK `22`, Electron (optional desktop wrapper scripts) |

---

## Platforms

| Platform | URL / Identifier | Version | Notes |
| --- | --- | --- | --- |
| Web & PWA | [`ganeshspacemusics.vercel.app`](https://ganeshspacemusics.vercel.app) | Continuous (Vercel) | Installable PWA, Web Push, Admin Panel, shared `/api/*` backend, Android phone **Open in App** deep-link prompt |
| Android APK | `com.ganeshspace.musics` | `v2.4` (`versionCode 13`) | Native Media3 background playback, native FCM, native voice search, native Share Sheet & Gallery saving |

---

## Core Features

### Playback & Audio
- **Uninterrupted background playback** powered by AndroidX Media3 `ExoPlayer` with `WAKE_MODE_NETWORK`, audio focus handling, and automatic pause on headphone disconnect (`AUDIO_BECOMING_NOISY`).
- **Adaptive streaming** across `96kbps`, `160kbps`, and `320kbps` (MP3/AAC/M4A/HLS).
- **Lock-screen & notification media controls** with album artwork and queue persistence across screen-off and recents swipe-away.
- **Autonomous queue replenishment** directly from `MusicPlaybackService` via `POST /api/music/queue/next` even when the UI is suspended.
- **Screen-off listening history** tracked natively with `SystemClock.elapsedRealtime()` and synced into **Continue Listening** and listening stats when returning to the app.
- Playback queue controls (Play Next, add, reorder, remove), shuffle, repeat (`off` / `all` / `one`), playback speed (`0.25x`–`10x`), and sleep timer.

### Discovery, Lyrics & Search
- Personalized Home feed tailored by selected languages and artists (trending tracks, moods, new releases, curated playlists).
- Dedicated views for **Song Details** (enlarged artwork, flat credits, synced lyrics, YouTube video fallback), **Albums**, **Artists** (3-dot track menu, vignette discography loader), **Playlists**, **Moods**, and **Languages**.
- Instant search autocomplete with history and multi-language **Voice Search** (**Auto / IN**, **Hindi**, **Bengali**, **English**) powered natively by Android `SpeechRecognizer`.

### Library, Profile & Analytics
- Save **Favorite Songs**, **Follow Artists**, and create/edit/reorder/share custom **Playlists**.
- Minimal **Profile** page with dynamic **A–Z** editorial header and avatar color palettes synced to the Android status bar.
- **Analytics** dashboard displaying Favorite Songs, Playlists, Recently Played, Followed Artists, Library Breakdown bar, 7-Day Play Activity chart, Top Artists, Language Mix, and Total Visits counter.

### Sharing, Notifications & Accounts
- Canvas-generated **Share Cards** (`9:16`, `1:1`, `16:9` across Card, Poster, and Paper styles) shared via native Android `FileProvider` directly to **WhatsApp**, **Instagram**, **Facebook**, or saved straight to **Gallery** (`Pictures/GaneshSpace Music`).
- Share links always resolve to the live domain (`https://ganeshspacemusics.vercel.app`).
- **Native FCM push notifications** (Android) and **Web Push** (PWA) for new song drops, mixes, and mood alerts with tap-to-open deep links.
- No unsolicited startup permission popups; notifications and microphone access are requested in context.
- Authentication via **Email & Password**, native **Google Sign-In**, and **Phone**, plus optional email **2FA OTP**, email verification, and account linking.
- Edge-to-edge **Android 7–15+** adaptive status and navigation bar color transitions, keyboard inset handling, and in-app update checks.

---

## Architecture

```text
+-----------------------------------------------------------------------+
|                       GaneshSpace Music APK                           |
|  Next.js 14 Static Export (`out/` -> assets/public)                   |
|    ├── UI, Theme (#121212 / #1ED760), Pages (34 static routes)        |
|    ├── Firebase Auth & Firestore Client SDK                           |
|    ├── capacitorApiShim.js  ──► OkHttp POST/GET (bypasses CORS)       |
|    └── MusicPlayerContext.js ──► delegates exclusively to native      |
|                                                                       |
|  Capacitor 7 Kotlin Bridge (`com.ganeshspace.musics`)                 |
|    ├── MainActivity.kt          (edge-to-edge bars, deep links, RSC)  |
|    ├── NativeMusicPlayerPlugin  (MediaController, FCM, mic, gallery)  |
|    ├── NativeGoogleAuthPlugin   (Android Credential Manager)          |
|    ├── MusicPlaybackService     (Media3 ExoPlayer + auto-queue)       |
|    ├── MusicMessagingService    (FCM HTTP v1 + BigPicture tray)       |
|    └── MusicQueueStore          (SharedPreferences queue & history)   |
+------------------------------+-----------------------+----------------+
                               |                       |
                               ▼                       ▼
           https://ganeshspacemusics.vercel.app    Firebase Cloud
                 (/api/* serverless routes,        (Auth, Firestore,
                  web app, PWA, admin panel)        FCM HTTP v1)
```

---

## Repository Structure

```text
.
├── app/                          # Next.js 14 App Router UI & pages
│   ├── analytics/                # Listening metrics, charts & total visits
│   ├── components/               # Navbar, player, share modal, voice search, auth, legal
│   ├── context/                  # AuthContext, MusicPlayerContext, PwaInstallContext
│   ├── hooks/                    # Dominant cover color extraction & helpers
│   ├── lib/
│   │   ├── auth/                 # Auth settings & APK version defaults
│   │   ├── music/                # Firestore client, matchers & queue helpers
│   │   ├── native/               # API shim, plugin wrappers, status bar & route helpers
│   │   └── notifications/        # Native Android FCM & Web Push client
│   ├── musics/                   # Home, search, library, song, album, artist, playlist, mood, language
│   ├── profile/                  # Minimal profile with A-Z themes & saved playlists
│   ├── setting/                  # Linked providers, 2FA, push devices & battery settings
│   └── types/                    # Shared schemas, languages, moods & APP_VERSION
├── android/                      # Capacitor 7 Android project (Gradle + Kotlin)
│   └── app/src/main/java/com/ganeshspace/musics/
│       ├── MainActivity.kt
│       ├── MusicPlaybackService.kt
│       ├── MusicMessagingService.kt
│       ├── NativeMusicPlayerPlugin.kt
│       ├── NativeGoogleAuthPlugin.kt
│       ├── MusicQueueStore.kt
│       └── BatteryOptimizationHelper.kt
├── public/                       # App icons, manifest, service worker & assetlinks.json
├── capacitor.config.json
├── next.config.mjs
└── CAPACITOR_ARCHITECTURE.md     # Detailed migration & bridge documentation
```

> Server-only routes (`app/api`, `app/admin`), service-account credentials, and server secrets are intentionally excluded from the Capacitor Android workspace and APK bundle.

---

## Local Development & Build

### Prerequisites
- Node.js `22+` and npm `10+`
- JDK `21+` (tested with JDK `22`)
- Android SDK (`compileSdk 35`, `build-tools 36.1.0`)
- Valid `android/app/google-services.json` (Android + Web OAuth clients for `com.ganeshspace.musics`)
- `.env.local` configured with public Firebase keys

### Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Yes | Firebase Web API key |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Yes | Firebase Auth domain |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Yes | Firebase project ID |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Yes | Firebase storage bucket |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Yes | FCM sender ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Yes | Firebase app ID |
| `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` | Optional | Analytics measurement ID |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | Web Push | Public VAPID key for PWA push |
| `NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Yes | OAuth Web client ID for native Google Sign-In |
| `GS_KEYSTORE_PASSWORD` | Release Build | Keystore password for signing APKs |
| `GS_KEY_ALIAS` | Release Build | Keystore alias (defaults to `ganeshspace`) |

### Build Static Export & Android APKs (Windows PowerShell)

```powershell
# Install dependencies
npm install

# Build Next.js static export and copy assets into Android
npm run build
npx cap copy android

# Compile debug and signed release APKs
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:JAVA_HOME = "C:\Program Files\Java\jdk-22"
$env:GS_KEYSTORE_PASSWORD = "<your-keystore-password>"

Set-Location .\android
.\gradlew.bat :app:assembleDebug :app:assembleRelease --console=plain
```

Release output: `android/app/build/outputs/apk/release/app-release.apk`  
Debug output: `android/app/build/outputs/apk/debug/app-debug.apk`

---

## Links & Legal

- **Live Web App:** [https://ganeshspacemusics.vercel.app](https://ganeshspacemusics.vercel.app)
- **Android Releases:** [github.com/ganeshkaity/GaneshSpace-Musics/releases](https://github.com/ganeshkaity/GaneshSpace-Musics/releases)
- **Privacy Policy:** [/privacy-policy](https://ganeshspacemusics.vercel.app/privacy-policy)
- **Terms & Conditions:** [/terms](https://ganeshspacemusics.vercel.app/terms)
- **Data Deletion:** [/data-deletion](https://ganeshspacemusics.vercel.app/data-deletion)
- **Contact:** [/contact-us](https://ganeshspacemusics.vercel.app/contact-us)

---

<p align="center">
  Built by <a href="https://github.com/ganeshkaity">Ganesh Kaity</a>
</p>
