package live.pinglet.app.fcm

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import live.pinglet.app.MainActivity
import live.pinglet.app.R
import live.pinglet.app.auth.EncryptedTokenStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking

class PingletFirebaseMessagingService : FirebaseMessagingService() {
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        serviceScope.launch {
            try {
                fcmStore.edit {
                    it[stringPreferencesKey("fcm_token")] = token
                }
                NotificationRepository(
                    applicationContext,
                    EncryptedTokenStore.getInstance(applicationContext)
                ).registerDevice(token)
            } catch (error: Exception) {
                Log.e("PingletNotifications", "Could not register refreshed FCM token", error)
            }
        }
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)
        val notification = remoteMessage.notification
        if (notification != null || remoteMessage.data.isNotEmpty()) {
            showNotification(
                notification?.title ?: remoteMessage.data["title"] ?: "Pinglet",
                notification?.body ?: remoteMessage.data["body"].orEmpty(),
                remoteMessage.data
            )
        }
    }

    private fun showNotification(title: String, body: String, data: Map<String, String> = emptyMap()) {
        val channelId = "pinglet_fcm"
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(
                NotificationChannel(
                    channelId,
                    "Pinglet",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Pinglet push notifications"
                }
            )
        }

        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            data.forEach { (key, value) ->
                putExtra(key, value)
            }
        }
        val pendingIntent = PendingIntent.getActivity(
            this,
            data["notificationId"]?.hashCode() ?: 0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val builder = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_HIGH)

        val notificationId = data["notificationId"]?.hashCode()
            ?: System.currentTimeMillis().toInt()
        NotificationManagerCompat.from(this).notify(notificationId, builder.build())
    }
}

val Context.fcmStore by preferencesDataStore(name = "pinglet_fcm")

val Context.fcmToken: String?
    get() = runBlocking(Dispatchers.IO) {
        fcmStore.data.first()[stringPreferencesKey("fcm_token")]
    }
