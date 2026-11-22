package live.pinglet.app.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class AuthRoute {
    Onboarding, CreateAccount, VerifyEmail, ChooseUsername, ProfileSetup, Notifications,
    Login, ForgotPassword, ResetCode, NewPassword, Home
}

sealed interface AuthEvent {
    data class Navigate(val route: AuthRoute) : AuthEvent
    data class Message(val text: String) : AuthEvent
}

enum class UsernameAvailability { Idle, Checking, Available, Taken, Invalid }

data class AuthUiState(
    val firstName: String = "",
    val lastName: String = "",
    val age: String = "",
    val signUpStep: Int = 1,
    val email: String = "",
    val identifier: String = "",
    val password: String = "",
    val confirmPassword: String = "",
    val username: String = "",
    val displayName: String = "",
    val code: String = "",
    val avatarUri: String? = null,
    val loading: Boolean = false,
    val error: String? = null,
    val banner: String? = null,
    val successMessage: String? = null,
    val firstNameError: String? = null,
    val lastNameError: String? = null,
    val ageError: String? = null,
    val emailError: String? = null,
    val passwordError: String? = null,
    val usernameError: String? = null,
    val usernameTouched: Boolean = false,
    val displayNameError: String? = null,
    val confirmPasswordError: String? = null,
    val showPassword: Boolean = false,
    val showConfirmPassword: Boolean = false,
    val passwordFocused: Boolean = false,
    val usernameAvailability: UsernameAvailability = UsernameAvailability.Idle,
    val usernameAlternatives: List<String> = emptyList(),
    val resendSeconds: Int = 30,
    val loginRetrySeconds: Int = 0
)

class AuthViewModel(
    private val repository: AuthRepository,
    private val sessionManager: SessionManager
) : ViewModel() {
    private val mutableState = MutableStateFlow(AuthUiState())
    val state: StateFlow<AuthUiState> = mutableState.asStateFlow()
    private val eventChannel = Channel<AuthEvent>(Channel.BUFFERED)
    val events = eventChannel.receiveAsFlow()
    private var usernameCheck: kotlinx.coroutines.Job? = null

    fun updateFirstName(value: String) = mutableState.update {
        it.copy(firstName = value.take(80), firstNameError = null)
    }
    fun updateLastName(value: String) = mutableState.update {
        it.copy(lastName = value.take(80), lastNameError = null)
    }
    fun updateAge(value: String) = mutableState.update {
        it.copy(age = value.filter(Char::isDigit).take(3), ageError = null)
    }
    fun updateEmail(value: String) = mutableState.update { it.copy(email = value, emailError = null, error = null) }
    fun updateIdentifier(value: String) = mutableState.update { it.copy(identifier = value, error = null) }
    fun updatePassword(value: String) = mutableState.update { it.copy(password = value, passwordError = null, error = null) }
    fun updateConfirmPassword(value: String) = mutableState.update {
        it.copy(confirmPassword = value, confirmPasswordError = null, error = null)
    }
    fun updateCode(value: String) = mutableState.update { it.copy(code = value.take(6), error = null) }
    fun updateDisplayName(value: String) = mutableState.update {
        it.copy(displayName = value.take(80), displayNameError = null)
    }
    fun updateAvatar(uri: String?) = mutableState.update { it.copy(avatarUri = uri) }
    fun togglePassword() = mutableState.update { it.copy(showPassword = !it.showPassword) }
    fun toggleConfirmPassword() = mutableState.update { it.copy(showConfirmPassword = !it.showConfirmPassword) }
    fun passwordFocused(focused: Boolean) = mutableState.update { it.copy(passwordFocused = focused) }

    fun nextSignUpStep() {
        val current = state.value
        val age = current.age.toIntOrNull()
        val firstNameError = if (current.firstName.isBlank()) "Enter your first name" else null
        val lastNameError = if (current.lastName.isBlank()) "Enter your last name" else null
        val ageError = when {
            age == null -> "Enter your age"
            age < 13 -> "You must be at least 13 years old"
            age > 120 -> "Enter a valid age"
            else -> null
        }
        mutableState.update {
            it.copy(
                firstNameError = firstNameError,
                lastNameError = lastNameError,
                ageError = ageError,
                signUpStep = if (firstNameError == null && lastNameError == null && ageError == null) 2 else 1
            )
        }
    }

    fun previousSignUpStep() = mutableState.update {
        it.copy(signUpStep = 1, error = null, passwordFocused = false)
    }

    fun updateUsername(value: String) {
        val username = value.removePrefix("@").lowercase()
        mutableState.update {
            it.copy(
                username = username,
                usernameError = null,
                usernameTouched = false,
                usernameAlternatives = emptyList(),
                usernameAvailability = if (username.isBlank()) UsernameAvailability.Idle
                else if (Validators.usernameError(username) != null) UsernameAvailability.Invalid
                else UsernameAvailability.Checking
            )
        }
        usernameCheck?.cancel()
        if (Validators.usernameError(username) == null) {
            usernameCheck = viewModelScope.launch {
                delay(400)
                when (val checked = repository.checkUsername(username)) {
                    is AuthResult.Success -> mutableState.update {
                        it.copy(
                            usernameAvailability = if (checked.value == null) UsernameAvailability.Available
                            else UsernameAvailability.Taken,
                            usernameAlternatives = checked.value.orEmpty()
                        )
                    }
                    is AuthResult.Failure -> mutableState.update {
                        it.copy(usernameAvailability = UsernameAvailability.Idle, error = checked.error.message())
                    }
                }
            }
        }
    }

    fun usernameFocusChanged(focused: Boolean) {
        if (!focused && state.value.username.isNotBlank()) {
            mutableState.update {
                it.copy(
                    usernameTouched = true,
                    usernameError = Validators.usernameError(it.username)
                )
            }
        }
    }

    fun submitSignUp() = action {
        val current = state.value
        val emailError = Validators.emailError(current.email)
        val passwordError = Validators.passwordError(current.password, current.email)
        val age = current.age.toIntOrNull()
        if (
            current.firstName.isBlank() || current.lastName.isBlank() ||
            age == null || age !in 13..120 ||
            emailError != null || passwordError != null
        ) {
            mutableState.update { it.copy(emailError = emailError, passwordError = passwordError) }
            return@action
        }
        when (
            val result = repository.signUp(
                current.firstName.trim(),
                current.lastName.trim(),
                age,
                Validators.normalizeEmail(current.email),
                current.password
            )
        ) {
            is AuthResult.Success -> {
                val email = Validators.normalizeEmail(current.email)
                mutableState.update {
                    it.copy(
                        email = email,
                        identifier = email,
                        password = "",
                        signUpStep = 1,
                        banner = "Account created. Log in to continue."
                    )
                }
                eventChannel.send(AuthEvent.Navigate(AuthRoute.Login))
            }
            is AuthResult.Failure -> showError(result.error)
        }
    }

    fun submitVerification() = action {
        val current = state.value
        if (current.code.length != 6) {
            mutableState.update { it.copy(error = "Enter the 6-digit code") }
            return@action
        }
        when (val result = repository.verifyEmail(current.email, current.code)) {
            is AuthResult.Success -> {
                sessionManager.savePendingEmail(null)
                sessionManager.saveProgress(SessionProfile(emailVerified = true))
                eventChannel.send(AuthEvent.Navigate(AuthRoute.ChooseUsername))
            }
            is AuthResult.Failure -> showError(result.error)
        }
    }

    fun resendCode() = action {
        when (val result = repository.resendCode(state.value.email)) {
            is AuthResult.Success -> startResendTimer()
            is AuthResult.Failure -> showError(result.error)
        }
    }

    fun changeEmail() {
        mutableState.update { it.copy(email = "", code = "", error = null) }
        eventChannel.trySend(AuthEvent.Navigate(AuthRoute.CreateAccount))
    }

    fun submitUsername() = action {
        val current = state.value
        val validation = Validators.usernameError(current.username)
        if (validation != null || current.usernameAvailability != UsernameAvailability.Available) {
            mutableState.update {
                it.copy(
                    usernameTouched = true,
                    usernameError = validation ?: "Choose an available username"
                )
            }
            return@action
        }
        when (val result = repository.setUsername(current.username)) {
            is AuthResult.Success -> {
                sessionManager.saveProgress(SessionProfile(emailVerified = true, username = current.username))
                eventChannel.send(AuthEvent.Navigate(AuthRoute.ProfileSetup))
            }
            is AuthResult.Failure -> showError(result.error)
        }
    }

    fun submitProfile(skipPhoto: Boolean = false) = action {
        val current = state.value
        val validation = Validators.displayNameError(current.displayName)
        if (validation != null) {
            mutableState.update { it.copy(displayNameError = validation) }
            return@action
        }
        when (val result = repository.updateProfile(
            current.displayName.trim(),
            if (skipPhoto) null else current.avatarUri
        )) {
            is AuthResult.Success -> {
                sessionManager.saveProgress(
                    SessionProfile(
                        emailVerified = true,
                        username = current.username,
                        displayName = current.displayName.trim()
                    )
                )
                eventChannel.send(AuthEvent.Navigate(AuthRoute.Notifications))
            }
            is AuthResult.Failure -> showError(result.error)
        }
    }

    fun finishNotifications() = action {
        sessionManager.saveProgress(
            SessionProfile(
                emailVerified = true,
                username = state.value.username,
                displayName = state.value.displayName.trim(),
                notificationPromptComplete = true
            )
        )
        eventChannel.send(AuthEvent.Navigate(AuthRoute.Home))
    }

    fun submitLogin() = action {
        val current = state.value
        val passwordError = Validators.passwordError(current.password)
        if (current.identifier.isBlank() || passwordError != null) {
            mutableState.update {
                it.copy(error = if (current.identifier.isBlank()) "Enter your email or username" else passwordError)
            }
            return@action
        }
        when (val result = repository.login(current.identifier.trim(), current.password)) {
            is AuthResult.Success -> {
                sessionManager.saveTokens(result.value)
                val profile = result.value.profile ?: SessionProfile(
                    username = "pingfriend",
                    displayName = "Pinglet User",
                    notificationPromptComplete = true
                )
                sessionManager.saveLoginProfile(profile)
                mutableState.update { it.copy(error = null, banner = null, successMessage = "You're back!") }
                eventChannel.send(AuthEvent.Navigate(profile.nextRoute()))
            }
            is AuthResult.Failure -> showError(result.error, login = true)
        }
    }

    fun requestReset() = action {
        val current = state.value
        val validation = Validators.emailError(current.email)
        if (validation != null) {
            mutableState.update { it.copy(emailError = validation) }
            return@action
        }
        when (val result = repository.requestPasswordReset(Validators.normalizeEmail(current.email))) {
            is AuthResult.Success -> {
                mutableState.update { it.copy(successMessage = "If an account exists, we sent a reset code.") }
                eventChannel.send(AuthEvent.Navigate(AuthRoute.ResetCode))
                startResendTimer()
            }
            is AuthResult.Failure -> showError(result.error)
        }
    }

    fun submitResetCode() = action {
        val current = state.value
        if (current.code.length != 6) {
            mutableState.update { it.copy(error = "Enter the 6-digit code") }
            return@action
        }
        when (val result = repository.verifyResetCode(current.email, current.code)) {
            is AuthResult.Success -> eventChannel.send(AuthEvent.Navigate(AuthRoute.NewPassword))
            is AuthResult.Failure -> showError(result.error)
        }
    }

    fun saveNewPassword() = action {
        val current = state.value
        val passwordError = Validators.passwordError(current.password, current.email)
        val confirmError = if (current.confirmPassword != current.password) "Passwords do not match" else null
        if (passwordError != null || confirmError != null) {
            mutableState.update { it.copy(passwordError = passwordError, confirmPasswordError = confirmError) }
            return@action
        }
        when (val result = repository.resetPassword(current.email, current.password)) {
            is AuthResult.Success -> {
                mutableState.update { it.copy(password = "", confirmPassword = "") }
                eventChannel.send(AuthEvent.Message("Your password has been updated"))
                eventChannel.send(AuthEvent.Navigate(AuthRoute.Login))
            }
            is AuthResult.Failure -> showError(result.error)
        }
    }

    fun navigate(route: AuthRoute) {
        mutableState.update {
            it.copy(error = null, passwordFocused = false, code = if (route == AuthRoute.VerifyEmail || route == AuthRoute.ResetCode) it.code else "")
        }
        eventChannel.trySend(AuthEvent.Navigate(route))
    }

    fun showLoginBanner(text: String?) = mutableState.update { it.copy(banner = text) }

    private fun action(block: suspend () -> Unit) {
        if (state.value.loading) return
        viewModelScope.launch {
            mutableState.update { it.copy(loading = true, error = null, successMessage = null) }
            try {
                block()
            } finally {
                mutableState.update { it.copy(loading = false) }
            }
        }
    }

    private fun showError(error: AuthError, login: Boolean = false) {
        when (error) {
            AuthError.InvalidCredentials -> mutableState.update {
                it.copy(error = "Incorrect email, username, or password")
            }
            is AuthError.RateLimited -> {
                val seconds = error.retryAfterSeconds.coerceIn(1, 3600).toInt()
                mutableState.update { it.copy(loginRetrySeconds = seconds, error = "Too many attempts, try again in ${seconds}s") }
                viewModelScope.launch {
                    repeat(seconds) {
                        delay(1_000)
                        mutableState.update {
                            val remaining = (it.loginRetrySeconds - 1).coerceAtLeast(0)
                            it.copy(
                                loginRetrySeconds = remaining,
                                error = if (remaining > 0) "Too many attempts, try again in ${remaining}s" else null
                            )
                        }
                    }
                }
            }
            AuthError.EmailTaken -> mutableState.update { it.copy(emailError = "An account already uses this email") }
            AuthError.UsernameTaken -> mutableState.update {
                it.copy(
                    usernameError = "That username is already taken",
                    usernameAvailability = UsernameAvailability.Taken
                )
            }
            AuthError.CodeInvalid -> mutableState.update { it.copy(error = "That code is incorrect. Try again.") }
            AuthError.CodeExpired -> mutableState.update { it.copy(error = "That code has expired. Request a new one.") }
            AuthError.Network -> mutableState.update { it.copy(error = "You’re offline. Check your connection and try again.") }
            is AuthError.Unknown -> mutableState.update { it.copy(error = error.message ?: "Something went wrong. Try again.") }
        }
        if (!login) return
    }

    private fun startResendTimer() {
        viewModelScope.launch {
            for (seconds in 30 downTo 0) {
                mutableState.update { it.copy(resendSeconds = seconds) }
                delay(1_000)
            }
        }
    }

    private fun SessionProfile.nextRoute(): AuthRoute = when {
        !emailVerified -> AuthRoute.VerifyEmail
        username.isNullOrBlank() -> AuthRoute.ChooseUsername
        displayName.isNullOrBlank() -> AuthRoute.ProfileSetup
        !notificationPromptComplete -> AuthRoute.Notifications
        else -> AuthRoute.Home
    }

    private fun AuthError.message(): String = when (this) {
        AuthError.InvalidCredentials -> "Incorrect email, username, or password"
        AuthError.EmailTaken -> "That username or email is already in use"
        AuthError.UsernameTaken -> "That username is already taken"
        AuthError.CodeInvalid -> "That code is incorrect"
        AuthError.CodeExpired -> "That code has expired"
        is AuthError.RateLimited -> "Too many attempts"
        AuthError.Network -> "You’re offline. Check your connection."
        is AuthError.Unknown -> message ?: "Something went wrong"
    }
}
