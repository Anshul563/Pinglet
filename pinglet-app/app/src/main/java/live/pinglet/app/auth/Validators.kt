package live.pinglet.app.auth

enum class PasswordStrength { Weak, Okay, Strong }

object Validators {
    private val emailPattern = Regex("^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$")
    private val usernamePattern = Regex("^(?!.*__)[a-z][a-z0-9_]{1,28}[a-z0-9]$")
    private val reservedUsernames = setOf(
        "admin", "administrator", "api", "help", "me", "moderator",
        "official", "pinglet", "root", "support", "system", "team"
    )

    fun normalizeEmail(value: String): String = value.trim().lowercase()

    fun emailError(value: String): String? {
        val email = normalizeEmail(value)
        return when {
            email.isEmpty() -> "Enter your email address"
            email.length > 254 || !emailPattern.matches(email) -> "Enter a valid email address"
            else -> null
        }
    }

    fun passwordError(
        password: String,
        email: String? = null,
        username: String? = null
    ): String? = when {
        password.length < 8 -> "Use at least 8 characters"
        password.length > 128 -> "Password must be 128 characters or fewer"
        email != null && password.equals(normalizeEmail(email), ignoreCase = true) ->
            "Password cannot match your email"
        username != null && password.equals(username, ignoreCase = true) ->
            "Password cannot match your username"
        else -> null
    }

    fun passwordStrength(password: String): PasswordStrength {
        if (password.length < 8) return PasswordStrength.Weak
        val variety = listOf(
            password.any(Char::isLowerCase),
            password.any(Char::isUpperCase),
            password.any(Char::isDigit),
            password.any { !it.isLetterOrDigit() }
        ).count { it }
        return when {
            password.length >= 12 && variety >= 3 -> PasswordStrength.Strong
            password.length >= 8 && variety >= 2 -> PasswordStrength.Okay
            else -> PasswordStrength.Weak
        }
    }

    fun usernameError(value: String): String? {
        val username = value.removePrefix("@")
        return when {
            username.length !in 3..30 -> "Use 3–30 characters"
            username in reservedUsernames -> "That username is reserved"
            !usernamePattern.matches(username) ->
                "Use lowercase letters, numbers, or single underscores; start with a letter and end with a letter or number"
            else -> null
        }
    }

    fun displayNameError(value: String): String? = when {
        value.trim().isEmpty() -> "Enter a display name"
        value.trim().length > 40 -> "Use 40 characters or fewer"
        else -> null
    }
}
