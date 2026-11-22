package live.pinglet.app.chat

import android.os.Handler
import android.os.Looper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import live.pinglet.app.auth.TokenStore
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URLEncoder
import java.net.URL
import java.util.concurrent.TimeUnit

data class ChatUser(
    val id: String,
    val username: String,
    val firstName: String,
    val lastName: String
) {
    val displayName: String
        get() = listOf(firstName, lastName)
            .filter(String::isNotBlank)
            .joinToString(" ")
            .ifBlank { "@$username" }
}

data class ChatConversation(
    val id: String,
    val participant: ChatUser
)

data class ChatMessage(
    val id: String,
    val senderId: String,
    val clientMessageId: String,
    val text: String,
    val createdAt: Long
)

sealed interface ChatSocketEvent {
    data object Connected : ChatSocketEvent
    data class Message(val value: ChatMessage) : ChatSocketEvent
    data class PresenceSnapshot(val onlineUserIds: Set<String>) : ChatSocketEvent
    data class Presence(val userId: String, val online: Boolean) : ChatSocketEvent
    data class Typing(val userId: String, val isTyping: Boolean) : ChatSocketEvent
    data class Error(val message: String) : ChatSocketEvent
    data class Disconnected(val message: String?) : ChatSocketEvent
}

class ChatApiException(message: String) : IOException(message)

class ChatApi(private val tokenStore: TokenStore) {
    private val httpClient = OkHttpClient.Builder()
        .pingInterval(30, TimeUnit.SECONDS)
        .build()
    private val mainHandler = Handler(Looper.getMainLooper())

    suspend fun getConversations(): List<ChatConversation> {
        val data = request("GET", "/api/chats").data().jsonArray
        return data.map { it.jsonObject.toConversation() }
    }

    suspend fun searchUsers(query: String): List<ChatUser> {
        require(query.length >= 3) { "Enter at least 3 characters to search" }
        val encoded = URLEncoder.encode(query, Charsets.UTF_8.name())
        val data = request("GET", "/api/usernames/search?q=$encoded").data().jsonArray
        return data.map { it.jsonObject.toChatUser() }
    }

    suspend fun openDirectChat(username: String): ChatConversation {
        val response = request(
            "POST",
            "/api/chats/direct",
            buildJsonObject { put("username", username) }
        ).data().jsonObject
        return response.toConversation()
    }

    suspend fun getMessages(conversationId: String): List<ChatMessage> {
        val encodedId = URLEncoder.encode(conversationId, Charsets.UTF_8.name())
        val data = request("GET", "/api/chats/$encodedId/messages?limit=100")
            .data()
            .jsonObject
        return data.getValue("messages").jsonArray.map { it.jsonObject.toChatMessage() }
    }

    suspend fun currentUserId(): String? {
        val token = tokenStore.read()?.accessToken ?: return null
        return try {
            val payload = token.split('.')[1]
            val decoded = android.util.Base64.decode(
                payload.replace('-', '+').replace('_', '/')
                    .padEnd(((payload.length + 3) / 4) * 4, '='),
                android.util.Base64.DEFAULT
            ).toString(Charsets.UTF_8)
            Json.parseToJsonElement(decoded).jsonObject["_id"]?.jsonPrimitive?.content
        } catch (_: Exception) {
            null
        }
    }

    suspend fun connect(
        conversationId: String,
        onEvent: (ChatSocketEvent) -> Unit
    ): WebSocket {
        val token = tokenStore.read()?.accessToken
            ?: throw ChatApiException("Your session has expired. Please sign in again.")
        val encodedId = URLEncoder.encode(conversationId, Charsets.UTF_8.name())
        val request = Request.Builder()
            .url("$WS_BASE_URL/api/chats/$encodedId/ws")
            .header("Authorization", "Bearer $token")
            .build()
        return withContext(Dispatchers.IO) {
            httpClient.newWebSocket(
                request,
                object : WebSocketListener() {
                    override fun onOpen(webSocket: WebSocket, response: Response) {
                        postEvent(onEvent, ChatSocketEvent.Connected)
                    }

                    override fun onMessage(webSocket: WebSocket, text: String) {
                        val event = try {
                            text.toSocketEvent()
                        } catch (error: Exception) {
                            ChatSocketEvent.Error(
                                error.message ?: "Received an invalid chat event"
                            )
                        }
                        postEvent(onEvent, event)
                    }

                    override fun onFailure(
                        webSocket: WebSocket,
                        t: Throwable,
                        response: Response?
                    ) {
                        postEvent(
                            onEvent,
                            ChatSocketEvent.Disconnected(
                                response?.message ?: t.message
                            )
                        )
                    }

                    override fun onClosed(
                        webSocket: WebSocket,
                        code: Int,
                        reason: String
                    ) {
                        postEvent(onEvent, ChatSocketEvent.Disconnected(reason))
                    }
                }
            )
        }
    }

    private fun postEvent(
        callback: (ChatSocketEvent) -> Unit,
        event: ChatSocketEvent
    ) {
        mainHandler.post { callback(event) }
    }

    private suspend fun request(
        method: String,
        path: String,
        body: JsonObject? = null
    ): JsonObject {
        val token = tokenStore.read()?.accessToken
            ?: throw ChatApiException("Your session has expired. Please sign in again.")
        return withContext(Dispatchers.IO) {
            val connection = URL("$API_BASE_URL$path").openConnection() as HttpURLConnection
            try {
                connection.requestMethod = method
                connection.connectTimeout = TIMEOUT_MILLIS
                connection.readTimeout = TIMEOUT_MILLIS
                connection.setRequestProperty("Accept", "application/json")
                connection.setRequestProperty("Authorization", "Bearer $token")
                if (body != null) {
                    connection.doOutput = true
                    connection.setRequestProperty(
                        "Content-Type",
                        "application/json; charset=utf-8"
                    )
                    connection.outputStream.use {
                        it.write(body.toString().toByteArray(Charsets.UTF_8))
                    }
                }

                val status = connection.responseCode
                val stream = if (status < 400) connection.inputStream
                else connection.errorStream
                val response = stream?.bufferedReader(Charsets.UTF_8)
                    ?.use { it.readText() }
                    .orEmpty()
                val json = try {
                    Json.parseToJsonElement(response).jsonObject
                } catch (error: SerializationException) {
                    throw ChatApiException(
                        "The server returned an invalid response ($status)"
                    )
                }
                if (status !in 200..299) {
                    throw ChatApiException(
                        json["message"]?.jsonPrimitive?.content
                            ?: "Chat request failed ($status)"
                    )
                }
                json
            } finally {
                connection.disconnect()
            }
        }
    }

    private fun JsonObject.data() = getValue("data")

    private fun JsonObject.toConversation(): ChatConversation = ChatConversation(
        id = getValue("id").jsonPrimitive.content,
        participant = getValue("participant").jsonObject.toChatUser()
    )

    private fun JsonObject.toChatUser() = ChatUser(
        id = this["id"]?.jsonPrimitive?.content.orEmpty(),
        username = getValue("username").jsonPrimitive.content,
        firstName = this["firstName"]?.jsonPrimitive?.content.orEmpty(),
        lastName = this["lastName"]?.jsonPrimitive?.content.orEmpty()
    )

    private fun JsonObject.toChatMessage() = ChatMessage(
        id = getValue("id").jsonPrimitive.content,
        senderId = getValue("senderId").jsonPrimitive.content,
        clientMessageId = getValue("clientMessageId").jsonPrimitive.content,
        text = getValue("text").jsonPrimitive.content,
        createdAt = getValue("createdAt").jsonPrimitive.content.toLong()
    )

    private fun String.toSocketEvent(): ChatSocketEvent {
        val event = Json.parseToJsonElement(this).jsonObject
        return when (event.getValue("type").jsonPrimitive.content) {
            "message" -> ChatSocketEvent.Message(
                event.getValue("message").jsonObject.toChatMessage()
            )
            "presence" -> {
                val onlineUserIds = event["onlineUserIds"]?.jsonArray
                if (onlineUserIds != null) {
                    return ChatSocketEvent.PresenceSnapshot(
                        onlineUserIds.map { it.jsonPrimitive.content }.toSet()
                    )
                }
                val userId = event["userId"]?.jsonPrimitive?.content.orEmpty()
                val online = event["status"]?.jsonPrimitive?.content == "online"
                ChatSocketEvent.Presence(userId, online)
            }
            "typing" -> ChatSocketEvent.Typing(
                event.getValue("userId").jsonPrimitive.content,
                event.getValue("isTyping").jsonPrimitive.content.toBoolean()
            )
            "error" -> ChatSocketEvent.Error(
                event["message"]?.jsonPrimitive?.content ?: "Chat error"
            )
            else -> throw ChatApiException("Unknown chat event")
        }
    }

    private companion object {
        const val API_BASE_URL = "https://backend.anshulshakya18168.workers.dev"
        const val WS_BASE_URL = "wss://backend.anshulshakya18168.workers.dev"
        const val TIMEOUT_MILLIS = 15_000
    }
}
