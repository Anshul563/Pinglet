package live.pinglet.app.fcm

import android.content.Context
import android.util.Log
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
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
        PingletNotificationHelper.show(this, title, body, data)
    }
}

val Context.fcmStore by preferencesDataStore(name = "pinglet_fcm")

val Context.fcmToken: String?
    get() = runBlocking(Dispatchers.IO) {
        fcmStore.data.first()[stringPreferencesKey("fcm_token")]
    }
