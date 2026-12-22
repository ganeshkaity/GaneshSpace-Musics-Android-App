package com.ganeshspace.musics

import android.animation.ValueAnimator
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.animation.AccelerateDecelerateInterpolator
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.core.graphics.ColorUtils
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.media3.common.util.UnstableApi
import com.getcapacitor.BridgeActivity
import com.getcapacitor.BridgeWebViewClient

@UnstableApi
class MainActivity : BridgeActivity() {

    private var nativeMusicPlugin: NativeMusicPlayerPlugin? = null
    private var statusBarScrim: View? = null
    private var navBarScrim: View? = null
    private var statusBarColorAnimator: ValueAnimator? = null
    private var currentStatusBarColor: Int = Color.parseColor("#121212")
    private var currentNavBarColor: Int = Color.parseColor("#121212")

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        registerPlugin(NativeMusicPlayerPlugin::class.java)
        registerPlugin(NativeGoogleAuthPlugin::class.java)
        super.onCreate(savedInstanceState)

        // Flash-free dark window & cutout support with visible Spotify-style status bar
        window.decorView.setBackgroundColor(currentStatusBarColor)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
        setupVisibleSystemBarsAndInsets()

        // Ensure default push notification channel exists silently (does NOT trigger permission prompt)
        MusicMessagingService.ensureNotificationChannel(this)

        // Cache plugin reference for onResume battery status sync & notification deep links
        nativeMusicPlugin = bridge?.getPlugin("NativeMusicPlayer")?.instance as? NativeMusicPlayerPlugin
        handleNotificationIntent(intent, emitLive = false)

        // Custom BridgeWebViewClient:
        // 1. Serves Next.js static export fallback template (`_`) for dynamic [id] routes
        // 2. Keeps in-app navigation inside WebView and routes only external links/intents outward
        bridge?.webView?.webViewClient = object : BridgeWebViewClient(bridge) {
            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?
            ): WebResourceResponse? {
                val uri = request?.url ?: return super.shouldInterceptRequest(view, request)
                if (uri.host == "localhost") {
                    val fallbackAsset = resolveDynamicFallbackAsset(uri.path ?: "")
                    if (fallbackAsset != null) {
                        try {
                            val stream = assets.open("public/$fallbackAsset")
                            val mime = if (fallbackAsset.endsWith(".txt")) "text/plain" else "text/html"
                            return WebResourceResponse(mime, "UTF-8", stream)
                        } catch (_: Throwable) {
                            // Fall through to default Capacitor asset loader
                        }
                    }
                }
                return super.shouldInterceptRequest(view, request)
            }

            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase().orEmpty()
                val host = uri.host?.lowercase().orEmpty()

                if (scheme == "intent" || scheme == "sms" || scheme == "mailto" || scheme == "tel" || scheme == "whatsapp") {
                    openExternalUri(uri)
                    return true
                }
                if (host == "localhost" || host.endsWith("firebaseapp.com") || host == "accounts.google.com") {
                    return false
                }
                // External web links (GitHub APK download, social shares, etc.) open externally
                if (scheme == "https" || scheme == "http") {
                    if (uri.path?.endsWith(".apk", ignoreCase = true) == true ||
                        host.contains("github.com") ||
                        host.contains("wa.me") ||
                        host.contains("facebook.com") ||
                        host.contains("instagram.com")
                    ) {
                        openExternalUri(uri)
                        return true
                    }
                }
                return super.shouldOverrideUrlLoading(view, request)
            }
        }
    }

    private fun setupVisibleSystemBarsAndInsets() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val contentRoot = findViewById<FrameLayout>(android.R.id.content) ?: return
        val webViewParent = (bridge?.webView?.parent as? View) ?: return

        val topScrim = statusBarScrim ?: View(this).apply {
            setBackgroundColor(currentStatusBarColor)
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                Gravity.TOP
            )
            contentRoot.addView(this)
        }
        statusBarScrim = topScrim

        val bottomScrim = navBarScrim ?: View(this).apply {
            setBackgroundColor(currentNavBarColor)
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                Gravity.BOTTOM
            )
            contentRoot.addView(this)
        }
        navBarScrim = bottomScrim

        ViewCompat.setOnApplyWindowInsetsListener(contentRoot) { _, windowInsets ->
            val sysBars = windowInsets.getInsets(
                WindowInsetsCompat.Type.statusBars() or
                    WindowInsetsCompat.Type.navigationBars() or
                    WindowInsetsCompat.Type.displayCutout()
            )
            val statusTop = windowInsets.getInsets(
                WindowInsetsCompat.Type.statusBars() or WindowInsetsCompat.Type.displayCutout()
            ).top
            val navBottom = windowInsets.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom
            val imeBottom = windowInsets.getInsets(WindowInsetsCompat.Type.ime()).bottom
            val effectiveBottom = maxOf(navBottom, imeBottom)

            topScrim.layoutParams = (topScrim.layoutParams as FrameLayout.LayoutParams).apply {
                height = statusTop
            }
            bottomScrim.layoutParams = (bottomScrim.layoutParams as FrameLayout.LayoutParams).apply {
                height = navBottom
            }

            // Offset WebView cleanly below the visible status bar and above the nav bar / keyboard
            val lp = webViewParent.layoutParams as? ViewGroup.MarginLayoutParams
            if (lp != null) {
                lp.topMargin = statusTop
                lp.bottomMargin = effectiveBottom
                lp.leftMargin = sysBars.left
                lp.rightMargin = sysBars.right
                webViewParent.layoutParams = lp
            } else {
                webViewParent.setPadding(sysBars.left, statusTop, sysBars.right, effectiveBottom)
            }

            windowInsets
        }

        applySystemBarsAppearance(currentStatusBarColor, currentNavBarColor)
        ViewCompat.requestApplyInsets(contentRoot)
    }

    @Suppress("DEPRECATION")
    private fun applySystemBarsAppearance(statusColor: Int, navColor: Int) {
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.show(WindowInsetsCompat.Type.statusBars() or WindowInsetsCompat.Type.navigationBars())
        controller.isAppearanceLightStatusBars = ColorUtils.calculateLuminance(statusColor) > 0.55
        controller.isAppearanceLightNavigationBars = ColorUtils.calculateLuminance(navColor) > 0.55
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            window.statusBarColor = statusColor
            window.navigationBarColor = navColor
        }
    }

    fun updateSystemBarColors(statusHex: String, navHex: String = "#121212") {
        val targetStatus = try {
            Color.parseColor(statusHex)
        } catch (_: Throwable) {
            Color.parseColor("#121212")
        }
        val targetNav = try {
            Color.parseColor(navHex)
        } catch (_: Throwable) {
            Color.parseColor("#121212")
        }

        val startStatus = currentStatusBarColor
        currentStatusBarColor = targetStatus
        currentNavBarColor = targetNav

        navBarScrim?.setBackgroundColor(targetNav)
        applySystemBarsAppearance(targetStatus, targetNav)

        statusBarColorAnimator?.cancel()
        if (startStatus == targetStatus) {
            statusBarScrim?.setBackgroundColor(targetStatus)
            return
        }
        statusBarColorAnimator = ValueAnimator.ofArgb(startStatus, targetStatus).apply {
            duration = 260L
            interpolator = AccelerateDecelerateInterpolator()
            addUpdateListener { anim ->
                val c = anim.animatedValue as Int
                statusBarScrim?.setBackgroundColor(c)
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
                    @Suppress("DEPRECATION")
                    window.statusBarColor = c
                }
            }
            start()
        }
    }

    private fun resolveDynamicFallbackAsset(path: String): String? {
        val clean = path.trim('/')
        if (clean.isEmpty()) return null
        val isRsc = clean.endsWith("/index.txt") || clean.endsWith(".txt")
        val targetFile = if (isRsc) "index.txt" else "index.html"
        val normalized = clean.removeSuffix("/index.txt").removeSuffix("/index.html").trim('/')
        val parts = normalized.split('/')

        // /musics/{song|album|artist|playlist|mood|language}/{id} -> musics/{section}/_/index.html|txt
        if (parts.size >= 3 && parts[0] == "musics") {
            val section = parts[1]
            if (section in setOf("song", "album", "artist", "playlist", "mood", "language") && parts[2] != "_") {
                val candidate = "musics/$section/_/$targetFile"
                if (assetExists("public/$candidate")) return candidate
            }
        }
        // /language/{id} -> language/_/index.html|txt
        if (parts.size >= 2 && parts[0] == "language" && parts[1] != "_") {
            val candidate = "language/_/$targetFile"
            if (assetExists("public/$candidate")) return candidate
        }
        return null
    }

    private fun assetExists(assetPath: String): Boolean {
        return try {
            assets.open(assetPath).use { true }
        } catch (_: Throwable) {
            false
        }
    }

    private fun openExternalUri(uri: Uri) {
        try {
            val intent = if (uri.scheme.equals("intent", ignoreCase = true)) {
                Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME)
            } else {
                Intent(Intent.ACTION_VIEW, uri)
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            startActivity(intent)
        } catch (_: Throwable) {
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            applySystemBarsAppearance(currentStatusBarColor, currentNavBarColor)
        }
    }

    private fun handleNotificationIntent(launchIntent: Intent?, emitLive: Boolean) {
        if (launchIntent == null) return
        val rawUrl = launchIntent.getStringExtra(MusicMessagingService.EXTRA_NOTIFICATION_URL)
            ?.takeIf { it.isNotBlank() }
            ?: launchIntent.getStringExtra("url")?.takeIf { it.isNotBlank() }
            ?: return
        val cleanUrl = MusicMessagingService.sanitizeInAppUrl(rawUrl)
        if (cleanUrl.isEmpty()) return

        // Clear so orientation changes or re-resumes don't re-navigate
        launchIntent.removeExtra(MusicMessagingService.EXTRA_NOTIFICATION_URL)
        launchIntent.removeExtra("url")

        MusicMessagingService.savePendingUrl(this, cleanUrl)
        if (emitLive) {
            nativeMusicPlugin?.emitNotificationOpen(cleanUrl)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleNotificationIntent(intent, emitLive = true)
    }

    override fun onResume() {
        super.onResume()
        applySystemBarsAppearance(currentStatusBarColor, currentNavBarColor)
        nativeMusicPlugin?.emitBatteryStatusUpdate()
    }

    override fun onDestroy() {
        statusBarColorAnimator?.cancel()
        statusBarColorAnimator = null
        super.onDestroy()
    }
}
