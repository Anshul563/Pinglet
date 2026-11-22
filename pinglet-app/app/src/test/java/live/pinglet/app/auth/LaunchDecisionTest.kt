package live.pinglet.app.auth

import org.junit.Assert.assertEquals
import org.junit.Test

class LaunchDecisionTest {
    @Test
    fun firstLaunchWithoutSessionShowsOnboarding() {
        val result = LaunchDecision.decide(
            LaunchSnapshot(
                hasSession = false,
                isFirstLaunch = true,
                onboardingSeen = false
            )
        )

        assertEquals(SessionState.NeedsOnboarding, result)
    }

    @Test
    fun returningLoggedOutUserGoesToLogin() {
        val result = LaunchDecision.decide(
            LaunchSnapshot(
                hasSession = false,
                isFirstLaunch = false,
                onboardingSeen = false
            )
        )

        assertEquals(SessionState.Unauthenticated(isFirstLaunch = false), result)
    }

    @Test
    fun activeSessionSkipsOnboarding() {
        val result = LaunchDecision.decide(
            LaunchSnapshot(
                hasSession = true,
                isFirstLaunch = false,
                cachedProfile = SessionProfile(
                    emailVerified = true,
                    username = "pinglet",
                    displayName = "Pinglet",
                    notificationPromptComplete = true
                )
            )
        )

        assertEquals(SessionState.Authenticated, result)
    }

    @Test
    fun temporaryRefreshFailureKeepsCachedSessionOpen() {
        val result = LaunchDecision.afterRefreshFailure(
            AuthError.Network,
            LaunchSnapshot(
                hasSession = true,
                isFirstLaunch = false,
                cachedProfile = SessionProfile(
                    emailVerified = true,
                    username = "alex",
                    displayName = "Alex Morgan",
                    email = "alex@example.com",
                    notificationPromptComplete = true
                )
            )
        )

        assertEquals(SessionState.Authenticated, result)
    }

    @Test
    fun rejectedRefreshTokenRequiresLogin() {
        val result = LaunchDecision.afterRefreshFailure(
            AuthError.InvalidCredentials,
            LaunchSnapshot(hasSession = true, isFirstLaunch = false)
        )

        assertEquals(
            SessionState.Unauthenticated(isFirstLaunch = false, banner = "Please sign in again"),
            result
        )
    }
}
