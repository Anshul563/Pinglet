package live.pinglet.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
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
import live.pinglet.app.ui.components.AuthEntrance
import live.pinglet.app.ui.components.AuthGlyph
import live.pinglet.app.ui.components.AuthGlyphIcon
import live.pinglet.app.ui.components.AuthMotionProvider
import live.pinglet.app.ui.components.CodeInput
import live.pinglet.app.ui.components.PasswordStrengthMeter
import live.pinglet.app.ui.components.PingMascot
import live.pinglet.app.ui.components.PingletTextField
import live.pinglet.app.ui.components.PingState
import live.pinglet.app.ui.components.PrimaryButton
import live.pinglet.app.ui.components.ScreenHorizontalPadding
import live.pinglet.app.ui.components.SignUpStepIndicator
import live.pinglet.app.ui.components.rememberAuthMotionEnabled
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
            .padding(horizontal = ScreenHorizontalPadding, vertical = 12.dp),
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
    headerContent: (@Composable () -> Unit)? = null,
    mascotModifier: Modifier = Modifier,
    footer: (@Composable () -> Unit)? = null,
    content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit
) {
    val motionEnabled = rememberAuthMotionEnabled()
    val imeVisible = androidx.compose.foundation.layout.WindowInsets.ime.getBottom(
        androidx.compose.ui.platform.LocalDensity.current
    ) > 0
    val fontScale = androidx.compose.ui.platform.LocalDensity.current.fontScale
    AuthMotionProvider(motionEnabled) {
        Box(
            modifier = Modifier.fillMaxSize()
                .imePadding()
                .background(MaterialTheme.colorScheme.background)
        ) {
        androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxSize()) {
            val compactHeader = imeVisible || maxHeight < 560.dp
            val showMascot = maxHeight >= 420.dp && !(fontScale >= 1.8f && maxHeight < 720.dp)
            val mascotSize by androidx.compose.animation.core.animateDpAsState(
                targetValue = if (compactHeader) 56.dp else 100.dp,
                animationSpec = androidx.compose.animation.core.tween(if (motionEnabled) 220 else 0),
                label = "auth mascot size"
            )
            Column(
                modifier = Modifier.fillMaxSize().statusBarsPadding(),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Column(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = ScreenHorizontalPadding),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Box(Modifier.fillMaxWidth().height(if (onBack == null) 8.dp else 40.dp)) {
                        if (onBack != null) AuthBackButton(onBack, Modifier.align(Alignment.CenterStart))
                    }
                    headerContent?.let {
                        AuthEntrance(delayMillis = 40) {
                            Column(Modifier.fillMaxWidth()) { it() }
                        }
                    }
                    androidx.compose.animation.AnimatedVisibility(
                        visible = showMascot,
                        enter = if (motionEnabled) {
                            androidx.compose.animation.fadeIn() + androidx.compose.animation.expandVertically()
                        } else androidx.compose.animation.EnterTransition.None,
                        exit = if (motionEnabled) {
                            androidx.compose.animation.fadeOut() + androidx.compose.animation.shrinkVertically()
                        } else androidx.compose.animation.ExitTransition.None
                    ) {
                        PingMascot(
                            state = mascot,
                            modifier = mascotModifier.size(mascotSize),
                            size = mascotSize
                        )
                    }
                    AuthEntrance {
                        Text(
                            title,
                            modifier = Modifier.fillMaxWidth(),
                            color = MaterialTheme.colorScheme.onBackground,
                            style = MaterialTheme.typography.headlineMedium.copy(fontSize = 28.sp),
                            textAlign = TextAlign.Center
                        )
                    }
                    AuthEntrance(delayMillis = 40) {
                        Text(
                            subtitle,
                            modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.bodyMedium.copy(fontSize = 15.sp),
                            textAlign = TextAlign.Center,
                            maxLines = if (fontScale >= 1.4f) 2 else 1
                        )
                    }
                    Spacer(Modifier.height(16.dp))
                }
                Column(
                    modifier = Modifier.weight(1f).fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = ScreenHorizontalPadding),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    content = content
                )
                if (footer != null) {
                    Column(
                        modifier = Modifier.fillMaxWidth()
                            .padding(horizontal = ScreenHorizontalPadding)
                            .navigationBarsPadding()
                            .padding(bottom = 16.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        footer()
                    }
                }
            }
            }
        }
    }
}

@Composable
private fun FieldError(text: String?) {
    val motionEnabled = rememberAuthMotionEnabled()
    androidx.compose.animation.AnimatedVisibility(
        visible = !text.isNullOrBlank(),
        enter = if (motionEnabled) {
            androidx.compose.animation.expandVertically() + androidx.compose.animation.fadeIn()
        } else androidx.compose.animation.EnterTransition.None,
        exit = if (motionEnabled) {
            androidx.compose.animation.shrinkVertically() + androidx.compose.animation.fadeOut()
        } else androidx.compose.animation.ExitTransition.None
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(start = 4.dp, top = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.Top
        ) {
            AuthGlyphIcon(AuthGlyph.Error, "Error", MaterialTheme.colorScheme.error, 16.dp)
            Text(
                text = text.orEmpty(),
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodySmall
            )
        }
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
    initiallyFocused: Boolean = false,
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
        leading = {
            AuthGlyphIcon(AuthGlyph.Lock, "Password", MaterialTheme.colorScheme.onSurfaceVariant)
        },
        trailing = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (value.isNotEmpty() && error == null && Validators.passwordError(value) == null) {
                    Icon(
                        painter = painterResource(R.drawable.ic_auth_check),
                        contentDescription = "Password looks valid",
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.padding(end = 4.dp).size(22.dp)
                    )
                }
                IconButton(onClick = onVisibilityChange, modifier = Modifier.size(48.dp)) {
                    Icon(
                        painter = painterResource(if (visible) R.drawable.ic_auth_eye_slash else R.drawable.ic_auth_eye),
                        contentDescription = if (visible) "Hide password" else "Show password",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        },
        initiallyFocused = initiallyFocused,
        onFocusChanged = onFocusChanged
    )
}

@Composable
private fun InlineLink(text: String, onClick: () -> Unit) {
    androidx.compose.material3.TextButton(
        onClick = onClick,
        modifier = Modifier.heightIn(min = 48.dp)
    ) {
        Text(
            text,
            color = MaterialTheme.colorScheme.primary,
            style = MaterialTheme.typography.titleSmall
        )
    }
}

@Composable
private fun TermsAndPrivacyLinks(onTermsClick: () -> Unit, onPrivacyClick: () -> Unit) {
    val linkColor = MaterialTheme.colorScheme.primary
    val annotatedText = androidx.compose.ui.text.buildAnnotatedString {
        append("By creating an account, you agree to our ")
        withLink(
            androidx.compose.ui.text.LinkAnnotation.Clickable(
                tag = "terms",
                linkInteractionListener = { onTermsClick() }
            )
        ) {
            withStyle(androidx.compose.ui.text.SpanStyle(color = linkColor)) {
                append("Terms")
            }
        }
        append(" and ")
        withLink(
            androidx.compose.ui.text.LinkAnnotation.Clickable(
                tag = "privacy",
                linkInteractionListener = { onPrivacyClick() }
            )
        ) {
            withStyle(androidx.compose.ui.text.SpanStyle(color = linkColor)) {
                append("Privacy Policy")
            }
        }
        append(".")
    }
    Text(
        text = annotatedText,
        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
            .padding(vertical = 12.dp),
        style = MaterialTheme.typography.bodySmall.copy(
            fontSize = 12.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center
        )
    )
}

@Composable
fun CreateAccountScreen(
    state: AuthUiState,
    onBack: () -> Unit,
    onPreviousStep: () -> Unit,
    onNextStep: () -> Unit,
    onFirstNameChange: (String) -> Unit,
    onLastNameChange: (String) -> Unit,
    onAgeChange: (String) -> Unit,
    onEmailChange: (String) -> Unit,
    onPasswordChange: (String) -> Unit,
    onPasswordFocus: (Boolean) -> Unit,
    onTogglePassword: () -> Unit,
    onSubmit: () -> Unit,
    onLogin: () -> Unit,
    onTermsClick: () -> Unit = {},
    onPrivacyClick: () -> Unit = {}
) {
    val focusManager = LocalFocusManager.current
    val passwordFocusRequester = androidx.compose.runtime.remember { FocusRequester() }
    val emailFocusRequester = androidx.compose.runtime.remember { FocusRequester() }
    var emailTouched by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
    var passwordTouched by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
    var emailHadFocus by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
    var passwordHadFocus by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
    val emailTaken = state.emailError == "An account already uses this email"
    val emailError = when {
        emailTaken -> "That email already has an account"
        state.emailError != null -> state.emailError
        emailTouched -> Validators.emailError(state.email)
        else -> null
    }
    val passwordError = state.passwordError
        ?: if (passwordTouched) Validators.passwordError(state.password, state.email) else null
    val passwordStrength = Validators.passwordStrength(state.password)
    AuthScaffold(
        title = "Join Pinglet",
        subtitle = "Create your account in under a minute.",
        mascot = when {
            state.successMessage != null -> PingState.Happy
            state.passwordFocused -> PingState.Shy
            else -> PingState.Idle
        },
        onBack = if (state.signUpStep == 1) onBack else onPreviousStep,
        headerContent = {
            SignUpStepIndicator(state.signUpStep, 2, Modifier.padding(top = 10.dp, bottom = 16.dp))
        },
        footer = {
            AuthEntrance(delayMillis = 160) {
                PrimaryButton(
                    if (state.signUpStep == 1) "Next" else "Create account",
                    onClick = {
                        focusManager.clearFocus()
                        if (state.signUpStep == 1) onNextStep() else onSubmit()
                    },
                    enabled = !state.loading && if (state.signUpStep == 1) {
                        state.firstName.isNotBlank() && state.lastName.isNotBlank() && state.age.isNotBlank()
                    } else {
                        state.email.isNotBlank() && state.password.isNotBlank()
                    },
                    loading = state.loading,
                    pill = true
                )
            }
            AuthEntrance(delayMillis = 200) {
                Spacer(Modifier.height(16.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Already have an account?", style = MaterialTheme.typography.bodyMedium)
                    InlineLink("Log in", onLogin)
                }
            }
        }
    ) {
        if (state.signUpStep == 1) {
            AuthEntrance(delayMillis = 80) {
                PingletTextField(
                    value = state.firstName,
                    onValueChange = onFirstNameChange,
                    label = "First name",
                    placeholder = "Your first name",
                    isError = state.firstNameError != null,
                    errorText = state.firstNameError,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next)
                )
            }
            Spacer(Modifier.height(12.dp))
            AuthEntrance(delayMillis = 120) {
                PingletTextField(
                    value = state.lastName,
                    onValueChange = onLastNameChange,
                    label = "Last name",
                    placeholder = "Your last name",
                    isError = state.lastNameError != null,
                    errorText = state.lastNameError,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next)
                )
            }
            Spacer(Modifier.height(12.dp))
            AuthEntrance(delayMillis = 160) {
                PingletTextField(
                    value = state.age,
                    onValueChange = onAgeChange,
                    label = "Age",
                    placeholder = "13 or older",
                    isError = state.ageError != null,
                    errorText = state.ageError,
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Number,
                        imeAction = ImeAction.Done
                    )
                )
            }
        } else {
            AuthEntrance(delayMillis = 80) {
                PingletTextField(
                    value = state.email,
                    onValueChange = {
                        emailTouched = false
                        onEmailChange(it)
                    },
                    label = "Email",
                    placeholder = "you@example.com",
                    leading = {
                        Icon(
                            painter = painterResource(R.drawable.ic_auth_envelope),
                            contentDescription = "Email address",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    },
                    trailing = if (state.email.isNotBlank() &&
                        emailError == null && Validators.emailError(state.email) == null
                    ) {
                        {
                            Icon(
                                painter = painterResource(R.drawable.ic_auth_check),
                                contentDescription = "Email looks valid",
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(22.dp)
                            )
                        }
                    } else null,
                    isError = emailError != null,
                    errorText = emailError,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
                    keyboardActions = KeyboardActions(onNext = { passwordFocusRequester.requestFocus() }),
                    modifier = Modifier
                        .focusRequester(emailFocusRequester)
                        .semantics { contentType = ContentType.EmailAddress },
                    onFocusChanged = { focused ->
                        if (focused) emailHadFocus = true
                        else if (emailHadFocus) emailTouched = true
                    }
                )
            }
            if (emailTaken) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End
                ) {
                    InlineLink("Log in", onLogin)
                }
            }
            Spacer(Modifier.height(12.dp))
            AuthEntrance(delayMillis = 120) {
                PasswordField(
                    value = state.password,
                    onValueChange = {
                        passwordTouched = false
                        onPasswordChange(it)
                    },
                    visible = state.showPassword,
                    onVisibilityChange = onTogglePassword,
                    error = passwordError,
                    newPassword = true,
                    modifier = Modifier.focusRequester(passwordFocusRequester),
                    imeAction = ImeAction.Done,
                    onImeAction = { focusManager.clearFocus(); onSubmit() },
                    initiallyFocused = state.passwordFocused,
                    onFocusChanged = { focused ->
                        if (focused) passwordHadFocus = true
                        else if (passwordHadFocus) passwordTouched = true
                        onPasswordFocus(focused)
                    }
                )
            }
            PasswordStrengthMeter(
                passwordStrength,
                when (passwordStrength) {
                    PasswordStrength.Weak -> "Use 8 or more characters"
                    PasswordStrength.Okay -> "Good start — add a little more variety"
                    PasswordStrength.Strong -> "Strong password"
                },
                Modifier.padding(top = 10.dp)
            )
            AuthEntrance(delayMillis = 140) {
                TermsAndPrivacyLinks(onTermsClick, onPrivacyClick)
            }
        }
        FieldError(state.error)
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
                    UsernameAvailability.Available -> StatusIcon(
                        R.drawable.ic_auth_check,
                        "Username available",
                        MaterialTheme.colorScheme.primary
                    )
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
    val passwordFocusRequester = androidx.compose.runtime.remember { FocusRequester() }
    val identifierFocusRequester = androidx.compose.runtime.remember { FocusRequester() }
    var identifierTouched by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
    var passwordTouched by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
    var identifierHadFocus by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
    var passwordHadFocus by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
    val motionEnabled = rememberAuthMotionEnabled()
    val shake = androidx.compose.runtime.remember { androidx.compose.animation.core.Animatable(0f) }
    val invalidCredentials = state.error == "Incorrect email, username, or password"
    val identifierError = when {
        state.error == "Enter your email or username" -> state.error
        identifierTouched && state.identifier.isBlank() -> "Enter your email or username"
        identifierTouched && state.identifier.contains("@") -> Validators.emailError(state.identifier)
        identifierTouched -> Validators.usernameError(state.identifier.trim().removePrefix("@").lowercase())
        else -> null
    }
    val loginPasswordError = when {
        state.error == "Use at least 8 characters" -> state.error
        passwordTouched -> Validators.passwordError(state.password)
        else -> null
    }
    val identifierLooksValid = state.identifier.isNotBlank() && if (state.identifier.contains("@")) {
        Validators.emailError(state.identifier) == null
    } else {
        Validators.usernameError(state.identifier.trim().removePrefix("@").lowercase()) == null
    }
    val retryLabel = if (state.loginRetrySeconds > 0) {
        val minutes = state.loginRetrySeconds / 60
        val seconds = state.loginRetrySeconds % 60
        "Try again in %d:%02d".format(java.util.Locale.ROOT, minutes, seconds)
    } else "Log in"
    androidx.compose.runtime.LaunchedEffect(state.error, motionEnabled) {
        shake.snapTo(0f)
        if (invalidCredentials && motionEnabled) {
            listOf(-7f, 7f, -5f, 5f, 0f).forEach { angle ->
                shake.animateTo(angle, androidx.compose.animation.core.tween(45))
            }
        }
    }
    AuthScaffold(
        title = stringResource(R.string.auth_login_title),
        subtitle = "Log in to see what your friends are pinging.",
        mascot = when {
            state.successMessage != null -> PingState.Happy
            state.passwordFocused -> PingState.Shy
            else -> PingState.Idle
        },
        mascotModifier = Modifier.graphicsLayer { rotationZ = shake.value },
        footer = {
            AuthEntrance(delayMillis = 160) {
                PrimaryButton(
                    retryLabel,
                    onClick = { focusManager.clearFocus(); onLogin() },
                    enabled = state.identifier.isNotBlank() && state.password.isNotBlank() &&
                        state.loginRetrySeconds == 0 && !state.loading,
                    loading = state.loading,
                    pill = true
                )
            }
            AuthEntrance(delayMillis = 200) {
                Spacer(Modifier.height(16.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("New here?", style = MaterialTheme.typography.bodyMedium)
                    InlineLink("Create account", onCreateAccount)
                }
            }
        }
    ) {
        val sessionBanner = banner ?: state.banner
        if (sessionBanner != null) {
            AuthEntrance(delayMillis = 80) {
                Row(
                    modifier = Modifier.fillMaxWidth()
                        .padding(bottom = 12.dp)
                        .clip(androidx.compose.foundation.shape.RoundedCornerShape(16.dp))
                        .background(MaterialTheme.colorScheme.tertiary.copy(alpha = .22f))
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    AuthGlyphIcon(AuthGlyph.Info, "Information", MaterialTheme.colorScheme.onTertiary)
                    Text(
                        sessionBanner,
                        color = MaterialTheme.colorScheme.onTertiary,
                        style = MaterialTheme.typography.bodyMedium
                    )
                }
            }
        }
        AuthEntrance(delayMillis = 120) {
            PingletTextField(
                value = state.identifier,
                onValueChange = {
                    identifierTouched = false
                    onIdentifierChange(it)
                },
                label = "Email or username",
                placeholder = "name@example.com or @username",
                leading = {
                    Icon(
                        painter = painterResource(R.drawable.ic_auth_at),
                        contentDescription = "Email or username",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                },
                trailing = if (identifierLooksValid && identifierError == null) {
                    {
                        Icon(
                            painter = painterResource(R.drawable.ic_auth_check),
                            contentDescription = "Identifier looks valid",
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(22.dp)
                        )
                    }
                } else null,
                isError = identifierError != null,
                errorText = identifierError,
                keyboardOptions = KeyboardOptions(
                    keyboardType = KeyboardType.Email,
                    imeAction = ImeAction.Next
                ),
                keyboardActions = KeyboardActions(onNext = { passwordFocusRequester.requestFocus() }),
                modifier = Modifier
                    .focusRequester(identifierFocusRequester)
                    .semantics { contentType = ContentType.Username + ContentType.EmailAddress },
                onFocusChanged = { focused ->
                    if (focused) identifierHadFocus = true
                    else if (identifierHadFocus) identifierTouched = true
                }
            )
        }
        Spacer(Modifier.height(12.dp))
        AuthEntrance(delayMillis = 160) {
            PasswordField(
                value = state.password,
                onValueChange = {
                    passwordTouched = false
                    onPasswordChange(it)
                },
                visible = state.showPassword,
                onVisibilityChange = onTogglePassword,
                error = loginPasswordError,
                modifier = Modifier.focusRequester(passwordFocusRequester),
                initiallyFocused = state.passwordFocused,
                onFocusChanged = { focused ->
                    if (focused) passwordHadFocus = true
                    else if (passwordHadFocus) passwordTouched = true
                    onPasswordFocus(focused)
                },
                onImeAction = { focusManager.clearFocus(); onLogin() }
            )
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
            InlineLink("Forgot password?", onForgotPassword)
        }
        if (!invalidCredentials && state.loginRetrySeconds == 0 &&
            state.error != "Enter your email or username" &&
            state.error != "Use at least 8 characters"
        ) {
            FieldError(state.error)
        } else if (invalidCredentials) {
            FieldError("Incorrect email, username, or password")
        }
    }
}

@Preview(name = "Create account - Pinglet scaffold", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun CreateAccountScaffoldPreview() {
    AuthEntryPreview(dark = false, login = false, state = AuthUiState())
}

@Preview(name = "Login - Pinglet scaffold", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun LoginScaffoldPreview() {
    AuthEntryPreview(dark = false, login = true, state = AuthUiState())
}

@Composable
private fun AuthEntryPreview(
    dark: Boolean,
    login: Boolean,
    state: AuthUiState,
    banner: String? = null
) {
    PingletTheme(darkTheme = dark) {
        if (login) {
            LoginScreen(
                state = state,
                banner = banner,
                onIdentifierChange = {},
                onPasswordChange = {},
                onPasswordFocus = {},
                onTogglePassword = {},
                onLogin = {},
                onForgotPassword = {},
                onCreateAccount = {}
            )
        } else {
            CreateAccountScreen(
                state = state,
                onBack = {},
                onPreviousStep = {},
                onNextStep = {},
                onFirstNameChange = {},
                onLastNameChange = {},
                onAgeChange = {},
                onEmailChange = {},
                onPasswordChange = {},
                onPasswordFocus = {},
                onTogglePassword = {},
                onSubmit = {},
                onLogin = {}
            )
        }
    }
}

@Preview(name = "Login empty - Light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun LoginEmptyLightPreview() = AuthEntryPreview(false, true, AuthUiState())

@Preview(name = "Login empty - Dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun LoginEmptyDarkPreview() = AuthEntryPreview(true, true, AuthUiState())

@Preview(name = "Login focused - Light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun LoginFocusedLightPreview() = AuthEntryPreview(
    false, true, AuthUiState(identifier = "alex@example.com", password = "Password1", passwordFocused = true)
)

@Preview(name = "Login focused - Dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun LoginFocusedDarkPreview() = AuthEntryPreview(
    true, true, AuthUiState(identifier = "alex@example.com", password = "Password1", passwordFocused = true)
)

@Preview(name = "Login wrong credentials - Light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun LoginWrongCredentialsLightPreview() = AuthEntryPreview(
    false, true,
    AuthUiState(identifier = "alex@example.com", password = "Password1", error = "Incorrect email, username, or password")
)

@Preview(name = "Login wrong credentials - Dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun LoginWrongCredentialsDarkPreview() = AuthEntryPreview(
    true, true,
    AuthUiState(identifier = "alex@example.com", password = "Password1", error = "Incorrect email, username, or password")
)

@Preview(name = "Login rate limited - Light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun LoginRateLimitedLightPreview() = AuthEntryPreview(
    false, true, AuthUiState(identifier = "alex@example.com", password = "Password1", loginRetrySeconds = 42)
)

@Preview(name = "Login rate limited - Dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun LoginRateLimitedDarkPreview() = AuthEntryPreview(
    true, true, AuthUiState(identifier = "alex@example.com", password = "Password1", loginRetrySeconds = 42)
)

@Preview(name = "Login session expired - Light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun LoginSessionExpiredLightPreview() = AuthEntryPreview(
    false, true, AuthUiState(), banner = "Please sign in again"
)

@Preview(name = "Login session expired - Dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun LoginSessionExpiredDarkPreview() = AuthEntryPreview(
    true, true, AuthUiState(), banner = "Please sign in again"
)

@Preview(name = "Create account empty - Light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun CreateAccountEmptyLightPreview() = AuthEntryPreview(false, false, AuthUiState())

@Preview(name = "Create account empty - Dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun CreateAccountEmptyDarkPreview() = AuthEntryPreview(true, false, AuthUiState())

@Preview(name = "Create account weak password - Light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun CreateAccountWeakLightPreview() = AuthEntryPreview(
    false, false, AuthUiState(email = "alex@example.com", password = "abc")
)

@Preview(name = "Create account weak password - Dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun CreateAccountWeakDarkPreview() = AuthEntryPreview(
    true, false, AuthUiState(email = "alex@example.com", password = "abc")
)

@Preview(name = "Create account okay password - Light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun CreateAccountOkayLightPreview() = AuthEntryPreview(
    false, false, AuthUiState(email = "alex@example.com", password = "Password1")
)

@Preview(name = "Create account okay password - Dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun CreateAccountOkayDarkPreview() = AuthEntryPreview(
    true, false, AuthUiState(email = "alex@example.com", password = "Password1")
)

@Preview(name = "Create account strong password - Light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun CreateAccountStrongLightPreview() = AuthEntryPreview(
    false, false, AuthUiState(email = "alex@example.com", password = "StrongerPass123!")
)

@Preview(name = "Create account strong password - Dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun CreateAccountStrongDarkPreview() = AuthEntryPreview(
    true, false, AuthUiState(email = "alex@example.com", password = "StrongerPass123!")
)

@Preview(name = "Create account email taken - Light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun CreateAccountEmailTakenLightPreview() = AuthEntryPreview(
    false, false, AuthUiState(email = "alex@example.com", emailError = "An account already uses this email")
)

@Preview(name = "Create account email taken - Dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun CreateAccountEmailTakenDarkPreview() = AuthEntryPreview(
    true, false, AuthUiState(email = "alex@example.com", emailError = "An account already uses this email")
)

@Preview(name = "Create account loading - Light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun CreateAccountLoadingLightPreview() = AuthEntryPreview(
    false, false, AuthUiState(email = "alex@example.com", password = "StrongerPass123!", loading = true)
)

@Preview(name = "Create account loading - Dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun CreateAccountLoadingDarkPreview() = AuthEntryPreview(
    true, false, AuthUiState(email = "alex@example.com", password = "StrongerPass123!", loading = true)
)

@Preview(name = "Login loading - Light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun LoginLoadingLightPreview() = AuthEntryPreview(
    false, true, AuthUiState(identifier = "alex@example.com", password = "Password1", loading = true)
)

@Preview(name = "Login loading - Dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun LoginLoadingDarkPreview() = AuthEntryPreview(
    true, true, AuthUiState(identifier = "alex@example.com", password = "Password1", loading = true)
)

@Composable
private fun LoginKeyboardPreview(dark: Boolean) {
    PingletTheme(darkTheme = dark) {
        Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
            Box(Modifier.weight(1f).fillMaxWidth()) {
                LoginScreen(
                    state = AuthUiState(
                        identifier = "alex@example.com",
                        password = "Password1",
                        passwordFocused = true
                    ),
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
            Column(
                modifier = Modifier.fillMaxWidth()
                    .height(260.dp)
                    .background(MaterialTheme.colorScheme.surfaceVariant)
                    .padding(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    "Keyboard open",
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelSmall
                )
                KeyboardPreviewRow(listOf("1", "2", "3", "4", "5", "6", "7", "8", "9", "0"))
                KeyboardPreviewRow(listOf("q", "w", "e", "r", "t", "y", "u", "i", "o", "p"))
                KeyboardPreviewRow(listOf("a", "s", "d", "f", "g", "h", "j", "k", "l"))
                KeyboardPreviewRow(listOf("⇧", "z", "x", "c", "v", "b", "n", "m", "⌫"))
            }
        }
    }
}

@Composable
private fun KeyboardPreviewRow(keys: List<String>) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        keys.forEach { key ->
            Box(
                modifier = Modifier.weight(1f).height(36.dp)
                    .clip(androidx.compose.foundation.shape.RoundedCornerShape(6.dp))
                    .background(MaterialTheme.colorScheme.surface),
                contentAlignment = Alignment.Center
            ) {
                Text(key, color = MaterialTheme.colorScheme.onSurface, style = MaterialTheme.typography.labelSmall)
            }
        }
    }
}

@Preview(name = "Keyboard open - small phone - Light", showBackground = true, widthDp = 360, heightDp = 640)
@Composable
private fun KeyboardOpenSmallPhoneLightPreview() = LoginKeyboardPreview(dark = false)

@Preview(name = "Keyboard open - small phone - Dark", showBackground = true, widthDp = 360, heightDp = 640)
@Composable
private fun KeyboardOpenSmallPhoneDarkPreview() = LoginKeyboardPreview(dark = true)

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
