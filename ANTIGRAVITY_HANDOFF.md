# Antigravity Context & Handoff — GaneshSpace Music (Capacitor Android)

Read this file first in any new conversation inside `d:\my workspace\Projects\GaneshSpace-Musics-Capacitor` to have full context without re-investigating the project.

---

## 1. Workspaces (CRITICAL — Keep Separate)

| Workspace | Purpose | Rule |
| --- | --- | --- |
| `d:\my workspace\Projects\GaneshSpace-Musics-Capacitor` | **ACTIVE** — Standalone Capacitor 7 Android APK (Next.js static export + Kotlin Media3) | Make all Android app changes here. |
| `d:\my workspace\Projects\GaneshSpace-Musics` | Live Website + Vercel `/api/*` backend + Admin Panel + old TWA | **Do NOT modify** when working on the Capacitor app unless the user explicitly asks to change the web/admin backend. |

- **No Admin Panel in the APK:** `app/admin`, `app/api`, `app/components/admin`, `app/lib/admin`, `app/lib/music/firebaseAdmin.js`, `app/lib/notifications/pushService.js`, `firebase-service-account.json`, and server-only `.env.local` keys are intentionally excluded from this workspace and APK.
- **Live API Backend:** The APK calls `https://ganeshspacemusics.vercel.app/api/...` through `app/lib/native/capacitorApiShim.js` (using native OkHttp `CapacitorHttp.request` to bypass CORS because Vercel API responses omit `Access-Control-Allow-Origin`). `CapacitorHttp.enabled` stays `false` globally so Firebase & audio streaming remain untouched.

---

## 2. Strict User Rules & Design Preferences

1. **Preserve UI & theme:** Keep GaneshSpace Music's `#121212` dark background and `#1ed760` accent. **Avoid** boxy container cards, pill/capsule buttons, neon colors, extra clutter, or generic "AI slop" layouts. Use clean flat rows, hairline dividers, and simple icon buttons.
2. **Version numbering rule:** After `1.9`, the next version is **`2.0`** (NOT `1.10`). Always increment `versionCode` and `versionName` together in:
   - `android/app/build.gradle`
   - `android/app/src/main/java/com/ganeshspace/musics/NativeMusicPlayerPlugin.kt` (`getAppInfo` fallback)
   - `android/app/src/main/java/com/ganeshspace/musics/MusicPlaybackService.kt` (`UserAgent`)
   - `app/lib/auth/authSettings.js` (`DEFAULT_LATEST_APK_VERSION_CODE`, `DEFAULT_LATEST_APK_VERSION_NAME`)
   - `app/types/music.js` (`APP_VERSION`)
   - `CAPACITOR_ARCHITECTURE.md`
3. **Release notes on every version bump:** Whenever you build a new version, always provide ready-to-paste **GitHub Release Notes markdown** in your reply.
4. **No Install App buttons in the APK:** Keep them removed from Login, Signup, Slide Menu Bar, Home footer, Profile, and guard `MobileInstallPrompt.js` with `isCapacitorNative()`.
5. **No startup permission popups:** Do **not** auto-show battery optimization consent or auto-trigger the system `POST_NOTIFICATIONS` prompt on app launch.
6. **Honesty about runtime & testing:** Capacitor renders the UI in **Android System WebView** (not the Chrome app, though Chromium engine). Never claim physical on-device behavior was verified unless actually run on a device.

---

## 3. Current Release State (`v2.0` / Build `9`)

| Property | Value |
| --- | --- |
| Package ID | `com.ganeshspace.musics` |
| App Name | `GaneshSpace Music` |
| Current Version | `2.0` (`versionCode 9`) — next build will be `2.1` (`versionCode 10`) unless major |
| SDK Levels | `minSdk 24`, `compileSdk 35`, `targetSdk 35` |
| Release APK | `GS_Music_v2.0.apk` (`22.89 MB`, `24,003,630` bytes) |
| Debug APK | `android/app/build/outputs/apk/debug/app-debug.apk` (`24.88 MB`, `26,090,442` bytes) |
| Keystore | `signing/android.keystore` (env vars: `GS_KEYSTORE_PASSWORD`, `GS_KEY_ALIAS` default `ganeshspace`) |
| Cert SHA-256 | `F4:5D:1D:C7:23:8A:32:83:A5:0F:97:E6:30:DE:BC:A8:A1:BB:6B:B9:97:CD:2E:A8:0B:9E:A5:B8:EE:78:BA:5F` |
| Cert SHA-1 | `29:0E:D5:7E:62:DB:C9:F1:B2:B4:71:98:D7:65:11:97:28:43:FE:4F` |
| Firebase Project | `starkbankingsolution` (number `620153617060`) |
| GitHub Releases | `https://github.com/ganeshkaity/GaneshSpace-Musics/releases` |
| Live Admin Settings | `https://ganeshspacemusics.vercel.app/admin/settings` |

- `signing/android.keystore` matches `public/.well-known/assetlinks.json` SHA-256, so APKs upgrade cleanly in-place over `v1.9`, `v1.8`, and TWA `v1.7`.
- `android/app/google-services.json` contains **both** the Android OAuth client (`client_type: 1`, SHA-1 `290ed57e62dbc9f1b2b47198d76511972843fe4f`) and Web OAuth client (`client_type: 3`, `620153617060-o02ba7s4ka53bp0ik57vclo25b09bmo5.apps.googleusercontent.com`). `.env.local` also has `NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID` set.
- `next build` exports **34/34** static pages (including `/analytics` and 7 dynamic `_` fallback routes).

---

## 4. Architecture & Key Files

### Frontend (`app/`)
- `app/lib/native/capacitorApiShim.js` — routes only relative `/api/...` calls through native OkHttp (`CapacitorHttp.request`) to Vercel; leaves Firebase/streams untouched.
- `app/lib/native/nativeMusicPlayer.js` — registers `NativeMusicPlayer` and `NativeGoogleAuth` plugins + track serialization helpers.
- `app/lib/native/dynamicRouteId.js` — resolves real `[id]` from live pathname when static export renders `_` fallback template.
- `app/lib/native/statusBarColor.js` — layered priority manager (`page` < `player` < `lyrics` < `modal`) updating `<meta name="theme-color">` and calling `NativeMusicPlayer.setSystemBarColor`.
- `app/components/common/CapacitorRuntime.js` — initializes API shim, `#121212` status bar, `getAppInfo()` sync, hardware back button (minimizes player/lyrics -> navigates back -> `App.minimizeApp()` without stopping music), and `appStateChange` battery re-check. **No auto startup popups.**
- `app/components/common/TwaUpdateGate.js` — awaits `NativeMusicPlayer.getAppInfo()` directly inside Capacitor before checking against `/api/auth/settings` (fixed race condition where app falsely redirected as `versionCode = 1`).
- `app/components/auth/PushNotificationPrompt.js` — inside Capacitor Android, waits until **logged in** (`uid`) + cookie consent, then shows full-screen **Turn on notifications** modal; tapping **Turn on notifications** invokes native Android 13+ dialog via `NativeMusicPlayer.requestNotificationPermission()`.
- `app/components/common/BackgroundActivityModal.js` — optional manual battery guide modal (hides Chrome step in Capacitor). Accessible from **Profile → More → Battery Settings**, **Settings → Background Activity**, and **Player error banner** (when restricted).
- `app/context/MusicPlayerContext.js` — disables HTML5 `<audio>` & browser MediaSession inside Capacitor Android; delegates exclusively to `NativeMusicPlayer`; syncs `getQueue()` + `getCurrentState()` on `visibilitychange`; **no 5-second retry or auto-next-on-error**.
- `app/components/music/player/GlobalMusicPlayer.js` — dynamic status bar sync for expanded Player & Lyrics; **no default battery warning** during normal playback; shows warning box with **Allow Background Permission** (if restricted) + **YouTube** button only when `playbackError` occurs.
- `app/components/music/ShareModal.js` — uses native `NativeMusicPlayer.shareContent` (Android `FileProvider` + `Intent.ACTION_SEND`) for image/link/both; single button each for **WhatsApp**, **Instagram**, and **Facebook**.
- `app/components/music/MusicNavbar.js` — slide menu bar includes **Analytics** (`/analytics`); **Install App** and dead `/admin` links removed.
- `app/profile/page.js` — minimal Spotify-inspired flat layout (`#163a2a` emerald-to-`#121212` header + synced status bar), circular avatar, likes/following count, minimal controls (`Edit`, `Settings`, `Analytics`, `More`), and **saved manual playlists only** (auto-created playlists filtered out).
- `app/analytics/page.js` — listening snapshot & lightweight SVG/CSS graphs from real user data (Favorite Songs, Your Playlists, Recently Played, Following Artists, Library Breakdown, 7-Day Play Activity, Top Artists, Language Mix, Recent Tracks, Following Artists grid).

### Native Android Kotlin (`android/app/src/main/java/com/ganeshspace/musics/`)
- `MainActivity.kt` — `installSplashScreen()`, registers both plugins, **visible Spotify-style status bar + `#121212` nav bar** scrims (Android 7–15+ edge-to-edge safe + IME keyboard offset + `260ms` `ValueAnimator.ofArgb` crossfade + automatic white/dark icon contrast), `BridgeWebViewClient` serving `_` templates for dynamic routes and routing external links (`.apk`, GitHub, social, intents) outward.
- `MusicPlaybackService.kt` — authoritative AndroidX Media3 `ExoPlayer` + HLS + `MediaSessionService`, `DefaultMediaNotificationProvider`, `AUDIO_BECOMING_NOISY`, `WAKE_MODE_NETWORK`, `onTaskRemoved()` keep-playing while active, autonomous background queue replenishment (`POST /api/music/queue/next`). On `onPlayerError`: stops cleanly on current track (`playWhenReady = false`) and emits fatal error to UI (no auto-skip).
- `NativeMusicPlayerPlugin.kt` — `MediaController` bridge (all access dispatched strictly onto `mainHandler` main looper!), playback/queue methods, `getAppInfo()`, `getBatteryStatus()`, `openBatterySettings()`, `getNotificationPermissionStatus()`, `requestNotificationPermission()` with Capacitor `@PermissionCallback`, `setSystemBarColor()`, `shareContent()` (`FileProvider` + `ClipData` thumbnail + direct target app fallback to chooser).
- `NativeGoogleAuthPlugin.kt` — Android Credential Manager (`GetGoogleIdOption` + `GoogleIdTokenCredential`).
- `MusicQueueStore.kt` — SharedPreferences snapshot of queue, playback state, and recommendation context.
- `BatteryOptimizationHelper.kt` — direct exemption -> MIUI -> App Info -> battery list fallback chain.

---

## 5. Toolchain & Exact Rebuild Commands (Windows PowerShell)

- **Node:** `v22.18.0` / npm `10.9.3`
- **Java:** `C:\Program Files\Java\jdk-22` (set `$env:JAVA_HOME`)
- **Android SDK:** `$env:LOCALAPPDATA\Android\Sdk` (set `$env:ANDROID_HOME`; `build-tools\36.1.0`)
- **Gradle wrapper:** `8.11.1`, AGP `8.7.2`, Kotlin `2.0.21`, Media3 `1.5.1`

```powershell
# 1. Build Next.js static export & sync into Capacitor Android
$ws = 'd:\my workspace\Projects\GaneshSpace-Musics-Capacitor'
Set-Location $ws
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npx cap copy android
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# 2. Compile Debug + Signed Release APKs
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:JAVA_HOME = "C:\Program Files\Java\jdk-22"
$env:GS_KEYSTORE_PASSWORD = "<keystore-password>"
Set-Location "$ws\android"
.\gradlew.bat :app:assembleDebug :app:assembleRelease --console=plain
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# 3. Copy & verify release APK (update version filename as needed)
$dst = "$ws\GS_Music_v2.0.apk"
Copy-Item -LiteralPath "$ws\android\app\build\outputs\apk\release\app-release.apk" -Destination $dst -Force
$bt = "$env:LOCALAPPDATA\Android\Sdk\build-tools\36.1.0"
& "$bt\zipalign.exe" -c 4 $dst
& "$bt\apksigner.bat" verify --print-certs $dst
& "$bt\aapt2.exe" dump badging $dst | Select-String '^package:'
```

---

## 6. Known Limitations / Things to Keep in Mind

1. **TWA v1.7 -> Capacitor origin switch:** TWA used `https://ganeshspacemusics.vercel.app`; Capacitor uses `https://localhost`. Users upgrading from `v1.7` sign in once; cloud Firestore data is unaffected.
2. **Release rollout:** After verifying a new APK on a physical Android phone and uploading it to GitHub Releases, update live web **Admin Panel → Settings** (`APK Download link`, `Minimum Required Version Code`, `Latest Version Label`).
3. **Harmless Kotlin warning:** `NativeMusicPlayerPlugin.kt` logs a deprecation warning on `info.versionCode` inside the API < 28 branch of `getAppInfo()` (guarded by `Build.VERSION.SDK_INT >= P`).
4. **Device testing checklist:** UI parity, dynamic status bar color sync across Player/Lyrics/Song/Album/Artist/Playlist/Library/Mood/Language, keyboard insets, post-login notification prompt, Google Sign-In, screen-off multi-track autoplay, lock-screen/headphone controls, native `shareContent` to WhatsApp/Instagram/Facebook, Profile saved playlists filter, Analytics graphs, and verifying no false `/app-update` redirect.
5. **More detailed architecture docs:** See `CAPACITOR_ARCHITECTURE.md` in the same folder.
