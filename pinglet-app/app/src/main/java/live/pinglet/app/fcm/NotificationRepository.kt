package live.pinglet.app.fcm

import android.content.Context
import live.pinglet.app.auth.TokenStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

class NotificationRepository(
    private val context: Context,
    private val tokenStore: TokenStore
) {
    suspend fun registerDevice(fcmToken: String, platform: String = "android") = withContext(Dispatchers.IO) {
        val accessToken = tokenStore.read()?.accessToken
            ?: return@withContext
        val body = buildJsonObject {
            put("token", fcmToken)
            put("platform", platform)
        }.toString()
        val connection = URL("$API_BASE_URL/api/notifications/devices").openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.connectTimeout = CONNECT_TIMEOUT_MILLIS
            connection.readTimeout = READ_TIMEOUT_MILLIS
            connection.setRequestProperty("Accept", "application/json")
            connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            connection.setRequestProperty("Authorization", "Bearer $accessToken")
            connection.doOutput = true
            connection.outputStream.use { it.write(body.toByteArray()) }
            val status = connection.responseCode
            if (status !in 200..299) {
                throw IOException("Device registration failed ($status)")
            }
        } finally {
            connection.disconnect()
        }
    }

    private companion object {
        const val API_BASE_URL = "https://backend.anshulshakya18168.workers.dev"
        const val CONNECT_TIMEOUT_MILLIS = 15_000
        const val READ_TIMEOUT_MILLIS = 15_000
    }
}
