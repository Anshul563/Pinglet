package live.pinglet.app.auth

import kotlinx.coroutines.async
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.SupervisorJob
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test
import androidx.datastore.preferences.core.MutablePreferences
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.mutablePreferencesOf
import androidx.datastore.preferences.core.stringPreferencesKey

private class FakeSessionDataStore(
    private var prefs: Preferences = mutablePreferencesOf()
) : SessionDataStore {
    override suspend fun read(): Preferences = prefs
    override suspend fun edit(block: (MutablePreferences) -> Unit) {
        block(prefs as MutablePreferences)
    }
}

private fun prefsWithProfile(): Preferences {
    val prefs = mutablePreferencesOf()
    prefs[booleanPreferencesKey("email_verified")] = true
    prefs[stringPreferencesKey("username")] = "alex"
    prefs[stringPreferencesKey("display_name")] = "Alex"
    prefs[stringPreferencesKey("email")] = "alex@example.com"
    prefs[booleanPreferencesKey("notification_complete")] = true
    return prefs
}

private class FakeTokenStore(
    private var tokens: AuthTokens? = null,
    private var throwOnRead: Boolean = false,
    private val synchronizeInitialReads: Boolean = false
) : TokenStore {
    var readCalls: Int = 0
    var saveCalls: Int = 0
    var clearCalls: Int = 0
    private val initialReads = CompletableDeferred<Unit>()

    override suspend fun save(tokens: AuthTokens) {
        saveCalls++
        this.tokens = tokens
    }

    override suspend fun read(): AuthTokens? {
        readCalls++
        val result = tokens
        if (synchronizeInitialReads && readCalls <= 2) {
            if (readCalls == 2) initialReads.complete(Unit)
            initialReads.await()
        }
        if (throwOnRead) {
            clear()
            throw IllegalStateException("Decryption failed")
        }
        return result
    }

    override suspend fun clear() {
        clearCalls++
        tokens = null
    }
}

private class FakeAuthRepository(
    private var refreshResult: AuthResult<AuthTokens> = AuthResult.Success(
        AuthTokens("new-access", "new-refresh", SessionProfile(emailVerified = true, username = "alex", displayName = "Alex", notificationPromptComplete = true))
    )
) : AuthRepository {
    var refreshCalls: Int = 0
    var lastRefreshToken: String? = null

    override suspend fun signUp(firstName: String, lastName: String, age: Int, email: String, password: String): AuthResult<Unit> =
        AuthResult.Success(Unit)
    override suspend fun verifyEmail(email: String, code: String): AuthResult<Unit> = AuthResult.Success(Unit)
    override suspend fun resendCode(email: String): AuthResult<Unit> = AuthResult.Success(Unit)
    override suspend fun checkUsername(username: String): AuthResult<List<String>?> = AuthResult.Success(null)
    override suspend fun setUsername(username: String): AuthResult<Unit> = AuthResult.Success(Unit)
    override suspend fun updateProfile(displayName: String, avatarUri: String?): AuthResult<Unit> = AuthResult.Success(Unit)
    override suspend fun login(identifier: String, password: String): AuthResult<AuthTokens> =
        AuthResult.Success(AuthTokens("access", "refresh"))
    override suspend fun requestPasswordReset(email: String): AuthResult<Unit> = AuthResult.Success(Unit)
    override suspend fun verifyResetCode(email: String, code: String): AuthResult<Unit> = AuthResult.Success(Unit)
    override suspend fun resetPassword(email: String, password: String): AuthResult<Unit> = AuthResult.Success(Unit)
    override suspend fun refreshSession(refreshToken: String): AuthResult<AuthTokens> {
        refreshCalls++
        lastRefreshToken = refreshToken
        return refreshResult
    }
    override suspend fun signOut(): AuthResult<Unit> = AuthResult.Success(Unit)
}

class SessionManagerTest {

    @Test
    fun tokensPresentAndValidGoToHome() = runBlocking {
        val tokenStore = FakeTokenStore(tokens = AuthTokens("access", "refresh"))
        val repository = FakeAuthRepository()
        val sessionDataStore = FakeSessionDataStore(prefsWithProfile())
        val sm = SessionManager(sessionDataStore, tokenStore, repository)

        val result = sm.checkSession()

        assertEquals(SessionState.Authenticated, result)
        assertNotNull(repository.lastRefreshToken)
        assertEquals(1, tokenStore.saveCalls)
    }

    @Test
    fun expiredAccessTokenWithSuccessfulRefreshGoesToHome() = runBlocking {
        val tokenStore = FakeTokenStore(tokens = AuthTokens("expired-access", "refresh"))
        val repository = FakeAuthRepository(
            refreshResult = AuthResult.Success(AuthTokens("new-access", "new-refresh"))
        )
        val sessionDataStore = FakeSessionDataStore(prefsWithProfile())
        val sm = SessionManager(sessionDataStore, tokenStore, repository)

        val result = sm.checkSession()

        assertEquals(SessionState.Authenticated, result)
        assertNotNull(repository.lastRefreshToken)
        assertEquals(1, tokenStore.saveCalls)
    }

    @Test
    fun expiredWithRefreshRejectedGoesToLogin() = runBlocking {
        val tokenStore = FakeTokenStore(tokens = AuthTokens("access", "bad-refresh"))
        val repository = FakeAuthRepository(
            refreshResult = AuthResult.Failure(AuthError.InvalidCredentials)
        )
        val sessionDataStore = FakeSessionDataStore(mutablePreferencesOf())
        val sm = SessionManager(sessionDataStore, tokenStore, repository)

        val result = sm.checkSession()

        assertEquals(SessionState.Unauthenticated(isFirstLaunch = false, banner = "Please sign in again"), result)
        assertEquals(1, tokenStore.clearCalls)
    }

    @Test
    fun expiredWithNetworkErrorKeepsCachedSession() = runBlocking {
        val tokenStore = FakeTokenStore(tokens = AuthTokens("access", "refresh"))
        val repository = FakeAuthRepository(
            refreshResult = AuthResult.Failure(AuthError.Network)
        )
        val prefs = mutablePreferencesOf()
        prefs[booleanPreferencesKey("email_verified")] = true
        prefs[stringPreferencesKey("username")] = "alex"
        prefs[stringPreferencesKey("display_name")] = "Alex"
        prefs[stringPreferencesKey("email")] = "alex@example.com"
        prefs[booleanPreferencesKey("notification_complete")] = true
        val sessionDataStore = FakeSessionDataStore(prefs)
        val sm = SessionManager(sessionDataStore, tokenStore, repository)

        val result = sm.checkSession()

        assertEquals(SessionState.Authenticated, result)
        assertEquals(0, tokenStore.clearCalls)
    }

    @Test
    fun decryptionFailureGoesToLogin() = runBlocking {
        val tokenStore = FakeTokenStore(tokens = null, throwOnRead = true)
        val repository = FakeAuthRepository()
        val prefs = mutablePreferencesOf()
        prefs[booleanPreferencesKey("first_launch")] = false
        prefs[booleanPreferencesKey("onboarding_seen")] = true
        val sessionDataStore = FakeSessionDataStore(prefs)
        val sm = SessionManager(sessionDataStore, tokenStore, repository)

        val result = sm.checkSession()

        assertEquals(SessionState.Unauthenticated(isFirstLaunch = false), result)
        assertEquals(1, tokenStore.clearCalls)
    }

    @Test
    fun nothingStoredOnFirstLaunchShowsOnboarding() = runBlocking {
        val tokenStore = FakeTokenStore(tokens = null)
        val repository = FakeAuthRepository()
        val sessionDataStore = FakeSessionDataStore(mutablePreferencesOf())
        val sm = SessionManager(sessionDataStore, tokenStore, repository)

        val result = sm.checkSession()

        assertEquals(SessionState.NeedsOnboarding, result)
        assertEquals(0, repository.refreshCalls)
    }

    @Test
    fun nothingStoredWithOnboardingSeenGoesToLogin() = runBlocking {
        val tokenStore = FakeTokenStore(tokens = null)
        val repository = FakeAuthRepository()
        val prefs = mutablePreferencesOf()
        prefs[booleanPreferencesKey("first_launch")] = false
        prefs[booleanPreferencesKey("onboarding_seen")] = true
        val sessionDataStore = FakeSessionDataStore(prefs)
        val sm = SessionManager(sessionDataStore, tokenStore, repository)

        val result = sm.checkSession()

        assertEquals(SessionState.Unauthenticated(isFirstLaunch = false), result)
        assertEquals(0, repository.refreshCalls)
    }

    @Test
    fun concurrentRefreshResultsInSingleNetworkCall() = runBlocking {
        val tokenStore = FakeTokenStore(
            tokens = AuthTokens("access", "refresh"),
            synchronizeInitialReads = true
        )
        val repository = FakeAuthRepository(
            refreshResult = AuthResult.Success(AuthTokens("new-access", "new-refresh"))
        )
        val sessionDataStore = FakeSessionDataStore(prefsWithProfile())
        val sm = SessionManager(sessionDataStore, tokenStore, repository)

        val job = SupervisorJob()
        val scope = CoroutineScope(Dispatchers.Default + job)
        try {
            val deferred1 = scope.async { sm.checkSession() }
            val deferred2 = scope.async { sm.checkSession() }
            val result1 = deferred1.await()
            val result2 = deferred2.await()

            assertEquals(SessionState.Authenticated, result1)
            assertEquals(SessionState.Authenticated, result2)
            assertEquals(1, repository.refreshCalls)
        } finally {
            job.cancel()
        }
    }
}
