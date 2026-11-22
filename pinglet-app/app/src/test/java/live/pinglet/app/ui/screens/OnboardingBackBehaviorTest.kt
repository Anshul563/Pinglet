package live.pinglet.app.ui.screens

import org.junit.Assert.assertEquals
import org.junit.Test

class OnboardingBackBehaviorTest {
    @Test
    fun backFromFirstSlideExits() {
        assertEquals(OnboardingBackAction.Exit, onboardingBackAction(0))
    }

    @Test
    fun backFromLaterSlidesMovesToPrevious() {
        assertEquals(OnboardingBackAction.Previous, onboardingBackAction(1))
        assertEquals(OnboardingBackAction.Previous, onboardingBackAction(2))
    }
}
