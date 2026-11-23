package live.pinglet.app.chat

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import live.pinglet.app.auth.TokenStore
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

class NotificationApi(private val tokenStore: TokenStore) {
    private val API_BASE_URL = "https://backend.anshulshakya18168.workers.dev"

    suspend fun sendTestNotification(): String {
        val token = tokenStore.read()?.accessToken
            ?: throw IOException("Your session has expired. Please sign in again.")

        return withContext(Dispatchers.IO) {
            val body = """
                |{
                |  "type": "system",
                |  "title": "Test notification from Pinglet",
                |  "body": "This is a test notification sent from your profile.",
                |  "priority": "normal",
                |  "channels": ["in_app", "push"]
                |}
                |""".trimMargin()

            val connection = URL("$API_BASE_URL/api/notifications").openConnection() as HttpURLConnection
            try {
                connection.requestMethod = "POST"
                connection.connectTimeout = 15_000
                connection.readTimeout = 15_000
                connection.setRequestProperty("Accept", "application/json")
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                connection.setRequestProperty("Authorization", "Bearer $token")
                connection.doOutput = true
                connection.outputStream.use { it.write(body.toByteArray()) }

                val status = connection.responseCode
                val stream = if (status < 400) connection.inputStream else connection.errorStream
                val response = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()

                if (status !in 200..299) {
                    throw IOException("Test notification failed ($status): $response")
                }
                "Test notification sent"
            } finally {
                connection.disconnect()
            }
        }
    }
}
