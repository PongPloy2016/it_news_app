package com.pongploydev.technewsth.app

import android.Manifest
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.ReadableType
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class LocalNotificationModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext), ActivityEventListener {

    companion object {
        const val NAME = "LocalNotificationModule"
        const val CHANNEL_ID = "news_alerts"
        const val EXTRA_PAYLOAD = "local_notif_payload"
        const val EVENT_OPENED = "onLocalNotificationOpened"
        private const val MAX_IMAGE_DIM = 1024
        private const val MAX_IMAGE_BYTES = 5 * 1024 * 1024
    }

    private val executor = Executors.newCachedThreadPool()

    init {
        reactContext.addActivityEventListener(this)
    }

    override fun getName(): String = NAME

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = reactContext.getSystemService(NotificationManager::class.java) ?: return
            if (manager.getNotificationChannel(CHANNEL_ID) == null) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "ข่าวด่วนไอที (News Alerts)",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "การแจ้งเตือนข่าวสารและสรุปข่าวเทคโนโลยีอัตโนมัติ"
                    enableVibration(true)
                }
                manager.createNotificationChannel(channel)
            }
        }
    }

    private fun fetchBitmap(imageUrl: String?): Bitmap? {
        if (imageUrl.isNullOrBlank()) return null
        if (!imageUrl.startsWith("http://", ignoreCase = true) &&
            !imageUrl.startsWith("https://", ignoreCase = true)
        ) {
            return null
        }

        var connection: HttpURLConnection? = null
        return try {
            val url = URL(imageUrl)
            connection = (url.openConnection() as HttpURLConnection).apply {
                connectTimeout = 4000
                readTimeout = 4000
                instanceFollowRedirects = true
                setRequestProperty("User-Agent", "Mozilla/5.0 TechThaiNews/1.0")
            }
            connection.connect()
            if (connection.responseCode !in 200..299) {
                return null
            }

            val output = ByteArrayOutputStream()
            val buffer = ByteArray(8192)
            var totalBytes = 0
            connection.inputStream.use { input ->
                while (true) {
                    val read = input.read(buffer)
                    if (read == -1) break
                    totalBytes += read
                    if (totalBytes > MAX_IMAGE_BYTES) return null
                    output.write(buffer, 0, read)
                }
            }

            val bytes = output.toByteArray()
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)

            var sampleSize = 1
            while (bounds.outWidth / sampleSize > MAX_IMAGE_DIM ||
                bounds.outHeight / sampleSize > MAX_IMAGE_DIM
            ) {
                sampleSize *= 2
            }

            val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOpts)
        } catch (_: Exception) {
            null
        } finally {
            connection?.disconnect()
        }
    }

    @ReactMethod
    fun showNotification(title: String, body: String, data: ReadableMap?, promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                val granted = ContextCompat.checkSelfPermission(
                    reactContext,
                    Manifest.permission.POST_NOTIFICATIONS
                ) == PackageManager.PERMISSION_GRANTED
                if (!granted) {
                    promise.resolve(false)
                    return
                }
            }

            ensureChannel()

            val payloadJson = JSONObject()
            payloadJson.put("title", title)
            payloadJson.put("body", body)
            var imageUrl: String? = null
            if (data != null) {
                val iterator = data.keySetIterator()
                while (iterator.hasNextKey()) {
                    val key = iterator.nextKey()
                    if (!data.isNull(key)) {
                        when (data.getType(key)) {
                            ReadableType.String -> {
                                val strVal = data.getString(key)
                                payloadJson.put(key, strVal)
                                if (imageUrl == null &&
                                    (key == "image" || key == "imageUrl" || key == "image_url") &&
                                    !strVal.isNullOrBlank()
                                ) {
                                    imageUrl = strVal.trim()
                                }
                            }
                            ReadableType.Number -> payloadJson.put(key, data.getDouble(key).toString())
                            ReadableType.Boolean -> payloadJson.put(key, data.getBoolean(key).toString())
                            else -> {}
                        }
                    }
                }
            }

            val payloadString = payloadJson.toString()
            val smallIcon = R.mipmap.ic_launcher_monochrome

            executor.execute {
                try {
                    val bitmap = fetchBitmap(imageUrl)

                    val launchIntent = Intent(reactContext, MainActivity::class.java).apply {
                        flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                        putExtra(EXTRA_PAYLOAD, payloadString)
                    }

                    val notifId = ((System.currentTimeMillis() and 0x7FFFFFFF)).toInt()
                    val pendingIntent = PendingIntent.getActivity(
                        reactContext,
                        notifId,
                        launchIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )

                    val builder = NotificationCompat.Builder(reactContext, CHANNEL_ID)
                        .setSmallIcon(smallIcon)
                        .setContentTitle(title)
                        .setContentText(body)
                        .setPriority(NotificationCompat.PRIORITY_HIGH)
                        .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                        .setDefaults(NotificationCompat.DEFAULT_ALL)
                        .setAutoCancel(true)
                        .setContentIntent(pendingIntent)

                    if (bitmap != null) {
                        builder
                            .setLargeIcon(bitmap)
                            .setStyle(
                                NotificationCompat.BigPictureStyle()
                                    .bigPicture(bitmap)
                                    .bigLargeIcon(null as Bitmap?)
                                    .setBigContentTitle(title)
                            )
                    } else {
                        builder.setStyle(NotificationCompat.BigTextStyle().bigText(body))
                    }

                    NotificationManagerCompat.from(reactContext).notify(notifId, builder.build())
                    promise.resolve(true)
                } catch (_: SecurityException) {
                    promise.resolve(false)
                } catch (e: Exception) {
                    promise.reject("LOCAL_NOTIF_ERROR", e.message ?: "Failed to show notification", e)
                }
            }
        } catch (e: SecurityException) {
            promise.resolve(false)
        } catch (e: Exception) {
            promise.reject("LOCAL_NOTIF_ERROR", e.message ?: "Failed to show notification", e)
        }
    }

    @ReactMethod
    fun getInitialLocalNotification(promise: Promise) {
        try {
            val activity = reactContext.currentActivity
            val payload = activity?.intent?.getStringExtra(EXTRA_PAYLOAD)
            if (payload != null) {
                activity.intent?.removeExtra(EXTRA_PAYLOAD)
            }
            promise.resolve(payload)
        } catch (e: Exception) {
            promise.resolve(null)
        }
    }

    @ReactMethod
    fun addListener(eventName: String) {
        // Required for RN built-in EventEmitter calls
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // Required for RN built-in EventEmitter calls
    }

    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
        // No-op
    }

    override fun onNewIntent(intent: Intent) {
        val payload = intent.getStringExtra(EXTRA_PAYLOAD) ?: return
        intent.removeExtra(EXTRA_PAYLOAD)
        if (reactContext.hasActiveReactInstance()) {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(EVENT_OPENED, payload)
        }
    }
}
