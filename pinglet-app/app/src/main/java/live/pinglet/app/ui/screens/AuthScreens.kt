package live.pinglet.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.tooling.preview.Preview
import live.pinglet.app.R
import live.pinglet.app.auth.AuthUiState
import live.pinglet.app.auth.PasswordStrength
import live.pinglet.app.auth.UsernameAvailability
import live.pinglet.app.auth.Validators
import live.pinglet.app.ui.components.AuthBackButton
import live.pinglet.app.ui.components.CodeInput
import live.pinglet.app.ui.components.PasswordStrengthMeter
import live.pinglet.app.ui.components.PingMascot
import live.pinglet.app.ui.components.PingletTextField
import live.pinglet.app.ui.components.PingState
import live.pinglet.app.ui.components.PrimaryButton
import live.pinglet.app.ui.theme.PingletTheme

@Composable
private fun AuthPage(
    title: String,
    subtitle: String? = null,
    mascot: PingState? = null,
    onBack: (() -> Unit)? = null,
    content: @Composable () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .navigationBarsPadding()
            .imePadding()
            .statusBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp, vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        if (onBack != null) {
            Box(Modifier.fillMaxWidth()) {
                AuthBackButton(onBack)
            }
        } else {
            Spacer(Modifier.height(20.dp))
        }
        if (mascot != null) {
            PingMascot(state = mascot, size = 116.dp)
            Spacer(Modifier.height(18.dp))
        }
        Text(
            text = title,
            style = MaterialTheme.typography.headlineMedium,
            textAlign = TextAlign.Center
        )
        if (subtitle != null) {
            Text(
                text = subtitle,
                modifier = Modifier.padding(top = 8.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyLarge,
                textAlign = TextAlign.Center
            )
        }
        Spacer(Modifier.height(28.dp))
        content()
        Spacer(Modifier.height(24.dp))
    }
}

@Composable
fun AuthScaffold(
    title: String,
    subtitle: String,
    mascot: PingState,
    onBack: (() -> Unit)? = null,
    content: @Composable () -> Unit
) {
    val dark = MaterialTheme.colorScheme.background.luminance() < .5f
    val tint = if (dark) Color(0xFF2A1B42) else MaterialTheme.colorScheme.primary.copy(alpha = .12f)
    val background = if (dark) Color(0xFF140B22) else MaterialTheme.colorScheme.background
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Brush.verticalGradient(listOf(tint, background)))
            .windowInsetsPadding(WindowInsets.safeDrawing)
            .navigationBarsPadding()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp, vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        if (onBack != null) {
            Box(Modifier.fillMaxWidth()) { AuthBackButton(onBack) }
        } else {
            Spacer(Modifier.height(8.dp))
        }
        PingMascot(state = mascot, size = 120.dp)
        Spacer(Modifier.height(12.dp))
        Text(
            title,
            color = MaterialTheme.colorScheme.onBackground,
            style = MaterialTheme.typography.headlineMedium,
            textAlign = TextAlign.Center
        )
        Text(
            subtitle,
            modifier = Modifier.padding(top = 8.dp),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyLarge,
            textAlign = TextAlign.Center
        )
        Spacer(Modifier.height(24.dp))
        content()
        Spacer(Modifier.height(24.dp))
    }
}

@Composable
private fun FieldError(text: String?) {
    if (!text.isNullOrBlank()) {
        Text(
            text = text,
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 4.dp, top = 8.dp),
            color = MaterialTheme.colorScheme.error,
            style = MaterialTheme.typography.bodySmall.copy(fontSize = 12.sp)
        )
    }
}

@Composable
private fun PasswordField(
    value: String,
    onValueChange: (String) -> Unit,
    visible: Boolean,
    onVisibilityChange: () -> Unit,
    error: String?,
    label: String = "Password",
    newPassword: Boolean = false,
    onFocusChanged: (Boolean) -> Unit = {},
    imeAction: ImeAction = ImeAction.Done,
    onImeAction: () -> Unit = {},
    modifier: Modifier = Modifier
) {
    PingletTextField(
        value = value,
        onValueChange = onValueChange,
        label = label,
        isError = error != null,
        errorText = error,
        visualTransformation = if (visible) VisualTransformation.None else PasswordVisualTransformation(),
        keyboardOptions = KeyboardOptions(
            keyboardType = KeyboardType.Password,
            imeAction = imeAction
        ),
        keyboardActions = KeyboardActions(
            onNext = { onImeAction() },
            onDone = { onImeAction() }
        ),
        modifier = modifier.semantics {
            contentType = if (newPassword) ContentType.NewPassword else ContentType.Password
        },
        trailing = {
            IconButton(onClick = onVisibilityChange, modifier = Modifier.size(48.dp)) {
                Icon(
                    painter = painterResource(if (visible) R.drawable.ic_auth_eye_slash else R.drawable.ic_auth_eye),
                    contentDescription = if (visible) "Hide password" else "Show password",
                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        },
        onFocusChanged = onFocusChanged
    )
}

@Composable
private fun InlineLink(text: String, onClick: () -> Unit) {
    androidx.compose.material3.TextButton(
        onClick = onClick,
        modifier = Modifier.heightIn(min = 48.dp)
    ) {
        Text(text, color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.titleSmall)
    }
}

@Composable
fun CreateAccountScreen(
    state: AuthUiState,
    onBack: () -> Unit,
    onEmailChange: (String) -> Unit,
    onPasswordChange: (String) -> Unit,
    onPasswordFocus: (Boolean) -> Unit,
    onTogglePassword: () -> Unit,
    onSubmit: () -> Unit,
    onLogin: () -> Unit
) {
    val focusManager = LocalFocusManager.current
    val passwordFocusRequester = androidx.compose.runtime.remember { FocusRequester() }
    AuthScaffold(
        title = stringResource(R.string.auth_join_pinglet),
        subtitle = stringResource(R.string.auth_create_subtitle),
        mascot = when {
            state.successMessage != null -> PingState.Happy
            state.passwordFocused -> PingState.Shy
            else -> PingState.Idle
        },
        onBack = onBack
    ) {
        PingletTextField(
            value = state.email,
            onValueChange = onEmailChange,
            label = "Email",
            placeholder = "you@example.com",
            leading = {
                Icon(
                    painter = painterResource(R.drawable.ic_auth_envelope),
                    contentDescription = "Email",
                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                )
            },
            isError = state.emailError != null,
            errorText = state.emailError,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
            keyboardActions = KeyboardActions(onNext = { passwordFocusRequester.requestFocus() }),
            modifier = Modifier.semantics { contentType = ContentType.EmailAddress }
        )
        Spacer(Modifier.height(16.dp))
        PasswordField(
            value = state.password,
            onValueChange = onPasswordChange,
            visible = state.showPassword,
            onVisibilityChange = onTogglePassword,
            error = state.passwordError,
            newPassword = true,
            modifier = Modifier.focusRequester(passwordFocusRequester),
            imeAction = ImeAction.Done,
            onImeAction = { focusManager.clearFocus(); onSubmit() },
            onFocusChanged = onPasswordFocus
        )
        if (state.password.isNotEmpty()) {
            PasswordStrengthMeter(
                Validators.passwordStrength(state.password),
                when (Validators.passwordStrength(state.password)) {
                    PasswordStrength.Weak -> "Use a longer password with more variety"
                    PasswordStrength.Okay -> "Good start — a little more variety helps"
                    PasswordStrength.Strong -> "Strong password"
                },
                Modifier.padding(top = 12.dp)
            )
        }
        Text(
            "By creating an account, you agree to our Terms and Privacy Policy.",
            modifier = Modifier.padding(vertical = 12.dp),
            style = MaterialTheme.typography.bodySmall,
            textAlign = TextAlign.Center
        )
        FieldError(state.error)
        PrimaryButton("Create account", onSubmit, enabled = !state.loading, loading = state.loading)
        Row(
            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Already have an account?", style = MaterialTheme.typography.bodyMedium)
            InlineLink("Log in", onLogin)
        }
    }
}

@Composable
fun VerifyEmailScreen(
    state: AuthUiState,
    onBack: () -> Unit,
    onCodeChange: (String) -> Unit,
    onComplete: (String) -> Unit,
    onResend: () -> Unit,
    onChangeEmail: () -> Unit
) {
    AuthPage(
        "Check your inbox",
        "We sent a 6-digit code to ${state.email}",
        PingState.Idle,
        onBack
    ) {
        CodeInput(state.code, onCodeChange, onComplete, error = state.error != null)
        FieldError(state.error)
        Spacer(Modifier.height(24.dp))
        Text(
            if (state.resendSeconds > 0) "Resend code in ${state.resendSeconds}s" else "Resend code",
            modifier = Modifier
                .clip(CircleShape)
                .clickable(enabled = state.resendSeconds == 0 && !state.loading, onClick = onResend)
                .padding(12.dp),
            color = if (state.resendSeconds == 0) MaterialTheme.colorScheme.primary
            else MaterialTheme.colorScheme.onSurfaceVariant
        )
        InlineLink("Wrong email? Change it", onChangeEmail)
    }
}

@Composable
fun ChooseUsernameScreen(
    state: AuthUiState,
    onBack: () -> Unit,
    onUsernameChange: (String) -> Unit,
    onFocusChanged: (Boolean) -> Unit,
    onSubmit: () -> Unit
) {
    AuthPage("Choose your username", "Friends can find you by this unique name", PingState.Idle, onBack) {
        PingletTextField(
            value = state.username,
            onValueChange = onUsernameChange,
            label = "Username",
            placeholder = "your.name",
            leading = { Text("@", style = MaterialTheme.typography.titleMedium) },
            isError = state.usernameAvailability == UsernameAvailability.Invalid ||
                state.usernameAvailability == UsernameAvailability.Taken,
            errorText = state.usernameError,
            onFocusChanged = onFocusChanged,
            trailing = {
                when (state.usernameAvailability) {
                    UsernameAvailability.Checking -> androidx.compose.material3.CircularProgressIndicator(
                        Modifier.padding(12.dp).size(20.dp), strokeWidth = 2.dp
                    )
                    UsernameAvailability.Available -> StatusIcon(R.drawable.ic_auth_check, "Username available", Color(0xFF2EAA6B))
                    UsernameAvailability.Taken -> StatusIcon(R.drawable.ic_auth_x, "Username taken", MaterialTheme.colorScheme.error)
                    else -> Unit
                }
            },
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done)
        )
        if (state.usernameAvailability == UsernameAvailability.Invalid && state.usernameTouched) {
            Text(
                "3–20 characters: lowercase letters, numbers, . or _. Start and end with a letter or number.",
                modifier = Modifier.padding(top = 8.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall
            )
        }
        if (state.usernameAlternatives.isNotEmpty()) {
            Text("Try ${state.usernameAlternatives.joinToString(" or ") { "@$it" }}", modifier = Modifier.padding(top = 12.dp))
        }
        FieldError(state.error)
        Spacer(Modifier.height(24.dp))
        PrimaryButton(
            "Continue",
            onSubmit,
            enabled = state.usernameAvailability == UsernameAvailability.Available && !state.loading,
            loading = state.loading
        )
    }
}

@Composable
private fun StatusIcon(resource: Int, description: String, tint: androidx.compose.ui.graphics.Color) {
    Icon(
        painter = painterResource(resource),
        contentDescription = description,
        tint = tint,
        modifier = Modifier.padding(12.dp).size(22.dp)
    )
}

@Composable
fun ProfileSetupScreen(
    state: AuthUiState,
    onBack: () -> Unit,
    onNameChange: (String) -> Unit,
    onPickPhoto: () -> Unit,
    onContinue: () -> Unit,
    onSkipPhoto: () -> Unit
) {
    AuthPage("Make it yours", "Add a name your friends will recognize", PingState.Wave, onBack) {
        Box(
            modifier = Modifier
                .size(104.dp)
                .clip(CircleShape)
                .background(MaterialTheme.colorScheme.primary)
                .clickable(onClick = onPickPhoto),
            contentAlignment = Alignment.Center
        ) {
            if (state.avatarUri == null) {
                Text(
                    state.displayName.firstOrNull()?.uppercase() ?: "P",
                    color = MaterialTheme.colorScheme.onPrimary,
                    style = MaterialTheme.typography.headlineLarge
                )
            } else {
                Text("Photo selected", color = MaterialTheme.colorScheme.onPrimary)
            }
        }
        InlineLink("Choose a photo", onPickPhoto)
        PingletTextField(
            value = state.displayName,
            onValueChange = onNameChange,
            label = "Display name",
            placeholder = "Your name",
            isError = state.displayNameError != null,
            errorText = state.displayNameError,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done)
        )
        FieldError(state.error)
        Spacer(Modifier.height(20.dp))
        PrimaryButton("Continue", onContinue, enabled = !state.loading, loading = state.loading)
        InlineLink("Skip photo", onSkipPhoto)
    }
}

@Composable
fun NotificationsScreen(onEnable: () -> Unit, onNotNow: () -> Unit) {
    AuthPage("Never miss a ping", "So you know when a friend pings you", PingState.Happy) {
        PrimaryButton("Turn on notifications", onEnable)
        Spacer(Modifier.height(12.dp))
        androidx.compose.material3.TextButton(
            onClick = onNotNow,
            modifier = Modifier.fillMaxWidth().height(52.dp)
        ) { Text("Not now") }
    }
}

@Composable
fun LoginScreen(
    state: AuthUiState,
    banner: String?,
    onIdentifierChange: (String) -> Unit,
    onPasswordChange: (String) -> Unit,
    onPasswordFocus: (Boolean) -> Unit,
    onTogglePassword: () -> Unit,
    onLogin: () -> Unit,
    onForgotPassword: () -> Unit,
    onCreateAccount: () -> Unit
) {
    val focusManager = LocalFocusManager.current
    AuthScaffold(
        title = stringResource(R.string.auth_login_title),
        subtitle = "Log in to your Pinglet account",
        mascot = when {
            state.successMessage != null -> PingState.Happy
            state.passwordFocused -> PingState.Shy
            else -> PingState.Idle
        }
    ) {
        if (banner != null) {
            Text(
                banner,
                modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp),
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium
            )
        }

        val passwordFocusRequester = androidx.compose.runtime.remember { FocusRequester() }
        PingletTextField(
            value = state.identifier,
            onValueChange = onIdentifierChange,
            label = "Email or username",
            isError = state.error?.contains("email or username") == true,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
            keyboardActions = KeyboardActions(onNext = { passwordFocusRequester.requestFocus() }),
            modifier = Modifier.semantics {
                contentType = ContentType.Username + ContentType.EmailAddress
            }
        )
        Spacer(Modifier.height(16.dp))
        PasswordField(
            value = state.password,
            onValueChange = onPasswordChange,
            visible = state.showPassword,
            onVisibilityChange = onTogglePassword,
            error = null,
            modifier = Modifier.focusRequester(passwordFocusRequester),
            onFocusChanged = onPasswordFocus,
            onImeAction = { focusManager.clearFocus(); onLogin() }
        )
        FieldError(state.error)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
            InlineLink("Forgot password?", onForgotPassword)
        }
        PrimaryButton(
            if (state.loginRetrySeconds > 0) "Try again in ${state.loginRetrySeconds}s" else "Log in",
            onLogin,
            enabled = state.loginRetrySeconds == 0 && !state.loading,
            loading = state.loading
        )
        Row(
            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("New here?", style = MaterialTheme.typography.bodyMedium)
            InlineLink("Create account", onCreateAccount)
        }
    }
}

@Preview(name = "Create account - Pinglet scaffold", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun CreateAccountScaffoldPreview() {
    PingletTheme {
        CreateAccountScreen(
            state = AuthUiState(),
            onBack = {},
            onEmailChange = {},
            onPasswordChange = {},
            onPasswordFocus = {},
            onTogglePassword = {},
            onSubmit = {},
            onLogin = {}
        )
    }
}

@Preview(name = "Login - Pinglet scaffold", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun LoginScaffoldPreview() {
    PingletTheme {
        LoginScreen(
            state = AuthUiState(),
            banner = null,
            onIdentifierChange = {},
            onPasswordChange = {},
            onPasswordFocus = {},
            onTogglePassword = {},
            onLogin = {},
            onForgotPassword = {},
            onCreateAccount = {}
        )
    }
}

@Composable
fun ForgotPasswordScreen(
    state: AuthUiState,
    onBack: () -> Unit,
    onEmailChange: (String) -> Unit,
    onSubmit: () -> Unit
) {
    AuthPage("Reset your password", "We’ll send a reset code if there’s an account for that email", PingState.Idle, onBack) {
        PingletTextField(
            value = state.email,
            onValueChange = onEmailChange,
            label = "Email",
            placeholder = "you@example.com",
            leading = {
                Icon(
                    painter = painterResource(R.drawable.ic_auth_envelope),
                    contentDescription = "Email",
                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                )
            },
            isError = state.emailError != null,
            errorText = state.emailError,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Done),
            modifier = Modifier.semantics { contentType = ContentType.EmailAddress }
        )
        FieldError(state.error)
        if (state.successMessage != null) {
            Text(state.successMessage, modifier = Modifier.padding(top = 12.dp), color = MaterialTheme.colorScheme.primary)
        }
        Spacer(Modifier.height(24.dp))
        PrimaryButton("Send code", onSubmit, enabled = !state.loading, loading = state.loading)
    }
}

@Composable
fun ResetCodeScreen(
    state: AuthUiState,
    onBack: () -> Unit,
    onCodeChange: (String) -> Unit,
    onComplete: (String) -> Unit,
    onResend: () -> Unit
) {
    AuthPage("Enter reset code", "We sent a 6-digit code to ${state.email}", PingState.Idle, onBack) {
        CodeInput(state.code, onCodeChange, onComplete, error = state.error != null)
        FieldError(state.error)
        state.successMessage?.let {
            Text(it, modifier = Modifier.padding(top = 12.dp), color = MaterialTheme.colorScheme.primary)
        }
        Spacer(Modifier.height(24.dp))
        Text(
            if (state.resendSeconds > 0) "Resend code in ${state.resendSeconds}s" else "Resend code",
            modifier = Modifier
                .clip(CircleShape)
                .clickable(enabled = state.resendSeconds == 0 && !state.loading, onClick = onResend)
                .padding(12.dp),
            color = MaterialTheme.colorScheme.primary
        )
    }
}

@Composable
fun NewPasswordScreen(
    state: AuthUiState,
    onBack: () -> Unit,
    onPasswordChange: (String) -> Unit,
    onConfirmChange: (String) -> Unit,
    onTogglePassword: () -> Unit,
    onToggleConfirm: () -> Unit,
    onPasswordFocus: (Boolean) -> Unit,
    onSave: () -> Unit
) {
    AuthPage("Create a new password", "Choose a password you haven’t used before", PingState.Shy.takeIf { state.passwordFocused } ?: PingState.Idle, onBack) {
        PasswordField(
            value = state.password,
            onValueChange = onPasswordChange,
            visible = state.showPassword,
            onVisibilityChange = onTogglePassword,
            error = state.passwordError,
            label = "New password",
            newPassword = true,
            onFocusChanged = onPasswordFocus
        )
        PasswordStrengthMeter(
            Validators.passwordStrength(state.password),
            when (Validators.passwordStrength(state.password)) {
                PasswordStrength.Weak -> "Use a longer password with more variety"
                PasswordStrength.Okay -> "Good start — a little more variety helps"
                PasswordStrength.Strong -> "Strong password"
            },
            Modifier.padding(top = 12.dp)
        )
        Spacer(Modifier.height(16.dp))
        PasswordField(
            value = state.confirmPassword,
            onValueChange = onConfirmChange,
            visible = state.showConfirmPassword,
            onVisibilityChange = onToggleConfirm,
            error = state.confirmPasswordError,
            label = "Confirm password",
            newPassword = true
        )
        FieldError(state.error)
        Spacer(Modifier.height(24.dp))
        PrimaryButton("Save password", onSave, enabled = !state.loading, loading = state.loading)
    }
}
