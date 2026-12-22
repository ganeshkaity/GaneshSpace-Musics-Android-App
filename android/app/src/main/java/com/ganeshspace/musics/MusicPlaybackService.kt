package com.ganeshspace.musics

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.session.DefaultMediaNotificationProvider
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionResult
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Authoritative native Android background playback service powered by AndroidX Media3
 * ExoPlayer + MediaSessionService.
 *
 * - Continues playing across screen-off, backgrounding, WebView reload, and Activity destroy.
 * - Handles AudioFocus, headphone unplugging (AUDIO_BECOMING_NOISY), HTTP redirects, MP3/AAC/M4A/HLS.
 * - Displays rich lock-screen & notification media controls with track artwork.
 * - Replenishes queue directly via POST /api/music/queue/next when running low even if WebView is suspended.
 */
@UnstableApi
class MusicPlaybackService : MediaSessionService() {

    companion object {
        private const val TAG = "GSMusicService"
        const val CHANNEL_ID = "gs_music_playback"
        const val NOTIFICATION_ID = 1001

        const val CMD_SET_QUEUE = "gs.music.SET_QUEUE"
        const val CMD_ADD_TO_QUEUE = "gs.music.ADD_TO_QUEUE"
        const val CMD_INSERT_NEXT = "gs.music.INSERT_NEXT"
        const val CMD_REMOVE_AT = "gs.music.REMOVE_AT"
        const val CMD_REORDER = "gs.music.REORDER"
        const val CMD_UPDATE_TRACK_URL = "gs.music.UPDATE_TRACK_URL"
        const val CMD_SET_CONTEXT = "gs.music.SET_CONTEXT"
        const val CMD_GET_QUEUE = "gs.music.GET_QUEUE"
        const val CMD_STOP_CLEAR = "gs.music.STOP_CLEAR"

        const val EVENT_QUEUE_CHANGED = "gs.music.EVENT_QUEUE_CHANGED"
        const val EVENT_QUEUE_NEEDS_MORE = "gs.music.EVENT_QUEUE_NEEDS_MORE"
        const val EVENT_PLAYBACK_ERROR = "gs.music.EVENT_PLAYBACK_ERROR"
        const val EVENT_PLAYED_HISTORY_UPDATED = "gs.music.EVENT_PLAYED_HISTORY_UPDATED"

        fun buildMediaItem(track: JSONObject): MediaItem? {
            val id = track.optString("id").trim()
            val streamUrl = track.optString("streamUrl").trim()
            if (id.isEmpty()) return null

            val title = track.optString("title", "Unknown Track")
            val artist = track.optString("artist", "GaneshSpace Music")
            val album = track.optString("album", "GaneshSpace")
            val artworkUrl = track.optString("artworkUrl").trim()
            val durationSec = track.optDouble("durationSec", 0.0)

            val metaBuilder = MediaMetadata.Builder()
                .setTitle(title)
                .setArtist(artist)
                .setAlbumTitle(album)
            if (artworkUrl.startsWith("http://") || artworkUrl.startsWith("https://")) {
                metaBuilder.setArtworkUri(Uri.parse(artworkUrl))
            }
            if (durationSec > 0) {
                metaBuilder.setExtras(Bundle().apply {
                    putDouble("durationSec", durationSec)
                })
            }

            val itemBuilder = MediaItem.Builder()
                .setMediaId(id)
                .setMediaMetadata(metaBuilder.build())
            if (streamUrl.startsWith("http://") || streamUrl.startsWith("https://")) {
                itemBuilder.setUri(Uri.parse(streamUrl))
            } else {
                // Placeholder URI that triggers error recovery / URL enrichment cleanly rather than crashing
                itemBuilder.setUri(Uri.parse("about:blank"))
            }
            return itemBuilder.build()
        }
    }

    private lateinit var player: ExoPlayer
    private var mediaSession: MediaSession? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private val ioExecutor = Executors.newSingleThreadExecutor()
    private val trackMetaList = ArrayList<JSONObject>()
    private val trackMetaById = ConcurrentHashMap<String, JSONObject>()
    private val replenishing = AtomicBoolean(false)
    private var consecutiveErrors = 0
    private var queueContextJson: JSONObject? = null
    private var lastNeedsMoreNotifiedAt = 0L

    // Native screen-off-safe listening history tracking (immune to WebView suspension)
    private var activeTrackId: String = ""
    private var activeTrackAccumMs: Long = 0L
    private var activeTrackPlayStartElapsedMs: Long = 0L
    private var activeTrackLoggedId: String = ""

    private val historyFlushRunnable = object : Runnable {
        override fun run() {
            if (!::player.isInitialized) return
            flushActiveTrackListening(player.isPlaying)
            if (player.isPlaying && activeTrackLoggedId != activeTrackId) {
                mainHandler.postDelayed(this, 3_000L)
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()

        val httpFactory = DefaultHttpDataSource.Factory()
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(15_000)
            .setReadTimeoutMs(25_000)
            .setUserAgent("GaneshSpaceMusic-Android/2.4 (Media3 ExoPlayer)")

        val audioAttributes = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build()

        player = ExoPlayer.Builder(this)
            .setMediaSourceFactory(DefaultMediaSourceFactory(httpFactory))
            .setAudioAttributes(audioAttributes, true)
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build()

        player.addListener(playerListener)

        val sessionActivityIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingActivity = PendingIntent.getActivity(
            this,
            0,
            sessionActivityIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        mediaSession = MediaSession.Builder(this, player)
            .setSessionActivity(pendingActivity)
            .setCallback(sessionCallback)
            .build()

        val notificationProvider = DefaultMediaNotificationProvider.Builder(this)
            .setNotificationId(NOTIFICATION_ID)
            .setChannelId(CHANNEL_ID)
            .setChannelName(R.string.app_name)
            .build()
        val smallIconId = resources.getIdentifier("ic_notification_icon", "drawable", packageName)
        if (smallIconId != 0) {
            notificationProvider.setSmallIcon(smallIconId)
        }
        setMediaNotificationProvider(notificationProvider)

        restorePersistedQueueIfIdle()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NOTIFICATION_SERVICE) as? NotificationManager ?: return
            if (nm.getNotificationChannel(CHANNEL_ID) == null) {
                val ch = NotificationChannel(
                    CHANNEL_ID,
                    "GS Music Playback",
                    NotificationManager.IMPORTANCE_LOW
                ).apply {
                    description = "Ongoing music playback controls"
                    setShowBadge(false)
                }
                nm.createNotificationChannel(ch)
            }
        }
    }

    private fun restorePersistedQueueIfIdle() {
        try {
            queueContextJson = MusicQueueStore.loadQueueContext(this)
            val savedTracks = MusicQueueStore.loadTracks(this)
            if (savedTracks.length() == 0) return

            val mediaItems = ArrayList<MediaItem>()
            trackMetaList.clear()
            trackMetaById.clear()
            for (i in 0 until savedTracks.length()) {
                val obj = savedTracks.optJSONObject(i) ?: continue
                val mi = buildMediaItem(obj) ?: continue
                trackMetaList.add(obj)
                trackMetaById[obj.optString("id")] = obj
                mediaItems.add(mi)
            }
            if (mediaItems.isEmpty()) return

            val savedIdx = MusicQueueStore.loadIndex(this).coerceIn(0, mediaItems.size - 1)
            val savedPos = MusicQueueStore.loadPositionMs(this).coerceAtLeast(0L)
            applyRepeatModeString(MusicQueueStore.loadRepeatMode(this))
            player.shuffleModeEnabled = MusicQueueStore.loadShuffle(this)
            player.setPlaybackSpeed(MusicQueueStore.loadPlaybackRate(this).coerceIn(0.25f, 10f))
            player.setMediaItems(mediaItems, savedIdx, savedPos)
            player.playWhenReady = false
            player.prepare()
        } catch (t: Throwable) {
            Log.w(TAG, "Queue restore skipped", t)
        }
    }

    private fun isoNowUtc(): String {
        val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        fmt.timeZone = TimeZone.getTimeZone("UTC")
        return fmt.format(Date())
    }

    private fun startHistoryTimer() {
        mainHandler.removeCallbacks(historyFlushRunnable)
        val mediaId = player.currentMediaItem?.mediaId?.trim().orEmpty()
        if (mediaId.isEmpty()) return
        if (activeTrackId != mediaId) {
            activeTrackId = mediaId
            activeTrackAccumMs = 0L
            activeTrackLoggedId = ""
        }
        if (activeTrackPlayStartElapsedMs == 0L) {
            activeTrackPlayStartElapsedMs = SystemClock.elapsedRealtime()
        }
        if (activeTrackLoggedId != mediaId) {
            mainHandler.postDelayed(historyFlushRunnable, 3_000L)
        }
    }

    private fun flushActiveTrackListening(stillPlaying: Boolean) {
        val now = SystemClock.elapsedRealtime()
        if (activeTrackPlayStartElapsedMs > 0L) {
            val delta = (now - activeTrackPlayStartElapsedMs).coerceAtLeast(0L)
            activeTrackAccumMs += delta
            activeTrackPlayStartElapsedMs = if (stillPlaying) now else 0L
        }
        val tid = activeTrackId
        if (tid.isEmpty() || activeTrackLoggedId == tid) return
        val meta = trackMetaById[tid] ?: return
        val isPreview = meta.optBoolean("isPreview", false)
        val thresholdMs = if (isPreview) 8_000L else 12_000L
        if (activeTrackAccumMs >= thresholdMs) {
            activeTrackLoggedId = tid
            val entry = JSONObject().apply {
                put("id", tid)
                put("title", meta.optString("title", "Unknown Track"))
                put("artist", meta.optString("artist", "GaneshSpace Music"))
                put("album", meta.optString("album", "GaneshSpace"))
                put("artworkUrl", meta.optString("artworkUrl", ""))
                put("streamUrl", meta.optString("streamUrl", ""))
                put("durationSec", meta.optDouble("durationSec", 0.0))
                put("isPreview", isPreview)
                put("rawJson", meta.optString("rawJson", ""))
                put("playedAt", isoNowUtc())
                put("listenedSeconds", (activeTrackAccumMs / 1000L).coerceAtLeast(1L))
            }
            MusicQueueStore.appendPlayedHistory(this, entry)
            broadcastEvent(EVENT_PLAYED_HISTORY_UPDATED, Bundle.EMPTY)
        }
    }

    private fun resetActiveTrackListening(nextMediaId: String?, isPlayingNow: Boolean) {
        mainHandler.removeCallbacks(historyFlushRunnable)
        activeTrackId = nextMediaId?.trim().orEmpty()
        activeTrackAccumMs = 0L
        activeTrackPlayStartElapsedMs = if (isPlayingNow && activeTrackId.isNotEmpty()) {
            SystemClock.elapsedRealtime()
        } else {
            0L
        }
        activeTrackLoggedId = ""
        if (isPlayingNow && activeTrackId.isNotEmpty()) {
            mainHandler.postDelayed(historyFlushRunnable, 3_000L)
        }
    }

    private val playerListener = object : Player.Listener {
        override fun onIsPlayingChanged(isPlaying: Boolean) {
            if (isPlaying) {
                consecutiveErrors = 0
                startHistoryTimer()
            } else {
                flushActiveTrackListening(stillPlaying = false)
                mainHandler.removeCallbacks(historyFlushRunnable)
            }
            persistSnapshot()
        }

        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
            flushActiveTrackListening(stillPlaying = false)
            consecutiveErrors = 0
            resetActiveTrackListening(mediaItem?.mediaId, player.isPlaying)
            persistSnapshot()
            checkReplenishNeeded()
        }

        override fun onPlayerError(error: PlaybackException) {
            val failedIdx = player.currentMediaItemIndex
            val failedId = player.currentMediaItem?.mediaId ?: ""
            Log.w(TAG, "Playback error on idx=$failedIdx id=$failedId code=${error.errorCodeName}")

            // Do not auto-skip on error: pause cleanly on the current track and surface warning in Player UI.
            consecutiveErrors = 0
            player.playWhenReady = false
            broadcastEvent(
                EVENT_PLAYBACK_ERROR,
                Bundle().apply {
                    putString("trackId", failedId)
                    putString(
                        "message",
                        "Playback stopped. Tap Play to retry or allow background permission."
                    )
                    putBoolean("fatal", true)
                }
            )
        }

        override fun onPlaybackStateChanged(playbackState: Int) {
            if (playbackState == Player.STATE_ENDED) {
                flushActiveTrackListening(stillPlaying = false)
                // Playlist finished without repeat-all -> try native replenishment before stopping
                checkReplenishNeeded(forceNow = true)
            }
        }
    }

    private fun applyRepeatModeString(mode: String) {
        player.repeatMode = when (mode.lowercase()) {
            "one" -> Player.REPEAT_MODE_ONE
            "all" -> Player.REPEAT_MODE_ALL
            else -> Player.REPEAT_MODE_OFF
        }
    }

    private fun repeatModeToString(mode: Int): String = when (mode) {
        Player.REPEAT_MODE_ONE -> "one"
        Player.REPEAT_MODE_ALL -> "all"
        else -> "off"
    }

    private fun serializeTrackArray(): JSONArray {
        val arr = JSONArray()
        for (obj in trackMetaList) {
            arr.put(obj)
        }
        return arr
    }

    private fun persistSnapshot() {
        try {
            MusicQueueStore.savePlaybackState(
                this,
                player.currentMediaItemIndex,
                player.currentPosition,
                repeatModeToString(player.repeatMode),
                player.shuffleModeEnabled,
                player.playbackParameters.speed
            )
        } catch (_: Throwable) {
        }
    }

    private fun broadcastEvent(action: String, extras: Bundle) {
        val session = mediaSession ?: return
        try {
            session.broadcastCustomCommand(SessionCommand(action, Bundle.EMPTY), extras)
        } catch (_: Throwable) {
        }
    }

    private fun broadcastQueueChanged() {
        val extras = Bundle().apply {
            putString("tracksJson", serializeTrackArray().toString())
            putInt("currentIndex", player.currentMediaItemIndex)
        }
        broadcastEvent(EVENT_QUEUE_CHANGED, extras)
    }

    private fun checkReplenishNeeded(forceNow: Boolean = false) {
        if (player.repeatMode == Player.REPEAT_MODE_ONE) return
        val total = player.mediaItemCount
        if (total == 0) return
        val idx = player.currentMediaItemIndex
        val remaining = total - 1 - idx
        if (!forceNow && remaining > 5) return

        val now = System.currentTimeMillis()
        if (!forceNow && now - lastNeedsMoreNotifiedAt < 8_000L) return
        lastNeedsMoreNotifiedAt = now

        // Notify frontend (when active) AND also run autonomous native replenishment so
        // extended screen-off playback continues even when WebView is suspended.
        broadcastEvent(EVENT_QUEUE_NEEDS_MORE, Bundle.EMPTY)
        replenishQueueNatively()
    }

    private fun replenishQueueNatively() {
        val ctxObj = queueContextJson ?: MusicQueueStore.loadQueueContext(this) ?: return
        if (!ctxObj.optBoolean("radioEnabled", true)) return
        if (trackMetaList.isEmpty()) return
        if (!replenishing.compareAndSet(false, true)) return

        val seedMeta = trackMetaList.lastOrNull() ?: run {
            replenishing.set(false)
            return
        }
        val backendOrigin = ctxObj.optString("backendOrigin", "https://ganeshspacemusics.vercel.app")
            .trimEnd('/')
        val audioQuality = ctxObj.optString("audioQuality", "320kbps")
        val existingIds = HashSet<String>(trackMetaById.keys)

        val excludeIds = JSONArray()
        existingIds.forEach { excludeIds.put(it) }
        val ctxExcludeIds = ctxObj.optJSONArray("excludeIds")
        if (ctxExcludeIds != null) {
            for (i in 0 until ctxExcludeIds.length()) {
                val idVal = ctxExcludeIds.optString(i)
                if (idVal.isNotEmpty() && existingIds.add(idVal)) excludeIds.put(idVal)
            }
        }
        val excludeTitles = JSONArray()
        for (t in trackMetaList) {
            val title = t.optString("title")
            if (title.isNotEmpty()) excludeTitles.put(title)
        }
        val ctxExcludeTitles = ctxObj.optJSONArray("excludeTitles")
        if (ctxExcludeTitles != null) {
            for (i in 0 until ctxExcludeTitles.length()) {
                val tv = ctxExcludeTitles.optString(i)
                if (tv.isNotEmpty()) excludeTitles.put(tv)
            }
        }

        val seedSongJson = try {
            val rawStr = seedMeta.optString("rawJson")
            if (rawStr.isNotEmpty()) JSONObject(rawStr) else seedMeta
        } catch (_: Throwable) {
            seedMeta
        }

        val body = JSONObject().apply {
            put("seedSong", seedSongJson)
            put("excludeIds", excludeIds)
            put("excludeTitles", excludeTitles)
            put("followedArtists", ctxObj.optJSONArray("followedArtists") ?: JSONArray())
            put("selectedArtists", ctxObj.optJSONArray("selectedArtists") ?: JSONArray())
            put("preferredLanguages", ctxObj.optJSONArray("preferredLanguages") ?: JSONArray().put("hindi"))
            put("artworkSource", ctxObj.optString("artworkSource", "jiosaavn"))
            put("limit", 18)
        }

        ioExecutor.execute {
            try {
                val url = URL("$backendOrigin/api/music/queue/next")
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 15_000
                    readTimeout = 20_000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json")
                }
                OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                    writer.write(body.toString())
                    writer.flush()
                }
                val code = conn.responseCode
                if (code in 200..299) {
                    val text = BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use {
                        it.readText()
                    }
                    val parsed = JSONObject(text)
                    val incoming = parsed.optJSONArray("tracks") ?: JSONArray()
                    val addedObjects = ArrayList<JSONObject>()
                    for (i in 0 until incoming.length()) {
                        val s = incoming.optJSONObject(i) ?: continue
                        val sid = s.optString("id").trim()
                        if (sid.isEmpty() || trackMetaById.containsKey(sid)) continue
                        val qMap = s.optJSONObject("streamUrlsByQuality")
                        val streamUrl = qMap?.optString(audioQuality)?.takeIf { it.isNotEmpty() }
                            ?: qMap?.optString("320kbps")?.takeIf { it.isNotEmpty() }
                            ?: qMap?.optString("160kbps")?.takeIf { it.isNotEmpty() }
                            ?: qMap?.optString("96kbps")?.takeIf { it.isNotEmpty() }
                            ?: s.optString("streamUrl").takeIf { it.isNotEmpty() }
                            ?: s.optString("itunesPreviewUrl")
                        if (streamUrl.isNullOrEmpty()) continue
                        val packed = JSONObject().apply {
                            put("id", sid)
                            put("title", s.optString("title", "Unknown Track"))
                            put("artist", s.optString("primaryArtistsText", s.optString("subtitle", "GaneshSpace Music")))
                            put("album", s.optString("albumName", "GaneshSpace"))
                            put("artworkUrl", s.optString("image", ""))
                            put("streamUrl", streamUrl)
                            put("durationSec", s.optDouble("durationSec", 0.0))
                            put("isPreview", s.optBoolean("isPreviewOnly", false))
                            put("rawJson", s.toString())
                        }
                        addedObjects.add(packed)
                    }
                    if (addedObjects.isNotEmpty()) {
                        mainHandler.post {
                            appendTracksInternal(addedObjects, autoStartIfEnded = true)
                        }
                    }
                }
                conn.disconnect()
            } catch (t: Throwable) {
                Log.w(TAG, "Background queue replenish failed", t)
            } finally {
                replenishing.set(false)
            }
        }
    }

    private fun appendTracksInternal(items: List<JSONObject>, autoStartIfEnded: Boolean = false) {
        val newMedia = ArrayList<MediaItem>()
        for (obj in items) {
            val id = obj.optString("id").trim()
            if (id.isEmpty() || trackMetaById.containsKey(id)) continue
            val mi = buildMediaItem(obj) ?: continue
            trackMetaList.add(obj)
            trackMetaById[id] = obj
            newMedia.add(mi)
        }
        if (newMedia.isEmpty()) return

        val wasEnded = player.playbackState == Player.STATE_ENDED
        player.addMediaItems(newMedia)
        if (autoStartIfEnded && wasEnded) {
            val nextIdx = (player.currentMediaItemIndex + 1).coerceAtMost(player.mediaItemCount - 1)
            player.seekToDefaultPosition(nextIdx)
            player.prepare()
            player.playWhenReady = true
        }
        MusicQueueStore.saveQueue(
            this,
            serializeTrackArray(),
            player.currentMediaItemIndex,
            player.currentPosition
        )
        broadcastQueueChanged()
    }

    private val sessionCallback = object : MediaSession.Callback {
        override fun onConnect(
            session: MediaSession,
            controller: MediaSession.ControllerInfo
        ): MediaSession.ConnectionResult {
            val sessionCommands = MediaSession.ConnectionResult.DEFAULT_SESSION_COMMANDS
                .buildUpon()
                .add(SessionCommand(CMD_SET_QUEUE, Bundle.EMPTY))
                .add(SessionCommand(CMD_ADD_TO_QUEUE, Bundle.EMPTY))
                .add(SessionCommand(CMD_INSERT_NEXT, Bundle.EMPTY))
                .add(SessionCommand(CMD_REMOVE_AT, Bundle.EMPTY))
                .add(SessionCommand(CMD_REORDER, Bundle.EMPTY))
                .add(SessionCommand(CMD_UPDATE_TRACK_URL, Bundle.EMPTY))
                .add(SessionCommand(CMD_SET_CONTEXT, Bundle.EMPTY))
                .add(SessionCommand(CMD_GET_QUEUE, Bundle.EMPTY))
                .add(SessionCommand(CMD_STOP_CLEAR, Bundle.EMPTY))
                .build()
            return MediaSession.ConnectionResult.AcceptedResultBuilder(session)
                .setAvailableSessionCommands(sessionCommands)
                .build()
        }

        override fun onCustomCommand(
            session: MediaSession,
            controller: MediaSession.ControllerInfo,
            customCommand: SessionCommand,
            args: Bundle
        ): ListenableFuture<SessionResult> {
            when (customCommand.customAction) {
                CMD_SET_QUEUE -> {
                    val tracksStr = args.getString("tracksJson", "[]")
                    val startIndex = args.getInt("startIndex", 0)
                    val startPosMs = args.getLong("startPositionMs", 0L)
                    val autoPlay = args.getBoolean("autoPlay", true)
                    val repeatMode = args.getString("repeatMode", "off") ?: "off"
                    val shuffle = args.getBoolean("shuffle", false)
                    val rate = args.getFloat("playbackRate", 1f).coerceIn(0.25f, 10f)
                    val volume = args.getFloat("volume", 0.85f).coerceIn(0f, 1f)
                    val muted = args.getBoolean("muted", false)

                    val arr = try { JSONArray(tracksStr) } catch (_: Throwable) { JSONArray() }
                    val mediaItems = ArrayList<MediaItem>()
                    trackMetaList.clear()
                    trackMetaById.clear()
                    for (i in 0 until arr.length()) {
                        val obj = arr.optJSONObject(i) ?: continue
                        val mi = buildMediaItem(obj) ?: continue
                        trackMetaList.add(obj)
                        trackMetaById[obj.optString("id")] = obj
                        mediaItems.add(mi)
                    }
                    if (mediaItems.isNotEmpty()) {
                        val safeIdx = startIndex.coerceIn(0, mediaItems.size - 1)
                        consecutiveErrors = 0
                        applyRepeatModeString(repeatMode)
                        player.shuffleModeEnabled = shuffle
                        player.setPlaybackSpeed(rate)
                        player.volume = if (muted) 0f else volume
                        player.setMediaItems(mediaItems, safeIdx, startPosMs.coerceAtLeast(0L))
                        player.prepare()
                        player.playWhenReady = autoPlay
                        MusicQueueStore.saveQueue(this@MusicPlaybackService, serializeTrackArray(), safeIdx, startPosMs)
                        MusicQueueStore.savePlaybackState(this@MusicPlaybackService, safeIdx, startPosMs, repeatMode, shuffle, rate)
                        broadcastQueueChanged()
                    }
                }

                CMD_ADD_TO_QUEUE -> {
                    val tracksStr = args.getString("tracksJson", "[]")
                    val arr = try { JSONArray(tracksStr) } catch (_: Throwable) { JSONArray() }
                    val list = ArrayList<JSONObject>()
                    for (i in 0 until arr.length()) {
                        arr.optJSONObject(i)?.let { list.add(it) }
                    }
                    appendTracksInternal(list, autoStartIfEnded = false)
                }

                CMD_INSERT_NEXT -> {
                    val trackStr = args.getString("trackJson", "")
                    val obj = try { JSONObject(trackStr) } catch (_: Throwable) { null }
                    if (obj != null) {
                        val id = obj.optString("id").trim()
                        val mi = buildMediaItem(obj)
                        if (id.isNotEmpty() && mi != null) {
                            val curIdx = player.currentMediaItemIndex
                            if (curIdx < 0 || trackMetaList.isEmpty()) {
                                appendTracksInternal(listOf(obj))
                            } else {
                                // Remove duplicate strictly after curIdx
                                for (i in trackMetaList.size - 1 downTo curIdx + 1) {
                                    if (trackMetaList[i].optString("id") == id) {
                                        trackMetaList.removeAt(i)
                                        player.removeMediaItem(i)
                                    }
                                }
                                val insertIdx = (curIdx + 1).coerceAtMost(trackMetaList.size)
                                trackMetaList.add(insertIdx, obj)
                                trackMetaById[id] = obj
                                player.addMediaItem(insertIdx, mi)
                                MusicQueueStore.saveQueue(
                                    this@MusicPlaybackService,
                                    serializeTrackArray(),
                                    player.currentMediaItemIndex,
                                    player.currentPosition
                                )
                                broadcastQueueChanged()
                            }
                        }
                    }
                }

                CMD_REMOVE_AT -> {
                    val idx = args.getInt("index", -1)
                    if (idx in trackMetaList.indices) {
                        val removed = trackMetaList.removeAt(idx)
                        trackMetaById.remove(removed.optString("id"))
                        if (idx < player.mediaItemCount) {
                            player.removeMediaItem(idx)
                        }
                        MusicQueueStore.saveQueue(
                            this@MusicPlaybackService,
                            serializeTrackArray(),
                            player.currentMediaItemIndex,
                            player.currentPosition
                        )
                        broadcastQueueChanged()
                    }
                }

                CMD_REORDER -> {
                    val fromIdx = args.getInt("fromIndex", -1)
                    val toIdx = args.getInt("toIndex", -1)
                    if (fromIdx in trackMetaList.indices && toIdx in trackMetaList.indices && fromIdx != toIdx) {
                        val moved = trackMetaList.removeAt(fromIdx)
                        trackMetaList.add(toIdx, moved)
                        player.moveMediaItem(fromIdx, toIdx)
                        MusicQueueStore.saveQueue(
                            this@MusicPlaybackService,
                            serializeTrackArray(),
                            player.currentMediaItemIndex,
                            player.currentPosition
                        )
                        broadcastQueueChanged()
                    }
                }

                CMD_UPDATE_TRACK_URL -> {
                    val trackId = args.getString("trackId", "").trim()
                    val trackStr = args.getString("trackJson", "")
                    val updatedObj = try { JSONObject(trackStr) } catch (_: Throwable) { null }
                    if (trackId.isNotEmpty() && updatedObj != null) {
                        val idx = trackMetaList.indexOfFirst { it.optString("id") == trackId }
                        if (idx >= 0) {
                            trackMetaList[idx] = updatedObj
                            trackMetaById[trackId] = updatedObj
                            // Only replace MediaItem when NOT currently playing a real stream (prevents mid-song blip),
                            // while still allowing replacement of an empty "about:blank" placeholder URI.
                            val isCurrent = idx == player.currentMediaItemIndex
                            val currentUri = if (isCurrent) {
                                player.currentMediaItem?.localConfiguration?.uri?.toString().orEmpty()
                            } else {
                                ""
                            }
                            if (!isCurrent || currentUri.isEmpty() || currentUri == "about:blank") {
                                buildMediaItem(updatedObj)?.let { newItem ->
                                    player.replaceMediaItem(idx, newItem)
                                    if (isCurrent && player.playWhenReady) {
                                        player.prepare()
                                    }
                                }
                            }
                            MusicQueueStore.saveQueue(
                                this@MusicPlaybackService,
                                serializeTrackArray(),
                                player.currentMediaItemIndex,
                                player.currentPosition
                            )
                        }
                    }
                }

                CMD_SET_CONTEXT -> {
                    val ctxStr = args.getString("contextJson", "")
                    if (ctxStr.isNotEmpty()) {
                        try {
                            queueContextJson = JSONObject(ctxStr)
                            MusicQueueStore.saveQueueContext(this@MusicPlaybackService, ctxStr)
                        } catch (_: Throwable) {
                        }
                    }
                }

                CMD_GET_QUEUE -> {
                    val res = Bundle().apply {
                        putString("tracksJson", serializeTrackArray().toString())
                        putInt("currentIndex", player.currentMediaItemIndex)
                    }
                    return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS, res))
                }

                CMD_STOP_CLEAR -> {
                    player.playWhenReady = false
                    player.stop()
                    player.clearMediaItems()
                    trackMetaList.clear()
                    trackMetaById.clear()
                    MusicQueueStore.clearQueue(this@MusicPlaybackService)
                    broadcastQueueChanged()
                }
            }
            return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
        }
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? {
        return mediaSession
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // Keep playing in foreground when user swipes away the recents card while actively playing!
        val activePlayer = mediaSession?.player
        if (activePlayer == null || !activePlayer.playWhenReady || activePlayer.mediaItemCount == 0) {
            stopSelf()
        }
    }

    override fun onDestroy() {
        flushActiveTrackListening(stillPlaying = false)
        mainHandler.removeCallbacks(historyFlushRunnable)
        persistSnapshot()
        ioExecutor.shutdownNow()
        mediaSession?.run {
            player.removeListener(playerListener)
            player.release()
            release()
            mediaSession = null
        }
        super.onDestroy()
    }
}
