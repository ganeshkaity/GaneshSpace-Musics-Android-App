package com.ganeshspace.musics

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import java.net.HttpURLConnection
import java.net.URL

/**
 * Native Firebase Cloud Messaging service for GaneshSpace Music Capacitor APK.
 *
 * - Generates/persists native Android FCM tokens (works reliably in background & screen-off,
 *   unlike WebView Web Push which is unsupported on Android System WebView).
 * - Displays foreground notifications in the Android notification tray with big-picture artwork.
 * - Routes notification tap intents to MainActivity with `extra_notification_url`.
 */
class MusicMessagingService : FirebaseMessagingService() {

    companion object {
        private const val TAG = "GSMusicFCM"
        const val CHANNEL_ID = "gs_music_updates"
        private const val CHANNEL_NAME = "Music Updates & Drops"
        private const val CHANNEL_DESC = "New song drops, personalized mixes, and mood alerts"

        const val EXTRA_NOTIFICATION_URL = "gs_notification_url"

        private const val PREFS_NAME = "gs_fcm_native_v1"
        private const val KEY_FCM_TOKEN = "fcm_token"
        private const val KEY_PENDING_URL = "pending_notification_url"

        @Volatile
        var onTokenListener: ((String) -> Unit)? = null

        @Volatile
        var onMessageListener: ((title: String, body: String, image: String, url: String) -> Unit)? = null

        private fun prefs(context: Context) =
            context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

        fun ensureNotificationChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                    ?: return
                if (nm.getNotificationChannel(CHANNEL_ID) == null) {
                    val channel = NotificationChannel(
                        CHANNEL_ID,
                        CHANNEL_NAME,
                        NotificationManager.IMPORTANCE_HIGH
                    ).apply {
                        description = CHANNEL_DESC
                        enableLights(true)
                        lightColor = Color.parseColor("#1ED760")
                        enableVibration(true)
                        setShowBadge(true)
                    }
                    nm.createNotificationChannel(channel)
                }
            }
        }

        fun saveToken(context: Context, token: String) {
            val clean = token.trim()
            if (clean.isEmpty()) return
            try {
                prefs(context).edit().putString(KEY_FCM_TOKEN, clean).apply()
            } catch (_: Throwable) {
            }
        }

        fun getSavedToken(context: Context): String {
            return try {
                prefs(context).getString(KEY_FCM_TOKEN, "")?.trim().orEmpty()
            } catch (_: Throwable) {
                ""
            }
        }

        fun savePendingUrl(context: Context, rawUrl: String) {
            val clean = sanitizeInAppUrl(rawUrl)
            if (clean.isEmpty()) return
            try {
                prefs(context).edit().putString(KEY_PENDING_URL, clean).apply()
            } catch (_: Throwable) {
            }
        }

        fun consumePendingUrl(context: Context): String {
            return try {
                val p = prefs(context)
                val url = p.getString(KEY_PENDING_URL, "")?.trim().orEmpty()
                if (url.isNotEmpty()) {
                    p.edit().remove(KEY_PENDING_URL).apply()
                }
                sanitizeInAppUrl(url)
            } catch (_: Throwable) {
                ""
            }
        }

        fun sanitizeInAppUrl(rawUrl: String?): String {
            val trimmed = rawUrl?.trim().orEmpty()
            if (trimmed.isEmpty()) return ""
            return if (trimmed.startsWith("/") && !trimmed.startsWith("//")) trimmed else ""
        }
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        saveToken(this, token)
        Log.d(TAG, "FCM token refreshed (len=${token.length})")
        onTokenListener?.invoke(token)
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)
        ensureNotificationChannel(this)

        val title = remoteMessage.notification?.title
            ?.takeIf { it.isNotBlank() }
            ?: remoteMessage.data["title"]?.takeIf { it.isNotBlank() }
            ?: "GaneshSpace Music"
        val body = remoteMessage.notification?.body
            ?.takeIf { it.isNotBlank() }
            ?: remoteMessage.data["body"]?.takeIf { it.isNotBlank() }
            ?: "New vibes are waiting for you."
        val imageUrl = remoteMessage.notification?.imageUrl?.toString()
            ?.takeIf { it.startsWith("http://") || it.startsWith("https://") }
            ?: remoteMessage.data["image"]
                ?.takeIf { it.startsWith("http://") || it.startsWith("https://") }
                .orEmpty()
        val targetUrl = sanitizeInAppUrl(remoteMessage.data["url"]).ifEmpty { "/musics" }

        onMessageListener?.invoke(title, body, imageUrl, targetUrl)

        if (!canPostNotifications()) {
            Log.d(TAG, "POST_NOTIFICATIONS not granted; skipping tray notification")
            return
        }

        val tapIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(EXTRA_NOTIFICATION_URL, targetUrl)
            putExtra("url", targetUrl)
        }
        val requestCode = ((title.hashCode() * 31) + targetUrl.hashCode()) and 0x7FFFFFFF
        val pendingIntent = PendingIntent.getActivity(
            this,
            requestCode,
            tapIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val smallIconRes = resources.getIdentifier("ic_notification_icon", "drawable", packageName)
            .takeIf { it != 0 } ?: R.mipmap.ic_launcher

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(smallIconRes)
            .setColor(ContextCompat.getColor(this, R.color.colorAccent))
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_RECOMMENDATION)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)

        val bitmap = if (imageUrl.isNotEmpty()) downloadBitmap(imageUrl) else null
        if (bitmap != null) {
            builder.setLargeIcon(bitmap)
            builder.setStyle(
                NotificationCompat.BigPictureStyle()
                    .bigPicture(bitmap)
                    .bigLargeIcon(null as Bitmap?)
                    .setSummaryText(body)
            )
        }

        try {
            val notifId = (System.currentTimeMillis() and 0x7FFFFFFF).toInt()
            NotificationManagerCompat.from(this).notify(notifId, builder.build())
        } catch (se: SecurityException) {
            Log.w(TAG, "Unable to post notification due to permission", se)
        } catch (t: Throwable) {
            Log.w(TAG, "Unable to post notification", t)
        }
    }

    private fun canPostNotifications(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            NotificationManagerCompat.from(this).areNotificationsEnabled()
        }
    }

    private fun downloadBitmap(urlStr: String): Bitmap? {
        var conn: HttpURLConnection? = null
        return try {
            val url = URL(urlStr)
            conn = (url.openConnection() as HttpURLConnection).apply {
                connectTimeout = 6_000
                readTimeout = 6_000
                instanceFollowRedirects = true
                doInput = true
            }
            conn.connect()
            if (conn.responseCode !in 200..299) return null
            conn.inputStream.use { stream ->
                val raw = BitmapFactory.decodeStream(stream) ?: return null
                // Cap huge remote artwork safely to avoid TransactionTooLarge / OOM in notification tray
                val maxDim = 1024
                if (raw.width > maxDim || raw.height > maxDim) {
                    val scale = maxDim.toFloat() / maxOf(raw.width, raw.height).toFloat()
                    val scaled = Bitmap.createScaledBitmap(
                        raw,
                        (raw.width * scale).toInt().coerceAtLeast(1),
                        (raw.height * scale).toInt().coerceAtLeast(1),
                        true
                    )
                    if (scaled != raw) raw.recycle()
                    scaled
                } else {
                    raw
                }
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Artwork download skipped for notification", t)
            null
        } finally {
            try {
                conn?.disconnect()
            } catch (_: Throwable) {
            }
        }
    }
}
