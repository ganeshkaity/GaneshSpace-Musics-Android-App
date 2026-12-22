package com.ganeshspace.musics

import android.Manifest
import android.content.ClipData
import android.content.ComponentName
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.util.Base64
import java.util.Locale
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.session.MediaController
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionResult
import androidx.media3.session.SessionToken
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.google.common.util.concurrent.ListenableFuture
import com.google.firebase.messaging.FirebaseMessaging
import org.json.JSONArray
import org.json.JSONObject

@UnstableApi
@CapacitorPlugin(
    name = "NativeMusicPlayer",
    permissions = [
        Permission(
            alias = "notifications",
            strings = [Manifest.permission.POST_NOTIFICATIONS]
        ),
        Permission(
            alias = "microphone",
            strings = [Manifest.permission.RECORD_AUDIO]
        )
    ]
)
class NativeMusicPlayerPlugin : Plugin() {

    private var controllerFuture: ListenableFuture<MediaController>? = null
    private var controller: MediaController? = null
    private var cachedTracksJson = JSONArray()
    private val mainHandler = Handler(Looper.getMainLooper())
    private var lastReportedVolume = 0.85f
    private var lastMuted = false
    private var speechRecognizer: SpeechRecognizer? = null

    private val positionTicker = object : Runnable {
        override fun run() {
            val c = controller
            if (c != null && c.isPlaying) {
                emitPosition(c)
                mainHandler.postDelayed(this, 500L)
            }
        }
    }

    override fun load() {
        super.load()
        connectController()
        MusicMessagingService.onTokenListener = { token ->
            notifyListeners("fcmTokenRefreshed", JSObject().apply {
                put("token", token)
            })
        }
        MusicMessagingService.onMessageListener = { title, body, image, url ->
            notifyListeners("fcmNotificationReceived", JSObject().apply {
                put("title", title)
                put("body", body)
                put("image", image)
                put("url", url)
            })
        }
    }

    fun emitNotificationOpen(url: String) {
        if (url.isBlank()) return
        notifyListeners("fcmNotificationOpened", JSObject().apply {
            put("url", url)
        })
    }

    private fun connectController(onReady: ((MediaController?) -> Unit)? = null) {
        val invokeOnMain: (MediaController?) -> Unit = { mc ->
            if (Looper.myLooper() == Looper.getMainLooper()) {
                onReady?.invoke(mc)
            } else {
                mainHandler.post { onReady?.invoke(mc) }
            }
        }
        val existing = controller
        if (existing != null) {
            invokeOnMain(existing)
            return
        }
        mainHandler.post {
            val recheck = controller
            if (recheck != null) {
                invokeOnMain(recheck)
                return@post
            }
            val existingFuture = controllerFuture
            if (existingFuture != null) {
                existingFuture.addListener({
                    try {
                        invokeOnMain(existingFuture.get())
                    } catch (_: Throwable) {
                        invokeOnMain(null)
                    }
                }, mainHandler::post)
                return@post
            }

            val token = SessionToken(context, ComponentName(context, MusicPlaybackService::class.java))
            val future = MediaController.Builder(context, token)
                .setListener(controllerListener)
                .buildAsync()
            controllerFuture = future
            future.addListener({
                try {
                    val c = future.get()
                    controller = c
                    c.addListener(playerListener)
                    syncQueueCacheFromService(c)
                    if (c.isPlaying) startPositionTicker()
                    invokeOnMain(c)
                } catch (_: Throwable) {
                    controllerFuture = null
                    invokeOnMain(null)
                }
            }, mainHandler::post)
        }
    }

    private val controllerListener = object : MediaController.Listener {
        override fun onCustomCommand(
            controller: MediaController,
            command: SessionCommand,
            args: Bundle
        ): ListenableFuture<SessionResult> {
            when (command.customAction) {
                MusicPlaybackService.EVENT_QUEUE_CHANGED -> {
                    val tracksStr = args.getString("tracksJson", "[]")
                    val idx = args.getInt("currentIndex", controller.currentMediaItemIndex)
                    cachedTracksJson = try { JSONArray(tracksStr) } catch (_: Throwable) { JSONArray() }
                    val payload = JSObject().apply {
                        put("tracks", jsonArrayToJsArray(cachedTracksJson))
                        put("currentIndex", idx)
                    }
                    notifyListeners("queueChanged", payload)
                }
                MusicPlaybackService.EVENT_QUEUE_NEEDS_MORE -> {
                    notifyListeners("queueNeedsMoreItems", JSObject())
                }
                MusicPlaybackService.EVENT_PLAYBACK_ERROR -> {
                    val payload = JSObject().apply {
                        put("trackId", args.getString("trackId", ""))
                        put("message", args.getString("message", "Playback error"))
                        put("fatal", args.getBoolean("fatal", false))
                    }
                    notifyListeners("playbackError", payload)
                }
                MusicPlaybackService.EVENT_PLAYED_HISTORY_UPDATED -> {
                    notifyListeners("playedHistoryUpdated", JSObject())
                }
            }
            return com.google.common.util.concurrent.Futures.immediateFuture(
                SessionResult(SessionResult.RESULT_SUCCESS)
            )
        }
    }

    private val playerListener = object : Player.Listener {
        override fun onIsPlayingChanged(isPlaying: Boolean) {
            notifyListeners("playbackStateChanged", JSObject().apply {
                put("isPlaying", isPlaying)
            })
            if (isPlaying) {
                startPositionTicker()
            } else {
                stopPositionTicker()
                controller?.let { emitPosition(it) }
            }
        }

        override fun onPlaybackStateChanged(playbackState: Int) {
            val isBuffering = playbackState == Player.STATE_BUFFERING
            notifyListeners("bufferingChanged", JSObject().apply {
                put("isBuffering", isBuffering)
            })
            if (playbackState == Player.STATE_READY) {
                controller?.let { c ->
                    if (c.duration > 0) {
                        notifyListeners("durationChanged", JSObject().apply {
                            put("durationMs", c.duration)
                        })
                    }
                }
            }
            if (playbackState == Player.STATE_ENDED) {
                notifyListeners("playbackCompleted", JSObject())
            }
        }

        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
            val c = controller ?: return
            val idx = c.currentMediaItemIndex
            val trackObj = findTrackObject(mediaItem?.mediaId, idx)
            notifyListeners("currentTrackChanged", JSObject().apply {
                put("index", idx)
                put("reason", reason)
                if (trackObj != null) put("track", trackObj)
            })
            emitPosition(c)
        }
    }

    private fun startPositionTicker() {
        mainHandler.removeCallbacks(positionTicker)
        mainHandler.post(positionTicker)
    }

    private fun stopPositionTicker() {
        mainHandler.removeCallbacks(positionTicker)
    }

    private fun emitPosition(c: MediaController) {
        notifyListeners("positionChanged", JSObject().apply {
            put("positionMs", c.currentPosition.coerceAtLeast(0L))
            put("durationMs", if (c.duration > 0) c.duration else 0L)
        })
    }

    private fun syncQueueCacheFromService(c: MediaController) {
        val future = c.sendCustomCommand(
            SessionCommand(MusicPlaybackService.CMD_GET_QUEUE, Bundle.EMPTY),
            Bundle.EMPTY
        )
        future.addListener({
            try {
                val res = future.get()
                val tracksStr = res.extras.getString("tracksJson", "[]")
                cachedTracksJson = JSONArray(tracksStr)
                notifyListeners("queueChanged", JSObject().apply {
                    put("tracks", jsonArrayToJsArray(cachedTracksJson))
                    put("currentIndex", res.extras.getInt("currentIndex", c.currentMediaItemIndex))
                })
            } catch (_: Throwable) {
            }
        }, mainHandler::post)
    }

    private fun findTrackObject(mediaId: String?, index: Int): JSObject? {
        if (!mediaId.isNullOrEmpty()) {
            for (i in 0 until cachedTracksJson.length()) {
                val obj = cachedTracksJson.optJSONObject(i) ?: continue
                if (obj.optString("id") == mediaId) {
                    return JSObject.fromJSONObject(obj)
                }
            }
        }
        if (index in 0 until cachedTracksJson.length()) {
            val obj = cachedTracksJson.optJSONObject(index)
            if (obj != null) return JSObject.fromJSONObject(obj)
        }
        return null
    }

    private fun jsonArrayToJsArray(arr: JSONArray): JSArray {
        val js = JSArray()
        for (i in 0 until arr.length()) {
            arr.optJSONObject(i)?.let { js.put(JSObject.fromJSONObject(it)) }
        }
        return js
    }

    private fun buildStateObject(c: MediaController?): JSObject {
        if (c == null) {
            return JSObject().apply {
                put("isPlaying", false)
                put("isBuffering", false)
                put("positionMs", 0L)
                put("durationMs", 0L)
                put("currentIndex", -1)
                put("queueLength", 0)
                put("repeatMode", "off")
                put("shuffle", false)
                put("playbackRate", 1f)
                put("volume", lastReportedVolume)
                put("muted", lastMuted)
            }
        }
        val idx = c.currentMediaItemIndex
        val trackObj = findTrackObject(c.currentMediaItem?.mediaId, idx)
        val repeatStr = when (c.repeatMode) {
            Player.REPEAT_MODE_ONE -> "one"
            Player.REPEAT_MODE_ALL -> "all"
            else -> "off"
        }
        return JSObject().apply {
            put("isPlaying", c.isPlaying)
            put("isBuffering", c.playbackState == Player.STATE_BUFFERING)
            put("positionMs", c.currentPosition.coerceAtLeast(0L))
            put("durationMs", if (c.duration > 0) c.duration else 0L)
            put("currentIndex", idx)
            put("queueLength", c.mediaItemCount)
            put("repeatMode", repeatStr)
            put("shuffle", c.shuffleModeEnabled)
            put("playbackRate", c.playbackParameters.speed)
            put("volume", lastReportedVolume)
            put("muted", lastMuted)
            if (trackObj != null) put("currentTrack", trackObj)
        }
    }

    fun emitBatteryStatusUpdate() {
        notifyListeners("batteryStatusChanged", JSObject().apply {
            put("status", BatteryOptimizationHelper.getStatus(context))
        })
    }

    @PluginMethod
    fun initialize(call: PluginCall) {
        connectController { c ->
            call.resolve(buildStateObject(c))
        }
    }

    @PluginMethod
    fun setQueue(call: PluginCall) {
        val tracks = call.getArray("tracks") ?: JSArray()
        val args = Bundle().apply {
            putString("tracksJson", tracks.toString())
            putInt("startIndex", call.getInt("startIndex", 0) ?: 0)
            putLong("startPositionMs", (call.getInt("startPositionMs", 0) ?: 0).toLong())
            putBoolean("autoPlay", call.getBoolean("autoPlay", true) ?: true)
            putString("repeatMode", call.getString("repeatMode", "off") ?: "off")
            putBoolean("shuffle", call.getBoolean("shuffle", false) ?: false)
            putFloat("playbackRate", call.getFloat("playbackRate", 1f) ?: 1f)
            putFloat("volume", call.getFloat("volume", lastReportedVolume) ?: lastReportedVolume)
            putBoolean("muted", call.getBoolean("muted", lastMuted) ?: lastMuted)
        }
        lastReportedVolume = args.getFloat("volume")
        lastMuted = args.getBoolean("muted")
        cachedTracksJson = try { JSONArray(tracks.toString()) } catch (_: Throwable) { JSONArray() }
        connectController { c ->
            if (c == null) {
                call.reject("Playback service unavailable.")
                return@connectController
            }
            c.sendCustomCommand(SessionCommand(MusicPlaybackService.CMD_SET_QUEUE, Bundle.EMPTY), args)
            call.resolve()
        }
    }

    @PluginMethod
    fun addToQueue(call: PluginCall) {
        val tracks = call.getArray("tracks") ?: JSArray()
        val args = Bundle().apply { putString("tracksJson", tracks.toString()) }
        connectController { c ->
            c?.sendCustomCommand(SessionCommand(MusicPlaybackService.CMD_ADD_TO_QUEUE, Bundle.EMPTY), args)
            call.resolve()
        }
    }

    @PluginMethod
    fun insertNext(call: PluginCall) {
        val track = call.getObject("track") ?: run {
            call.resolve()
            return
        }
        val args = Bundle().apply { putString("trackJson", track.toString()) }
        connectController { c ->
            c?.sendCustomCommand(SessionCommand(MusicPlaybackService.CMD_INSERT_NEXT, Bundle.EMPTY), args)
            call.resolve()
        }
    }

    @PluginMethod
    fun removeFromQueue(call: PluginCall) {
        val idx = call.getInt("index", -1) ?: -1
        val args = Bundle().apply { putInt("index", idx) }
        connectController { c ->
            c?.sendCustomCommand(SessionCommand(MusicPlaybackService.CMD_REMOVE_AT, Bundle.EMPTY), args)
            call.resolve()
        }
    }

    @PluginMethod
    fun reorderQueue(call: PluginCall) {
        val args = Bundle().apply {
            putInt("fromIndex", call.getInt("fromIndex", -1) ?: -1)
            putInt("toIndex", call.getInt("toIndex", -1) ?: -1)
        }
        connectController { c ->
            c?.sendCustomCommand(SessionCommand(MusicPlaybackService.CMD_REORDER, Bundle.EMPTY), args)
            call.resolve()
        }
    }

    @PluginMethod
    fun updateTrackUrl(call: PluginCall) {
        val trackId = call.getString("trackId", "") ?: ""
        val track = call.getObject("track") ?: run {
            call.resolve()
            return
        }
        val args = Bundle().apply {
            putString("trackId", trackId)
            putString("trackJson", track.toString())
        }
        connectController { c ->
            c?.sendCustomCommand(SessionCommand(MusicPlaybackService.CMD_UPDATE_TRACK_URL, Bundle.EMPTY), args)
            call.resolve()
        }
    }

    @PluginMethod
    fun setQueueContext(call: PluginCall) {
        val contextJson = call.getString("contextJson", "") ?: ""
        val args = Bundle().apply { putString("contextJson", contextJson) }
        connectController { c ->
            c?.sendCustomCommand(SessionCommand(MusicPlaybackService.CMD_SET_CONTEXT, Bundle.EMPTY), args)
            call.resolve()
        }
    }

    @PluginMethod
    fun play(call: PluginCall) {
        connectController { c ->
            mainHandler.post {
                val idx = call.getInt("index", -1) ?: -1
                if (idx >= 0 && c != null && idx < c.mediaItemCount) {
                    c.seekToDefaultPosition(idx)
                }
                c?.prepare()
                c?.play()
                call.resolve()
            }
        }
    }

    @PluginMethod
    fun pause(call: PluginCall) {
        connectController { c ->
            mainHandler.post {
                c?.pause()
                call.resolve()
            }
        }
    }

    @PluginMethod
    fun resume(call: PluginCall) {
        connectController { c ->
            mainHandler.post {
                c?.prepare()
                c?.play()
                call.resolve()
            }
        }
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        connectController { c ->
            c?.sendCustomCommand(SessionCommand(MusicPlaybackService.CMD_STOP_CLEAR, Bundle.EMPTY), Bundle.EMPTY)
            cachedTracksJson = JSONArray()
            call.resolve()
        }
    }

    @PluginMethod
    fun next(call: PluginCall) {
        connectController { c ->
            mainHandler.post {
                if (c != null && c.hasNextMediaItem()) {
                    c.seekToNextMediaItem()
                } else if (c != null && c.mediaItemCount > 0) {
                    c.seekToDefaultPosition(0)
                }
                c?.play()
                call.resolve()
            }
        }
    }

    @PluginMethod
    fun previous(call: PluginCall) {
        connectController { c ->
            mainHandler.post {
                if (c != null && c.hasPreviousMediaItem()) {
                    c.seekToPreviousMediaItem()
                } else if (c != null && c.mediaItemCount > 0) {
                    c.seekToDefaultPosition(0)
                }
                c?.play()
                call.resolve()
            }
        }
    }

    @PluginMethod
    fun seekTo(call: PluginCall) {
        val posMs = (call.getInt("positionMs", 0) ?: 0).toLong().coerceAtLeast(0L)
        connectController { c ->
            mainHandler.post {
                c?.seekTo(posMs)
                call.resolve()
            }
        }
    }

    @PluginMethod
    fun setRepeatMode(call: PluginCall) {
        val mode = call.getString("mode", "off") ?: "off"
        connectController { c ->
            mainHandler.post {
                c?.repeatMode = when (mode.lowercase()) {
                    "one" -> Player.REPEAT_MODE_ONE
                    "all" -> Player.REPEAT_MODE_ALL
                    else -> Player.REPEAT_MODE_OFF
                }
                call.resolve()
            }
        }
    }

    @PluginMethod
    fun setShuffleMode(call: PluginCall) {
        val enabled = call.getBoolean("enabled", false) ?: false
        connectController { c ->
            mainHandler.post {
                c?.shuffleModeEnabled = enabled
                call.resolve()
            }
        }
    }

    @PluginMethod
    fun setVolume(call: PluginCall) {
        val vol = (call.getFloat("volume", lastReportedVolume) ?: lastReportedVolume).coerceIn(0f, 1f)
        val muted = call.getBoolean("muted", lastMuted) ?: lastMuted
        lastReportedVolume = vol
        lastMuted = muted
        connectController { c ->
            mainHandler.post {
                c?.volume = if (muted) 0f else vol
                call.resolve()
            }
        }
    }

    @PluginMethod
    fun setPlaybackRate(call: PluginCall) {
        val rate = (call.getFloat("rate", 1f) ?: 1f).coerceIn(0.25f, 10f)
        connectController { c ->
            mainHandler.post {
                c?.setPlaybackSpeed(rate)
                call.resolve()
            }
        }
    }

    @PluginMethod
    fun getCurrentState(call: PluginCall) {
        connectController { c ->
            call.resolve(buildStateObject(c))
        }
    }

    @PluginMethod
    fun getCurrentTrack(call: PluginCall) {
        connectController { c ->
            val trackObj = if (c != null) findTrackObject(c.currentMediaItem?.mediaId, c.currentMediaItemIndex) else null
            call.resolve(JSObject().apply {
                if (trackObj != null) put("track", trackObj)
            })
        }
    }

    @PluginMethod
    fun getQueue(call: PluginCall) {
        connectController { c ->
            if (c == null) {
                call.resolve(JSObject().apply { put("tracks", JSArray()); put("currentIndex", -1) })
                return@connectController
            }
            val future = c.sendCustomCommand(
                SessionCommand(MusicPlaybackService.CMD_GET_QUEUE, Bundle.EMPTY),
                Bundle.EMPTY
            )
            future.addListener({
                try {
                    val res = future.get()
                    val tracksStr = res.extras.getString("tracksJson", "[]")
                    cachedTracksJson = JSONArray(tracksStr)
                    call.resolve(JSObject().apply {
                        put("tracks", jsonArrayToJsArray(cachedTracksJson))
                        put("currentIndex", res.extras.getInt("currentIndex", c.currentMediaItemIndex))
                    })
                } catch (_: Throwable) {
                    call.resolve(JSObject().apply {
                        put("tracks", jsonArrayToJsArray(cachedTracksJson))
                        put("currentIndex", c.currentMediaItemIndex)
                    })
                }
            }, mainHandler::post)
        }
    }

    @PluginMethod
    fun getAppInfo(call: PluginCall) {
        var vc = 13L
        var vn = "2.4"
        try {
            val info = context.packageManager.getPackageInfo(context.packageName, 0)
            vc = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else info.versionCode.toLong()
            vn = info.versionName ?: "2.4"
        } catch (_: Throwable) {
        }
        call.resolve(JSObject().apply {
            put("versionCode", vc)
            put("versionName", vn)
            put("batteryStatus", BatteryOptimizationHelper.getStatus(context))
        })
    }

    @PluginMethod
    fun drainPlayedHistory(call: PluginCall) {
        val drained = MusicQueueStore.drainPlayedHistory(context)
        call.resolve(JSObject().apply {
            put("items", jsonArrayToJsArray(drained))
        })
    }

    @PluginMethod
    fun getFcmToken(call: PluginCall) {
        try {
            MusicMessagingService.ensureNotificationChannel(context)
            FirebaseMessaging.getInstance().token
                .addOnCompleteListener { task ->
                    if (task.isSuccessful) {
                        val token = task.result?.trim().orEmpty()
                        if (token.isNotEmpty()) {
                            MusicMessagingService.saveToken(context, token)
                            call.resolve(JSObject().apply {
                                put("token", token)
                            })
                        } else {
                            call.reject("Firebase returned an empty FCM token.")
                        }
                    } else {
                        val cached = MusicMessagingService.getSavedToken(context)
                        if (cached.isNotEmpty()) {
                            call.resolve(JSObject().apply {
                                put("token", cached)
                                put("cached", true)
                            })
                        } else {
                            call.reject(
                                task.exception?.message
                                    ?: "Unable to retrieve Firebase Cloud Messaging token."
                            )
                        }
                    }
                }
        } catch (t: Throwable) {
            call.reject(t.message ?: "Firebase Cloud Messaging is unavailable.")
        }
    }

    @PluginMethod
    fun consumePendingNotificationUrl(call: PluginCall) {
        val url = MusicMessagingService.consumePendingUrl(context)
        call.resolve(JSObject().apply {
            put("url", url)
        })
    }

    @PluginMethod
    fun shareContent(call: PluginCall) {
        val title = call.getString("title", "Share") ?: "Share"
        val text = call.getString("text", "") ?: ""
        val imageBase64 = call.getString("imageBase64", "") ?: ""
        val fileName = (call.getString("fileName", "gs-music-share.png") ?: "gs-music-share.png")
            .replace(Regex("[^a-zA-Z0-9._-]"), "_")
        val mimeType = call.getString("mimeType", "image/png") ?: "image/png"
        val targetPackage = call.getString("targetPackage", "")?.trim().orEmpty()

        val act = activity
        if (act == null) {
            call.reject("Activity unavailable for sharing.")
            return
        }

        try {
            val sendIntent = Intent(Intent.ACTION_SEND)
            var imageUri: Uri? = null

            if (imageBase64.isNotEmpty()) {
                val cleanB64 = imageBase64.substringAfter("base64,", imageBase64)
                val bytes = Base64.decode(cleanB64, Base64.DEFAULT)
                val shareDir = File(context.cacheDir, "shared_cards")
                if (!shareDir.exists()) shareDir.mkdirs()
                val outFile = File(shareDir, if (fileName.endsWith(".png")) fileName else "$fileName.png")
                FileOutputStream(outFile).use { fos ->
                    fos.write(bytes)
                    fos.flush()
                }
                imageUri = FileProvider.getUriForFile(
                    context,
                    "${context.packageName}.fileprovider",
                    outFile
                )
            }

            if (imageUri != null) {
                sendIntent.type = mimeType
                sendIntent.putExtra(Intent.EXTRA_STREAM, imageUri)
                sendIntent.clipData = ClipData.newRawUri("GS Music Share", imageUri)
                sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                if (text.isNotEmpty()) {
                    sendIntent.putExtra(Intent.EXTRA_TEXT, text)
                }
            } else {
                sendIntent.type = "text/plain"
                sendIntent.putExtra(Intent.EXTRA_TEXT, text)
            }

            sendIntent.putExtra(Intent.EXTRA_SUBJECT, title)

            act.runOnUiThread {
                var launched = false
                if (targetPackage.isNotEmpty()) {
                    try {
                        val targeted = Intent(sendIntent).apply {
                            setPackage(targetPackage)
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        if (targeted.resolveActivity(context.packageManager) != null) {
                            act.startActivity(targeted)
                            launched = true
                        }
                    } catch (_: Throwable) {
                        launched = false
                    }
                }
                if (!launched) {
                    val chooser = Intent.createChooser(sendIntent, title).apply {
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    act.startActivity(chooser)
                }
            }
            call.resolve(JSObject().apply { put("shared", true) })
        } catch (t: Throwable) {
            call.reject(t.message ?: "Unable to share content.")
        }
    }

    @PluginMethod
    fun setSystemBarColor(call: PluginCall) {
        val colorStr = call.getString("color", "#121212") ?: "#121212"
        val navColorStr = call.getString("navColor", "#121212") ?: "#121212"
        val act = activity as? MainActivity
        if (act != null) {
            act.runOnUiThread {
                act.updateSystemBarColors(colorStr, navColorStr)
            }
        }
        call.resolve()
    }

    @PluginMethod
    fun getBatteryStatus(call: PluginCall) {
        call.resolve(JSObject().apply {
            put("status", BatteryOptimizationHelper.getStatus(context))
        })
    }

    @PluginMethod
    fun openBatterySettings(call: PluginCall) {
        val act = activity
        val opened = if (act != null) BatteryOptimizationHelper.openBatterySettings(act) else false
        call.resolve(JSObject().apply {
            put("opened", opened)
            put("status", BatteryOptimizationHelper.getStatus(context))
        })
    }

    @PluginMethod
    fun getNotificationPermissionStatus(call: PluginCall) {
        val status = resolveNotificationPermissionStatus()
        call.resolve(JSObject().apply {
            put("status", status)
        })
    }

    @PluginMethod
    fun requestNotificationPermission(call: PluginCall) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            val status = resolveNotificationPermissionStatus()
            notifyListeners("notificationPermissionChanged", JSObject().apply { put("status", status) })
            call.resolve(JSObject().apply { put("status", status) })
            return
        }
        if (ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        ) {
            notifyListeners("notificationPermissionChanged", JSObject().apply { put("status", "granted") })
            call.resolve(JSObject().apply { put("status", "granted") })
            return
        }
        requestPermissionForAlias("notifications", call, "notificationsPermissionCallback")
    }

    @PermissionCallback
    private fun notificationsPermissionCallback(call: PluginCall) {
        val status = resolveNotificationPermissionStatus()
        notifyListeners("notificationPermissionChanged", JSObject().apply { put("status", status) })
        call.resolve(JSObject().apply { put("status", status) })
    }

    private fun resolveNotificationPermissionStatus(): String {
        return if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            if (NotificationManagerCompat.from(context).areNotificationsEnabled()) "granted" else "denied"
        } else {
            if (ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS
                ) == PackageManager.PERMISSION_GRANTED
            ) {
                "granted"
            } else {
                val state = getPermissionState("notifications")
                when (state.toString().lowercase()) {
                    "granted" -> "granted"
                    "denied" -> "denied"
                    else -> "prompt"
                }
            }
        }
    }

    @PluginMethod
    fun getMicrophonePermissionStatus(call: PluginCall) {
        val status = resolveMicrophonePermissionStatus()
        call.resolve(JSObject().apply {
            put("status", status)
        })
    }

    @PluginMethod
    fun requestMicrophonePermission(call: PluginCall) {
        if (ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.RECORD_AUDIO
            ) == PackageManager.PERMISSION_GRANTED
        ) {
            call.resolve(JSObject().apply { put("status", "granted") })
            return
        }
        requestPermissionForAlias("microphone", call, "microphonePermissionCallback")
    }

    @PermissionCallback
    private fun microphonePermissionCallback(call: PluginCall) {
        val status = resolveMicrophonePermissionStatus()
        call.resolve(JSObject().apply { put("status", status) })
    }

    private fun resolveMicrophonePermissionStatus(): String {
        return if (ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.RECORD_AUDIO
            ) == PackageManager.PERMISSION_GRANTED
        ) {
            "granted"
        } else {
            val state = getPermissionState("microphone")
            when (state.toString().lowercase()) {
                "granted" -> "granted"
                "denied" -> "denied"
                else -> "prompt"
            }
        }
    }

    @PluginMethod
    fun saveImageToGallery(call: PluginCall) {
        val imageBase64 = call.getString("imageBase64", "") ?: ""
        val rawName = call.getString("fileName", "gs-music-share.png") ?: "gs-music-share.png"
        val cleanName = rawName.replace(Regex("[^a-zA-Z0-9._-]"), "_").let {
            if (it.endsWith(".png", ignoreCase = true) || it.endsWith(".jpg", ignoreCase = true)) it else "$it.png"
        }
        val mimeType = call.getString("mimeType", "image/png") ?: "image/png"

        if (imageBase64.isEmpty()) {
            call.reject("Image data is empty.")
            return
        }

        try {
            val cleanB64 = imageBase64.substringAfter("base64,", imageBase64)
            val bytes = Base64.decode(cleanB64, Base64.DEFAULT)

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Images.Media.DISPLAY_NAME, cleanName)
                    put(MediaStore.Images.Media.MIME_TYPE, mimeType)
                    put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/GaneshSpace Music")
                    put(MediaStore.Images.Media.IS_PENDING, 1)
                }
                val resolver = context.contentResolver
                val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                if (uri == null) {
                    call.reject("Unable to create image entry in Gallery.")
                    return
                }
                resolver.openOutputStream(uri)?.use { out ->
                    out.write(bytes)
                    out.flush()
                }
                values.clear()
                values.put(MediaStore.Images.Media.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
                call.resolve(JSObject().apply {
                    put("saved", true)
                    put("fileName", cleanName)
                    put("location", "Pictures/GaneshSpace Music")
                    put("uri", uri.toString())
                })
            } else {
                val picsDir = File(
                    Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
                    "GaneshSpace Music"
                )
                if (!picsDir.exists()) picsDir.mkdirs()
                val outFile = File(picsDir, cleanName)
                FileOutputStream(outFile).use { fos ->
                    fos.write(bytes)
                    fos.flush()
                }
                val mediaScanIntent = Intent(Intent.ACTION_MEDIA_SCANNER_SCAN_FILE).apply {
                    data = Uri.fromFile(outFile)
                }
                context.sendBroadcast(mediaScanIntent)
                call.resolve(JSObject().apply {
                    put("saved", true)
                    put("fileName", cleanName)
                    put("location", "Pictures/GaneshSpace Music")
                    put("uri", Uri.fromFile(outFile).toString())
                })
            }
        } catch (t: Throwable) {
            call.reject(t.message ?: "Unable to save image to phone.")
        }
    }

    @PluginMethod
    fun startNativeVoiceSearch(call: PluginCall) {
        val lang = call.getString("lang", "en-IN")?.takeIf { it.isNotBlank() } ?: "en-IN"
        if (ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.RECORD_AUDIO
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            call.reject("Microphone permission not granted.")
            return
        }

        mainHandler.post {
            try {
                if (!SpeechRecognizer.isRecognitionAvailable(context)) {
                    call.reject("Speech recognition service is unavailable on this device.")
                    return@post
                }
                destroySpeechRecognizerOnMain()

                val recognizer = SpeechRecognizer.createSpeechRecognizer(context)
                speechRecognizer = recognizer
                recognizer.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {
                        notifyListeners("voiceStateChanged", JSObject().apply {
                            put("listening", true)
                            put("speaking", false)
                        })
                    }

                    override fun onBeginningOfSpeech() {
                        notifyListeners("voiceStateChanged", JSObject().apply {
                            put("listening", true)
                            put("speaking", true)
                        })
                    }

                    override fun onRmsChanged(rmsdB: Float) {
                        if (rmsdB > 4.5f) {
                            notifyListeners("voiceSpeaking", JSObject().apply { put("speaking", true) })
                        }
                    }

                    override fun onBufferReceived(buffer: ByteArray?) {}

                    override fun onEndOfSpeech() {
                        notifyListeners("voiceStateChanged", JSObject().apply {
                            put("listening", true)
                            put("speaking", false)
                        })
                    }

                    override fun onError(error: Int) {
                        val code = when (error) {
                            SpeechRecognizer.ERROR_AUDIO -> "audio-capture"
                            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "not-allowed"
                            SpeechRecognizer.ERROR_NO_MATCH,
                            SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "no-speech"
                            SpeechRecognizer.ERROR_NETWORK,
                            SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "network"
                            SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "busy"
                            else -> "unknown"
                        }
                        notifyListeners("voiceError", JSObject().apply { put("code", code) })
                        notifyListeners("voiceStateChanged", JSObject().apply {
                            put("listening", false)
                            put("speaking", false)
                        })
                    }

                    override fun onResults(results: Bundle?) {
                        val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val text = matches?.firstOrNull()?.trim().orEmpty()
                        notifyListeners("voiceFinalResult", JSObject().apply { put("text", text) })
                        notifyListeners("voiceStateChanged", JSObject().apply {
                            put("listening", false)
                            put("speaking", false)
                        })
                    }

                    override fun onPartialResults(partialResults: Bundle?) {
                        val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val text = matches?.firstOrNull()?.trim().orEmpty()
                        if (text.isNotEmpty()) {
                            notifyListeners("voicePartialResult", JSObject().apply { put("text", text) })
                        }
                    }

                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })

                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang)
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                    putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, context.packageName)
                }
                recognizer.startListening(intent)
                call.resolve(JSObject().apply { put("started", true) })
            } catch (t: Throwable) {
                call.reject(t.message ?: "Unable to start voice recognition.")
            }
        }
    }

    @PluginMethod
    fun stopNativeVoiceSearch(call: PluginCall) {
        mainHandler.post {
            destroySpeechRecognizerOnMain()
            call.resolve()
        }
    }

    private fun destroySpeechRecognizerOnMain() {
        val sr = speechRecognizer
        speechRecognizer = null
        if (sr != null) {
            try {
                sr.stopListening()
                sr.cancel()
                sr.destroy()
            } catch (_: Throwable) {
            }
        }
    }

    override fun handleOnDestroy() {
        mainHandler.post { destroySpeechRecognizerOnMain() }
        MusicMessagingService.onTokenListener = null
        MusicMessagingService.onMessageListener = null
        stopPositionTicker()
        controller?.removeListener(playerListener)
        controllerFuture?.let { MediaController.releaseFuture(it) }
        controllerFuture = null
        controller = null
        super.handleOnDestroy()
    }
}
