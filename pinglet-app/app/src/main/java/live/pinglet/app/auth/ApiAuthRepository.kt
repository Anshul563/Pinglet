package live.pinglet.app.auth

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

class ApiAuthRepository(
    private val tokenStore: TokenStore,
    private val fallback: AuthRepository = FakeAuthRepository()
) : AuthRepository by fallback {
    override suspend fun signUp(
        firstName: String,
        lastName: String,
        age: Int,
        email: String,
        password: String
    ): AuthResult<Unit> = safely {
        val response = post(
            "/api/auth/register",
            buildJsonObject {
                put("firstName", firstName)
                put("lastName", lastName)
                put("age", age)
                put("email", email)
                put("password", password)
            }
        )
        when (response.statusCode) {
            201 -> AuthResult.Success(Unit)
            409 -> AuthResult.Failure(AuthError.EmailTaken)
            else -> AuthResult.Failure(response.error())
        }
    }

    override suspend fun checkUsername(username: String): AuthResult<List<String>?> = safely {
        val encodedUsername = URLEncoder.encode(username, Charsets.UTF_8.name())
        val response = request("GET", "/api/usernames/check?username=$encodedUsername")
        when (response.statusCode) {
            200 -> {
                val available = response.data().getValue("available").jsonPrimitive.content.toBoolean()
                AuthResult.Success(if (available) null else emptyList())
            }
            else -> AuthResult.Failure(response.error())
        }
    }

    override suspend fun setUsername(username: String): AuthResult<Unit> = safely {
        val response = request(
            method = "PUT",
            path = "/api/usernames/me",
            body = buildJsonObject { put("username", username) },
            authenticated = true
        )
        when (response.statusCode) {
            200, 201 -> AuthResult.Success(Unit)
            401 -> AuthResult.Failure(AuthError.InvalidCredentials)
            409 -> AuthResult.Failure(AuthError.UsernameTaken)
            else -> AuthResult.Failure(response.error())
        }
    }

    override suspend fun login(identifier: String, password: String): AuthResult<AuthTokens> =
        safely {
            val response = post(
                "/api/auth/login",
                buildJsonObject {
                    put("identifier", identifier)
                    put("password", password)
                }
            )
            when (response.statusCode) {
                200 -> {
                    val data = response.data()
                    val profile = data.getValue("user").jsonObject.toSessionProfile()
                    AuthResult.Success(
                        AuthTokens(
                            accessToken = data.getValue("accessToken").jsonPrimitive.content,
                            refreshToken = data.getValue("refreshToken").jsonPrimitive.content,
                            profile = profile
                        )
                    )
                }
                401 -> AuthResult.Failure(AuthError.InvalidCredentials)
                429 -> AuthResult.Failure(AuthError.RateLimited(response.retryAfterSeconds()))
                else -> AuthResult.Failure(response.error())
            }
        }

    override suspend fun refreshSession(refreshToken: String): AuthResult<AuthTokens> =
        safely {
            val response = post(
                "/api/auth/refresh",
                buildJsonObject { put("refreshToken", refreshToken) }
            )
            when (response.statusCode) {
                200 -> {
                    val data = response.data()
                    AuthResult.Success(
                        AuthTokens(
                            accessToken = data.getValue("accessToken").jsonPrimitive.content,
                            refreshToken = data.getValue("refreshToken").jsonPrimitive.content,
                            profile = data.getValue("user").jsonObject.toSessionProfile()
                        )
                    )
                }
                401 -> AuthResult.Failure(AuthError.InvalidCredentials)
                else -> AuthResult.Failure(response.error())
            }
        }

    private suspend fun post(path: String, body: JsonObject): ApiResponse =
        request("POST", path, body)

    private suspend fun request(
        method: String,
        path: String,
        body: JsonObject? = null,
        authenticated: Boolean = false
    ): ApiResponse {
        val accessToken = if (authenticated) {
            tokenStore.read()?.accessToken
                ?: return ApiResponse(401, buildJsonObject { put("message", "Sign in to choose a username") })
        } else {
            null
        }
        return withContext(Dispatchers.IO) {
            val connection = URL("$API_BASE_URL$path").openConnection() as HttpURLConnection
            try {
                connection.requestMethod = method
                connection.connectTimeout = CONNECT_TIMEOUT_MILLIS
                connection.readTimeout = READ_TIMEOUT_MILLIS
                connection.setRequestProperty("Accept", "application/json")
                accessToken?.let {
                    connection.setRequestProperty("Authorization", "Bearer $it")
                }
                if (body != null) {
                    connection.doOutput = true
                    connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                    connection.outputStream.use {
                        it.write(body.toString().toByteArray(Charsets.UTF_8))
                    }
                }
                val statusCode = connection.responseCode
                val stream = if (statusCode < 400) connection.inputStream else connection.errorStream
                val responseBody = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
                ApiResponse(statusCode, Json.parseToJsonElement(responseBody).jsonObject)
            } finally {
                connection.disconnect()
            }
        }
    }

    private suspend fun <T> safely(block: suspend () -> AuthResult<T>): AuthResult<T> =
        try {
            block()
        } catch (_: IOException) {
            AuthResult.Failure(AuthError.Network)
        } catch (error: SerializationException) {
            AuthResult.Failure(AuthError.Unknown(error.message))
        } catch (error: IllegalStateException) {
            AuthResult.Failure(AuthError.Unknown(error.message))
        }

    private fun ApiResponse.data(): JsonObject =
        body.getValue("data").jsonObject

    private fun ApiResponse.error(): AuthError {
        val message = body["message"]?.jsonPrimitive?.content
        return AuthError.Unknown(message)
    }

    private fun ApiResponse.retryAfterSeconds(): Long =
        body["retryAfterSeconds"]?.jsonPrimitive?.content?.toLongOrNull() ?: 60L

    private fun JsonObject.toSessionProfile(): SessionProfile {
        val firstName = this["firstName"]?.jsonPrimitive?.content.orEmpty()
        val lastName = this["lastName"]?.jsonPrimitive?.content.orEmpty()
        val username = this["username"]?.jsonPrimitive?.content
            ?.takeUnless { it == "null" || it.isBlank() }
        return SessionProfile(
            emailVerified = true,
            username = username,
            displayName = listOf(firstName, lastName).filter(String::isNotBlank).joinToString(" "),
            email = this["email"]?.jsonPrimitive?.content,
            notificationPromptComplete = true
        )
    }

    private data class ApiResponse(val statusCode: Int, val body: JsonObject)

    private companion object {
        const val API_BASE_URL = "https://backend.anshulshakya18168.workers.dev"
        const val CONNECT_TIMEOUT_MILLIS = 15_000
        const val READ_TIMEOUT_MILLIS = 15_000
    }
}
