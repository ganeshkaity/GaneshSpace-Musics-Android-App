package com.ganeshspace.musics

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Lightweight SharedPreferences snapshot of the active queue, position, and recommendation
 * context so MusicPlaybackService can restore playback state and replenish tracks cleanly
 * if Android recreates the service while the WebView is suspended.
 */
object MusicQueueStore {
    private const val PREFS_NAME = "gs_music_native_queue_v1"
    private const val KEY_TRACKS = "tracks_json"
    private const val KEY_INDEX = "current_index"
    private const val KEY_POSITION_MS = "position_ms"
    private const val KEY_REPEAT = "repeat_mode"
    private const val KEY_SHUFFLE = "shuffle"
    private const val KEY_RATE = "playback_rate"
    private const val KEY_CONTEXT = "queue_context_json"
    private const val KEY_PLAYED_HISTORY = "played_history_json"

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun saveQueue(
        context: Context,
        tracksJson: JSONArray,
        currentIndex: Int,
        positionMs: Long
    ) {
        try {
            val capped = JSONArray()
            val max = minOf(tracksJson.length(), 100)
            for (i in 0 until max) {
                capped.put(tracksJson.optJSONObject(i) ?: continue)
            }
            prefs(context).edit()
                .putString(KEY_TRACKS, capped.toString())
                .putInt(KEY_INDEX, currentIndex.coerceAtLeast(0))
                .putLong(KEY_POSITION_MS, positionMs.coerceAtLeast(0L))
                .apply()
        } catch (_: Throwable) {
        }
    }

    fun savePlaybackState(
        context: Context,
        currentIndex: Int,
        positionMs: Long,
        repeatMode: String,
        shuffle: Boolean,
        rate: Float
    ) {
        try {
            prefs(context).edit()
                .putInt(KEY_INDEX, currentIndex.coerceAtLeast(0))
                .putLong(KEY_POSITION_MS, positionMs.coerceAtLeast(0L))
                .putString(KEY_REPEAT, repeatMode)
                .putBoolean(KEY_SHUFFLE, shuffle)
                .putFloat(KEY_RATE, rate)
                .apply()
        } catch (_: Throwable) {
        }
    }

    fun saveQueueContext(context: Context, contextJson: String) {
        try {
            prefs(context).edit().putString(KEY_CONTEXT, contextJson).apply()
        } catch (_: Throwable) {
        }
    }

    fun loadTracks(context: Context): JSONArray {
        return try {
            val raw = prefs(context).getString(KEY_TRACKS, null) ?: return JSONArray()
            JSONArray(raw)
        } catch (_: Throwable) {
            JSONArray()
        }
    }

    fun loadIndex(context: Context): Int = prefs(context).getInt(KEY_INDEX, 0)
    fun loadPositionMs(context: Context): Long = prefs(context).getLong(KEY_POSITION_MS, 0L)
    fun loadRepeatMode(context: Context): String = prefs(context).getString(KEY_REPEAT, "off") ?: "off"
    fun loadShuffle(context: Context): Boolean = prefs(context).getBoolean(KEY_SHUFFLE, false)
    fun loadPlaybackRate(context: Context): Float = prefs(context).getFloat(KEY_RATE, 1f)
    fun loadQueueContext(context: Context): JSONObject? {
        return try {
            val raw = prefs(context).getString(KEY_CONTEXT, null) ?: return null
            JSONObject(raw)
        } catch (_: Throwable) {
            null
        }
    }

    fun clearQueue(context: Context) {
        try {
            prefs(context).edit()
                .remove(KEY_TRACKS)
                .remove(KEY_INDEX)
                .remove(KEY_POSITION_MS)
                .apply()
        } catch (_: Throwable) {
        }
    }

    /**
     * Appends a track played natively (e.g. while screen is off or WebView is suspended)
     * so JS can drain it into Firestore & Continue Listening on return to foreground.
     */
    @Synchronized
    fun appendPlayedHistory(context: Context, entry: JSONObject) {
        try {
            val id = entry.optString("id").trim()
            if (id.isEmpty()) return
            val existing = loadPlayedHistory(context)
            // Keep chronological order; if same track was logged consecutively without another track in between, update it
            if (existing.length() > 0) {
                val last = existing.optJSONObject(existing.length() - 1)
                if (last?.optString("id") == id) {
                    existing.put(existing.length() - 1, entry)
                    prefs(context).edit().putString(KEY_PLAYED_HISTORY, existing.toString()).apply()
                    return
                }
            }
            existing.put(entry)
            val capped = JSONArray()
            val startIdx = (existing.length() - 80).coerceAtLeast(0)
            for (i in startIdx until existing.length()) {
                existing.optJSONObject(i)?.let { capped.put(it) }
            }
            prefs(context).edit().putString(KEY_PLAYED_HISTORY, capped.toString()).apply()
        } catch (_: Throwable) {
        }
    }

    @Synchronized
    fun loadPlayedHistory(context: Context): JSONArray {
        return try {
            val raw = prefs(context).getString(KEY_PLAYED_HISTORY, null) ?: return JSONArray()
            JSONArray(raw)
        } catch (_: Throwable) {
            JSONArray()
        }
    }

    @Synchronized
    fun drainPlayedHistory(context: Context): JSONArray {
        return try {
            val current = loadPlayedHistory(context)
            if (current.length() > 0) {
                prefs(context).edit().remove(KEY_PLAYED_HISTORY).apply()
            }
            current
        } catch (_: Throwable) {
            JSONArray()
        }
    }
}
