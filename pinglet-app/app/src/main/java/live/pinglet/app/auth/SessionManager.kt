package live.pinglet.app.auth

import android.content.Context
import androidx.datastore.preferences.core.MutablePreferences
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

sealed interface SessionState {
    data object Loading : SessionState
    data object NeedsOnboarding : SessionState
    data class Unauthenticated(val isFirstLaunch: Boolean, val banner: String? = null) : SessionState
    data class NeedsEmailVerification(val email: String) : SessionState
    data object NeedsUsername : SessionState
    data object NeedsProfile : SessionState
    data object NeedsNotificationPrompt : SessionState
    data object Authenticated : SessionState
}

data class LaunchSnapshot(
    val hasSession: Boolean,
    val isFirstLaunch: Boolean,
    val refreshRejected: Boolean = false,
    val offline: Boolean = false,
    val cachedProfile: SessionProfile? = null,
    val pendingEmail: String? = null,
    val onboardingSeen: Boolean = false
)

object LaunchDecision {
    fun decide(snapshot: LaunchSnapshot): SessionState {
        if (!snapshot.hasSession) {
            if (!snapshot.onboardingSeen && snapshot.isFirstLaunch) return SessionState.NeedsOnboarding
            return SessionState.Unauthenticated(
                isFirstLaunch = snapshot.isFirstLaunch,
                banner = if (snapshot.refreshRejected) "Please sign in again" else null
            )
        }
        if (snapshot.offline) return SessionState.Authenticated
        snapshot.pendingEmail?.let { return SessionState.NeedsEmailVerification(it) }
        val profile = snapshot.cachedProfile ?: SessionProfile()
        return when {
            !profile.emailVerified -> SessionState.NeedsEmailVerification(snapshot.pendingEmail.orEmpty())
            profile.username.isNullOrBlank() -> SessionState.NeedsUsername
            profile.displayName.isNullOrBlank() -> SessionState.NeedsProfile
            !profile.notificationPromptComplete -> SessionState.NeedsNotificationPrompt
            else -> SessionState.Authenticated
        }
    }

    fun afterRefreshFailure(
        error: AuthError,
        snapshot: LaunchSnapshot
    ): SessionState = when (error) {
        AuthError.InvalidCredentials -> decide(
            snapshot.copy(hasSession = false, refreshRejected = true, offline = false)
        )
        else -> decide(snapshot.copy(hasSession = true, offline = true))
    }
}

interface SessionDataStore {
    suspend fun read(): Preferences
    suspend fun edit(block: (MutablePreferences) -> Unit)
}

class ContextSessionDataStore(private val context: Context) : SessionDataStore {
    override suspend fun read(): Preferences =
        context.sessionDataStore.data.first()

    override suspend fun edit(block: (MutablePreferences) -> Unit) {
        context.sessionDataStore.edit(block)
    }
}

private val Context.sessionDataStore by preferencesDataStore(name = "session_progress")

open class SessionManager(
    private val sessionDataStore: SessionDataStore,
    private val tokenStore: TokenStore,
    private val repository: AuthRepository
) {
    private val refreshMutex = Mutex()

    suspend fun checkSession(): SessionState {
        val prefs = sessionDataStore.read()
        val firstLaunch = prefs[booleanPreferencesKey("first_launch")] ?: true
        val onboardingSeen = prefs[booleanPreferencesKey("onboarding_seen")] ?: false
        val pendingEmail = prefs[stringPreferencesKey("pending_email")]

        val tokens = try {
            tokenStore.read()
        } catch (error: Exception) {
            null
        }

        if (tokens == null) {
            return LaunchDecision.decide(
                LaunchSnapshot(
                    hasSession = false,
                    isFirstLaunch = firstLaunch,
                    pendingEmail = pendingEmail,
                    onboardingSeen = onboardingSeen
                )
            )
        }

        return refreshMutex.withLock {
            val currentTokens = try {
                tokenStore.read()
            } catch (error: Exception) {
                null
            }
            if (currentTokens == null) {
                return@withLock LaunchDecision.decide(
                    LaunchSnapshot(
                        hasSession = false,
                        isFirstLaunch = firstLaunch,
                        pendingEmail = pendingEmail,
                        onboardingSeen = onboardingSeen
                    )
                )
            }
            if (currentTokens.refreshToken != tokens.refreshToken) {
                val latestPrefs = sessionDataStore.read()
                return@withLock LaunchDecision.decide(
                    LaunchSnapshot(
                        hasSession = true,
                        isFirstLaunch = false,
                        cachedProfile = latestPrefs.toCachedProfile(),
                        pendingEmail = latestPrefs[stringPreferencesKey("pending_email")]
                    )
                )
            }

            when (val refreshed = repository.refreshSession(currentTokens.refreshToken)) {
                is AuthResult.Success -> {
                    tokenStore.save(refreshed.value)
                    val cached = prefs.toCachedProfile()
                    val serverProfile = refreshed.value.profile
                    val profile = serverProfile?.copy(
                        emailVerified = cached.emailVerified,
                        username = serverProfile.username ?: cached.username,
                        displayName = serverProfile.displayName ?: cached.displayName,
                        email = serverProfile.email ?: cached.email,
                        notificationPromptComplete = cached.notificationPromptComplete
                    ) ?: cached
                    saveLoginProfile(profile)
                    LaunchDecision.decide(
                        LaunchSnapshot(
                            true,
                            false,
                            cachedProfile = profile,
                            pendingEmail = pendingEmail
                        )
                    )
                }
                is AuthResult.Failure -> {
                    if (refreshed.error == AuthError.InvalidCredentials) {
                        tokenStore.clear()
                    }
                    LaunchDecision.afterRefreshFailure(
                        refreshed.error,
                        LaunchSnapshot(
                            hasSession = true,
                            isFirstLaunch = false,
                            cachedProfile = prefs.toCachedProfile(),
                            pendingEmail = pendingEmail,
                            onboardingSeen = onboardingSeen
                        )
                    )
                }
            }
        }
    }

    suspend fun saveTokens(tokens: AuthTokens) = tokenStore.save(tokens)

    suspend fun markOnboardingSeen() {
        sessionDataStore.edit {
            it[booleanPreferencesKey("onboarding_seen")] = true
            it[booleanPreferencesKey("first_launch")] = false
        }
    }

    suspend fun savePendingEmail(email: String?) {
        sessionDataStore.edit {
            if (email == null) it.remove(stringPreferencesKey("pending_email"))
            else it[stringPreferencesKey("pending_email")] = email
        }
    }

    suspend fun saveProgress(profile: SessionProfile) {
        sessionDataStore.edit {
            it[booleanPreferencesKey("email_verified")] = profile.emailVerified
            profile.username?.let { value -> it[stringPreferencesKey("username")] = value }
            profile.displayName?.let { value -> it[stringPreferencesKey("display_name")] = value }
            profile.email?.let { value -> it[stringPreferencesKey("email")] = value }
            it[booleanPreferencesKey("notification_complete")] = profile.notificationPromptComplete
        }
    }

    suspend fun saveLoginProfile(profile: SessionProfile) {
        sessionDataStore.edit {
            it.remove(booleanPreferencesKey("email_verified"))
            it.remove(stringPreferencesKey("username"))
            it.remove(stringPreferencesKey("display_name"))
            it.remove(stringPreferencesKey("email"))
            it.remove(booleanPreferencesKey("notification_complete"))
            it[booleanPreferencesKey("email_verified")] = profile.emailVerified
            profile.username?.let { value -> it[stringPreferencesKey("username")] = value }
            profile.displayName?.let { value -> it[stringPreferencesKey("display_name")] = value }
            profile.email?.let { value -> it[stringPreferencesKey("email")] = value }
            it[booleanPreferencesKey("notification_complete")] = profile.notificationPromptComplete
        }
    }

    suspend fun readProfile(): SessionProfile =
        sessionDataStore.read().toCachedProfile()

    suspend fun savePendingInvite(username: String?) {
        sessionDataStore.edit {
            if (username == null) it.remove(stringPreferencesKey("pending_invite"))
            else it[stringPreferencesKey("pending_invite")] = username
        }
    }

    suspend fun consumePendingInvite(): String? {
        var username: String? = null
        sessionDataStore.edit {
            username = it[stringPreferencesKey("pending_invite")]
            it.remove(stringPreferencesKey("pending_invite"))
        }
        return username
    }

    suspend fun signOut() {
        tokenStore.clear()
        repository.signOut()
    }

    private fun Preferences.toCachedProfile() =
        SessionProfile(
            emailVerified = this[booleanPreferencesKey("email_verified")] ?: false,
            username = this[stringPreferencesKey("username")],
            displayName = this[stringPreferencesKey("display_name")],
            email = this[stringPreferencesKey("email")],
            notificationPromptComplete = this[booleanPreferencesKey("notification_complete")] ?: false
        )
}
