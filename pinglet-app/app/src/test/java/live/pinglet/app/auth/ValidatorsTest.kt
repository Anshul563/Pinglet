package live.pinglet.app.auth

import org.junit.Assert.assertNull
import org.junit.Assert.assertNotNull
import org.junit.Test

class ValidatorsTest {
    @Test
    fun acceptsUsernamesThatMatchTheApiRules() {
        assertNull(Validators.usernameError("alex_2026"))
        assertNull(Validators.usernameError("a" + "b".repeat(28) + "9"))
    }

    @Test
    fun rejectsUsernamesThatTheApiWouldReject() {
        assertNotNull(Validators.usernameError("alex.smith"))
        assertNotNull(Validators.usernameError("alex__smith"))
        assertNotNull(Validators.usernameError("_alex"))
        assertNotNull(Validators.usernameError("administrator"))
        assertNotNull(Validators.usernameError("a" + "b".repeat(30)))
    }
}
