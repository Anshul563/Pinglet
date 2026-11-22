package live.pinglet.app.auth

import kotlinx.coroutines.delay
import kotlin.random.Random

sealed interface AuthError {
    data object InvalidCredentials : AuthError
    data object EmailTaken : AuthError
    data object UsernameTaken : AuthError
    data object CodeInvalid : AuthError
    data object CodeExpired : AuthError
    data class RateLimited(val retryAfterSeconds: Long) : AuthError
    data object Network : AuthError
    data class Unknown(val message: String? = null) : AuthError
}

sealed interface AuthResult<out T> {
    data class Success<T>(val value: T) : AuthResult<T>
    data class Failure(val error: AuthError) : AuthResult<Nothing>
}

data class SessionProfile(
    val emailVerified: Boolean = true,
    val username: String? = null,
    val displayName: String? = null,
    val email: String? = null,
    val notificationPromptComplete: Boolean = false
)

data class AuthTokens(
    val accessToken: String,
    val refreshToken: String,
    val profile: SessionProfile? = null
)

interface AuthRepository {
    suspend fun signUp(
        firstName: String,
        lastName: String,
        age: Int,
        email: String,
        password: String
    ): AuthResult<Unit>
    suspend fun verifyEmail(email: String, code: String): AuthResult<Unit>
    suspend fun resendCode(email: String): AuthResult<Unit>
    suspend fun checkUsername(username: String): AuthResult<List<String>?>
    suspend fun setUsername(username: String): AuthResult<Unit>
    suspend fun updateProfile(displayName: String, avatarUri: String?): AuthResult<Unit>
    suspend fun login(identifier: String, password: String): AuthResult<AuthTokens>
    suspend fun requestPasswordReset(email: String): AuthResult<Unit>
    suspend fun verifyResetCode(email: String, code: String): AuthResult<Unit>
    suspend fun resetPassword(email: String, password: String): AuthResult<Unit>
    suspend fun refreshSession(refreshToken: String): AuthResult<AuthTokens>
    suspend fun signOut(): AuthResult<Unit>
}

class FakeAuthRepository : AuthRepository {
    @Volatile
    var failureCase: AuthError? = null

    private val takenUsernames = setOf("admin", "support", "pinglet", "help", "root", "api", "friend")

    private suspend fun <T> result(value: T): AuthResult<T> {
        delay(Random.nextLong(400, 901))
        failureCase?.let { return AuthResult.Failure(it) }
        return AuthResult.Success(value)
    }

    override suspend fun signUp(
        firstName: String,
        lastName: String,
        age: Int,
        email: String,
        password: String
    ) = result(Unit)
    override suspend fun verifyEmail(email: String, code: String) =
        if (code == "123456") result(Unit) else resultFailure(AuthError.CodeInvalid)
    override suspend fun resendCode(email: String) = result(Unit)
    override suspend fun checkUsername(username: String): AuthResult<List<String>?> {
        delay(Random.nextLong(400, 901))
        failureCase?.let { return AuthResult.Failure(it) }
        return AuthResult.Success(
            if (username in takenUsernames) listOf("${username}_1") else null
        )
    }
    override suspend fun setUsername(username: String) = result(Unit)
    override suspend fun updateProfile(displayName: String, avatarUri: String?) = result(Unit)
    override suspend fun login(identifier: String, password: String) =
        if (password.length < 8) resultFailure(AuthError.InvalidCredentials)
        else result(AuthTokens("fake-access-token", "fake-refresh-token"))
    override suspend fun requestPasswordReset(email: String) = result(Unit)
    override suspend fun verifyResetCode(email: String, code: String) =
        if (code == "123456") result(Unit) else resultFailure(AuthError.CodeInvalid)
    override suspend fun resetPassword(email: String, password: String) = result(Unit)
    override suspend fun refreshSession(refreshToken: String) =
        result(AuthTokens("fake-access-token", "fake-refresh-token", SessionProfile()))
    override suspend fun signOut() = result(Unit)

    private suspend fun <T> resultFailure(error: AuthError): AuthResult<T> {
        delay(Random.nextLong(400, 901))
        return AuthResult.Failure(failureCase ?: error)
    }
}
