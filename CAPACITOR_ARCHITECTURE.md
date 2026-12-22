# GaneshSpace Music — Capacitor Android Architecture & Migration Report

This document describes the standalone **Capacitor 7** Android migration of **GaneshSpace Music** (`com.ganeshspace.musics`), isolated inside `d:\my workspace\Projects\GaneshSpace-Musics-Capacitor`.

The original web/TWA workspace (`d:\my workspace\Projects\GaneshSpace-Musics`) remains **completely untouched**, preserving Vercel deploy
ments and the normal browser version.

> **Runtime Note:** Capacitor renders the existing Next.js frontend inside **Android System WebView** (which uses the system Chromium engine). It does **not** launch the Chrome browser app as the runtime, and music playback does **not** depend on Chrome or the WebView lifecycle.

---

## 1. Version & Artifact Summary

| Property | Value |
| --- | --- |
| Package ID | `com.ganeshspace.musics` |
| App Name | `GaneshSpace Music` |
| Version Code | `13` (upgrades over `v2.3` / `12`, `v2.2` / `11`, `v2.1` / `10`, `v2.0` / `9`, `v1.9` / `8`, `v1.8` / `7`, and TWA `v1.7` / `6`) |
| Version Name | `2.4` |
| SDK Levels | `minSdk 24`, `compileSdk 35`, `targetSdk 35` |
| Signed Release APK | `GS_Music_v2.0.apk` (copy of `android/app/build/outputs/apk/release/app-release.apk`) — `22.89 MB` (`24,003,630` bytes) |
| Debug APK | `android/app/build/outputs/apk/debug/app-debug.apk` — `24.88 MB` (`26,090,442` bytes) |
| Signing Cert SHA-256 | `F4:5D:1D:C7:23:8A:32:83:A5:0F:97:E6:30:DE:BC:A8:A1:BB:6B:B9:97:CD:2E:A8:0B:9E:A5:B8:EE:78:BA:5F` (matches `public/.well-known/assetlinks.json`) |
| Signing Cert SHA-1 | `29:0E:D5:7E:62:DB:C9:F1:B2:B4:71:98:D7:65:11:97:28:43:FE:4F` |
| Admin Panel / API Routes Bundled | **None** (`0` entries under `assets/public/admin*` or `assets/public/api*`) |

---

## 2. High-Level Architecture

```text
Next.js 14 Static Export (`out/` -> `android/app/src/main/assets/public`)
  ├── Existing UI, themes, CSS, animations, pages (100% preserved)
  ├── Firebase Auth & Firestore client SDK (unchanged project/schema)
  ├── localStorage / IndexedDB / Cache Storage (origin: https://localhost)
  ├── `capacitorApiShim.js`: routes ONLY relative `/api/...` calls via native
  │     OkHttp (`CapacitorHttp.request`) -> https://ganeshspacemusics.vercel.app/api/...
  ├── `CapacitorRuntime.js`: lifecycle, back button, battery onboarding, permissions
  └── `MusicPlayerContext.js`: disables HTML5 `<audio>` + browser MediaSession inside
        Capacitor Android and delegates exclusively to `NativeMusicPlayer`

Capacitor 7 Bridge (`com.ganeshspace.musics`)
  ├── `MainActivity.kt`
  │     ├── `installSplashScreen()` + dark `#121212` flash-free background
  │     ├── `WindowInsetsControllerCompat` visible dynamic status bar + `#121212` nav bar (Android 7–15+ scrim insets + IME keyboard offset)
  │     ├── Registers `NativeMusicPlayerPlugin` & `NativeGoogleAuthPlugin`
  │     ├── `BridgeWebViewClient` serves static `_` templates for dynamic `[id]` routes
  │     └── Routes external links (`.apk`, GitHub, WhatsApp, Instagram, Facebook, intents) outward
  ├── `NativeMusicPlayerPlugin.kt` (`MediaController` bound to `MusicPlaybackService`)
  │     └── All `MediaController` access dispatched onto Android main looper
  ├── `NativeGoogleAuthPlugin.kt` (Android Credential Manager + `GoogleIdTokenCredential`)
  └── `BatteryOptimizationHelper.kt` (direct exemption -> MIUI -> App Info -> battery list)

Authoritative Native Audio Service
  └── `MusicPlaybackService.kt` (`androidx.media3.session.MediaSessionService`)
        ├── `ExoPlayer` + `DefaultHttpDataSource` (redirects enabled) + HLS support
        ├── `USAGE_MEDIA` / `AUDIO_CONTENT_TYPE_MUSIC` + automatic audio focus
        ├── `setHandleAudioBecomingNoisy(true)` (headphone disconnect pause)
        ├── `WAKE_MODE_NETWORK` (keeps CPU/Wi-Fi alive during playback)
        ├── `DefaultMediaNotificationProvider` (title, artist, album, artwork, lock-screen controls)
        ├── `MusicQueueStore.kt` (SharedPreferences snapshot for queue/state restoration)
        ├── Bounded playback error recovery (skips unavailable track, stops cleanly after cap)
        ├── Autonomous background queue replenishment (`POST /api/music/queue/next`)
        └── `onTaskRemoved()` keeps service alive while actively playing
```

---

## 3. Why Next.js Static Export + Targeted Native API Shim

- The app uses Next.js `14.2.35` App Router with `output: 'export'`, `trailingSlash: true`, and `images: { unoptimized: true }` so the full UI loads locally from APK assets with instant startup and offline resilience.
- The live Vercel deployment (`https://ganeshspacemusics.vercel.app`) hosts the existing `/api/...` routes, but does **not** return `Access-Control-Allow-Origin` headers for `https://localhost`.
- `CapacitorHttp.enabled` is kept **`false`** globally so Firebase Auth, Firestore, and media streams behave identically to standard web requests.
- `app/lib/native/capacitorApiShim.js` wraps `window.fetch` **only** for relative `/api/...` paths and routes them through native Android OkHttp (`CapacitorHttp.request`) to `https://ganeshspacemusics.vercel.app/api/...`, handling JSON, text, and binary/base64 artwork or downloads.
- Dynamic routes (`/musics/{song,album,artist,playlist,mood,language}/[id]` and `/language/[id]`) export a single static fallback template (`_`) via `generateStaticParams() { return [{ id: '_' }]; }` with `dynamicParams = false`. `MainActivity.kt` intercepts requests to those paths and serves `assets/public/.../_/index.html` (or `index.txt` for RSC payloads), while `useDynamicRouteId()` reads the real ID from the live pathname.
- Admin routes (`app/admin`), API routes (`app/api`), `app/components/admin`, `app/lib/admin`, `app/lib/music/firebaseAdmin.js`, `app/lib/notifications/pushService.js`, and `firebase-service-account.json` are excluded from the Capacitor workspace and APK.

---

## 4. `NativeMusicPlayer` Plugin Interface

**Methods:**

- `initialize()` — connects `MediaController` to `MusicPlaybackService` and returns initial state.
- `setQueue({ tracks, startIndex, startPositionMs, autoPlay, repeatMode, shuffle, playbackRate, volume, muted })`
- `addToQueue({ tracks })`
- `insertNext({ track })`
- `removeFromQueue({ index })`
- `reorderQueue({ fromIndex, toIndex })`
- `updateTrackUrl({ trackId, track })` — replaces queued URLs without interrupting the active track unless the active item still uses the `"about:blank"` placeholder URI.
- `setQueueContext({ contextJson })` — persists recommendation/radio context for autonomous native replenishment.
- `play({ index? })`, `pause()`, `resume()`, `stop()`
- `next()`, `previous()`, `seekTo({ positionMs })`
- `setRepeatMode({ mode })`, `setShuffleMode({ enabled })`, `setVolume({ volume, muted })`, `setPlaybackRate({ rate })`
- `getCurrentState()`, `getCurrentTrack()`, `getQueue()`
- `getAppInfo()`, `getBatteryStatus()`, `openBatterySettings()`, `getNotificationPermissionStatus()`, `requestNotificationPermission()` (with `@PermissionCallback`), `setSystemBarColor({ color, navColor })`, `shareContent({ title, text, imageBase64, fileName, mimeType, targetPackage })`

**Events:**

- `playbackStateChanged`, `bufferingChanged`, `currentTrackChanged`, `playbackCompleted`, `playbackError`, `positionChanged`, `durationChanged`, `queueChanged`, `queueNeedsMoreItems`, `batteryStatusChanged`

---

## 5. Previous Audio / Automatic Next-Song Bug — Diagnosis & Fix

### Issues Found in the Original Browser Audio Implementation

1. Dual-deck HTML5 ping-pong / `AudioContext` transitions increased complexity and suffered browser background throttling when screen turned off under Chrome/TWA.
2. Async URL enrichment, stale closures, and duplicate/churning `MediaSession` handlers risked skipped transitions or lost lock-screen controls.
3. Inside Capacitor Android, WebView suspension can throttle JavaScript timers and `ended` events even when the app has battery exemption.

### Fixes Implemented

- **Browser/web version (already fixed in the original workspace):** refactored to a single native `<audio>` element with synchronous `onEnded`, pre-resolved URLs for upcoming tracks, in-memory quality fallback before network retry, and once-registered `MediaSession` handlers.
- **Capacitor Android APK:** HTML5 `<audio>` is **not mounted** and browser `MediaSession` is disabled whenever `canUseNativeMusicPlayer()` is true (single authoritative engine, zero duplicate players). Track progression runs natively inside ExoPlayer's `MediaItem` playlist with `WAKE_MODE_NETWORK`, independent of JavaScript timers.
- **Playback error handling (`v1.9`):** Removed the 5-second retry loop and automatic next-song skip on error in both `MusicPlaybackService.kt` and `MusicPlayerContext.js`. Normal song-end autoplay continues automatically; on actual playback errors, playback stops cleanly on the current track and surfaces a warning box with **Allow Background Permission** (when restricted) and **YouTube**. No battery warning is shown on the Player page by default.
- **Thread-safety fix (caught during review):** all `MediaController` reads/commands and future callbacks in `NativeMusicPlayerPlugin.kt` are explicitly dispatched onto the Android main looper (`mainHandler`) to prevent `Player is accessed on the wrong thread` crashes from Capacitor's background plugin thread.
- **Foreground re-sync:** `onVisibilityChange` in `MusicPlayerContext.js` queries `NativeMusicPlayer.getQueue()` and `getCurrentState()` when returning from screen-off/background so any tracks advanced or replenished natively appear immediately in the UI.

---

## 6. Background Queue Replenishment

- `MusicPlaybackService.kt` checks remaining tracks on `onMediaItemTransition` and `STATE_ENDED`.
- When `<= 5` tracks remain (and `repeatMode != ONE` and `radioEnabled == true`), it both notifies the active WebView (`queueNeedsMoreItems`) **and** posts directly to `POST https://ganeshspacemusics.vercel.app/api/music/queue/next` on a background thread using the persisted recommendation context (`seedSong`, `excludeIds`, `excludeTitles`, `followedArtists`, `selectedArtists`, `preferredLanguages`, `artworkSource`, `audioQuality`).
- This preserves the exact server-side recommendation scoring algorithm even while the WebView is suspended.

---

## 7. Files Created & Modified (Capacitor Workspace Only)

### Created

- `capacitor.config.json`
- `app/lib/native/capacitorApiShim.js`
- `app/lib/native/dynamicRouteId.js`
- `app/lib/native/statusBarColor.js` (layered priority status-bar color sync for `<meta name="theme-color">` and Android)
- `app/lib/native/nativeMusicPlayer.js`
- `app/components/common/CapacitorRuntime.js`
- `app/musics/{song,album,artist,playlist,mood,language}/[id]/ClientPage.js` (6 wrappers)
- `android/` full Capacitor Android project (Gradle, manifest, icons, resources)
- `android/app/src/main/java/com/ganeshspace/musics/MainActivity.kt`
- `android/app/src/main/java/com/ganeshspace/musics/MusicPlaybackService.kt`
- `android/app/src/main/java/com/ganeshspace/musics/NativeMusicPlayerPlugin.kt`
- `android/app/src/main/java/com/ganeshspace/musics/NativeGoogleAuthPlugin.kt`
- `android/app/src/main/java/com/ganeshspace/musics/MusicQueueStore.kt`
- `android/app/src/main/java/com/ganeshspace/musics/BatteryOptimizationHelper.kt`
- `signing/android.keystore` (copied for release/debug consistent signing)
- `CAPACITOR_ARCHITECTURE.md`

### Modified

- `next.config.mjs` (`output: 'export'`, `trailingSlash: true`, `images: { unoptimized: true }`)
- `package.json` / `package-lock.json`
- `app/layout.js` (mounts `<CapacitorRuntime />`)
- `app/context/MusicPlayerContext.js` (authoritative native bridge + foreground `visibilitychange` re-sync)
- `app/context/AuthContext.js` (native `NativeGoogleAuth` + `signInWithCredential` for Google login on Android)
- `app/components/common/BackgroundActivityModal.js` (hides Chrome step in Capacitor, routes button to native battery settings)
- `app/components/music/ShareModal.js` & `app/hooks/music/useDominantColor.js` (artwork proxy via `window.fetch` -> blob URL)
- `app/lib/auth/authSettings.js` (`DEFAULT_LATEST_APK_VERSION_CODE = 13`, `DEFAULT_LATEST_APK_VERSION_NAME = '2.4'`)
- `app/types/music.js` (`APP_VERSION = '2.4'`)
- `app/musics/{song,album,artist,playlist,mood,language}/[id]/page.js` & `app/language/[id]/page.js` (`generateStaticParams` fallback)
- `app/success/page.js` & `app/app-update/success/page.js` (client fetch to `/api/auth/settings` instead of `force-dynamic` server read)

### Removed from Capacitor Workspace

- `app/admin/`, `app/api/`, `app/components/admin/`, `app/lib/admin/`
- `app/lib/music/firebaseAdmin.js`, `app/lib/notifications/pushService.js`
- `firebase-service-account.json`, non-`NEXT_PUBLIC_*` server keys from `.env.local`
- Leftover TWA `shortcut_*` drawables inside `android/app/src/main/res/drawable*` (caused AAPT link error for missing `color/shortcut_background`)

---

## 8. Dependencies

### Added

- `@capacitor/core@^7.6.11`
- `@capacitor/android@^7.6.11`
- `@capacitor/app@^7.1.2`
- `@capacitor/splash-screen@^7.0.5`
- `@capacitor/cli@^7.6.11` (`devDependencies`)
- Android native (Gradle): `androidx.media3:media3-exoplayer:1.5.1`, `media3-exoplayer-hls:1.5.1`, `media3-session:1.5.1`, `media3-common:1.5.1`, `com.google.guava:guava:33.3.1-android`, `androidx.credentials:credentials:1.3.0`, `credentials-play-services-auth:1.3.0`, `com.google.android.libraries.identity.googleid:googleid:1.1.1`, `kotlin-gradle-plugin:2.0.21`

### Existing Retained

- `next@^14.1.0` (14.2.35 installed), `react@^18.2.0`, `react-dom@^18.2.0`, `firebase@^10.8.0`, `lucide-react@^0.344.0`, `tailwindcss@^3.4.1`, `autoprefixer`, `postcss`, etc.

---

## 9. Important Setup Notes & Limitations

1. **Native Google Sign-In configuration status:**
   - `android/app/google-services.json` (with both Android `client_type: 1` bound to SHA-1 `290ed57e62dbc9f1b2b47198d76511972843fe4f` and Web `client_type: 3`) and `NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID` (`620153617060-o02ba7s4ka53bp0ik57vclo25b09bmo5.apps.googleusercontent.com`) are configured and compiled into both APKs (`default_web_client_id` generated by `processReleaseGoogleServices`).
2. **One-time re-login after migrating from TWA:**
   - The TWA ran under `https://ganeshspacemusics.vercel.app`, whereas Capacitor serves assets from `https://localhost`. WebView storage (localStorage, IndexedDB, Firebase Auth session) is isolated per origin, so existing users upgrading from TWA v1.7 will sign in once on v1.8; all Firestore cloud data remains intact.
3. **App Update Alert Rollout:**
   - Because this APK is `versionCode 13` / `versionName "2.4"`, update your Firestore **Admin Panel -> Settings** (on the live web admin panel) to `latestApkVersionCode: 13`, `latestApkVersionName: "2.4"`, and set `apkDownloadUrl` to the uploaded `GS_Music_v2.4.apk` release URL so `v2.3` (`versionCode 12`) and older users receive the update prompt.
   - `TwaUpdateGate.js` now awaits `NativeMusicPlayer.getAppInfo()` directly inside Capacitor Android before comparing `versionCode` (fixes the race condition where the app falsely redirected as legacy `v1`).
4. **Physical device testing not yet executed:**
   - Compilation, static export, asset bundling, `zipalign`, and `apksigner` verification all passed locally. On-device tests (UI parity, screen-off multi-track playback, lock-screen/notification/headphone controls, OEM battery settings dialogs, network interruption recovery, and Google Sign-In after OAuth setup) still need to be verified on a real Android phone.
5. **Optional Background Activity & Notification Flow (`v1.9`):**
   - No automatic startup battery popup or automatic system notification prompt on launch. After login, the full-screen **Turn on notifications** consent panel triggers the native Android 13+ permission dialog when the user taps **Turn on notifications**. Optional **Background Activity / Battery Settings** controls remain accessible inside **Profile** and **Settings**. Next version after `1.9` will be **`2.0`** (`versionCode 9`).
6. **Keystore security:**
   - Release signing reads `GS_KEYSTORE_PASSWORD` and `GS_KEY_ALIAS` environment variables (with local fallback matching `signing/android.keystore`). Always supply `GS_KEYSTORE_PASSWORD` in CI/production environments.

---

## 10. Exact Rebuild Commands (Windows PowerShell)

```powershell
# 1. Build Next.js static export & sync web assets into Capacitor Android
Set-Location 'd:\my workspace\Projects\GaneshSpace-Musics-Capacitor'
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npx cap copy android
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# 2. Compile Debug + Signed Release APKs
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:JAVA_HOME = "C:\Program Files\Java\jdk-22"
$env:GS_KEYSTORE_PASSWORD = "<your-keystore-password>"
Set-Location 'd:\my workspace\Projects\GaneshSpace-Musics-Capacitor\android'
.\gradlew.bat :app:assembleDebug :app:assembleRelease

# 3. Verify alignment, signature & version metadata
$bt = "$env:LOCALAPPDATA\Android\Sdk\build-tools\36.1.0"
$apk = 'd:\my workspace\Projects\GaneshSpace-Musics-Capacitor\android\app\build\outputs\apk\release\app-release.apk'
& "$bt\zipalign.exe" -c 4 $apk
& "$bt\apksigner.bat" verify --print-certs $apk
& "$bt\aapt2.exe" dump badging $apk | Select-String '^package:'
```
