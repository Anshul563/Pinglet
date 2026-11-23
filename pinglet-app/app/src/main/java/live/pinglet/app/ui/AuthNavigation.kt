package live.pinglet.app.ui

import android.Manifest
import android.net.Uri
import android.os.Build
import java.io.IOException
import live.pinglet.app.chat.ChatApi
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.navigation
import androidx.navigation.compose.rememberNavController
import androidx.navigation.NavOptionsBuilder
import androidx.compose.runtime.collectAsState
import androidx.compose.ui.Modifier
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Scaffold
import kotlinx.serialization.Serializable
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import live.pinglet.app.auth.AuthEvent
import live.pinglet.app.auth.AuthRoute
import live.pinglet.app.auth.AuthViewModel
import live.pinglet.app.auth.AuthRepository
import live.pinglet.app.auth.SessionProfile
import live.pinglet.app.auth.ApiAuthRepository
import live.pinglet.app.auth.EncryptedTokenStore
import live.pinglet.app.auth.SessionManager
import live.pinglet.app.auth.SessionState
import live.pinglet.app.auth.TokenStore
import live.pinglet.app.fcm.NotificationRepository
import live.pinglet.app.fcm.fcmToken
import live.pinglet.app.ui.screens.ChooseUsernameScreen
import live.pinglet.app.ui.screens.CreateAccountScreen
import live.pinglet.app.ui.screens.ForgotPasswordScreen
import live.pinglet.app.ui.screens.LoginScreen
import live.pinglet.app.ui.screens.NewPasswordScreen
import live.pinglet.app.ui.screens.NotificationsScreen
import live.pinglet.app.ui.screens.ProfileSetupScreen
import live.pinglet.app.ui.screens.ResetCodeScreen
import live.pinglet.app.ui.screens.VerifyEmailScreen
import live.pinglet.app.ui.screens.OnboardingScreen
import com.google.firebase.messaging.FirebaseMessaging

@Serializable private data object RootRoute
@Serializable private data object AuthGraph
@Serializable private data object MainGraph
@Serializable private data object OnboardingRoute
@Serializable private data object CreateAccountRoute
@Serializable private data object VerifyEmailRoute
@Serializable private data object ChooseUsernameRoute
@Serializable private data object ProfileSetupRoute
@Serializable private data object NotificationsRoute
@Serializable private data object LoginRoute
@Serializable private data object ForgotPasswordRoute
@Serializable private data object ResetCodeRoute
@Serializable private data object NewPasswordRoute
@Serializable private data object HomeRoute

object SessionRuntime {
    @Volatile
    var ready: Boolean = false
}

private data class AuthDependencies(
    val repository: AuthRepository,
    val tokenStore: TokenStore,
    val chatApi: ChatApi,
    val sessionManager: SessionManager,
    val notificationRepository: NotificationRepository
)

@Composable
fun AuthNavigation(
    modifier: Modifier = Modifier,
    launchUri: Uri? = null
) {
    val context = LocalContext.current
    val dependencies = remember(context) {
        val tokenStore = EncryptedTokenStore(context.applicationContext)
        val repository = ApiAuthRepository(tokenStore)
        AuthDependencies(
            repository = repository,
            tokenStore = tokenStore,
            chatApi = ChatApi(tokenStore),
            sessionManager = SessionManager(context.applicationContext, tokenStore, repository),
            notificationRepository = NotificationRepository(context.applicationContext, tokenStore)
        )
    }
    val viewModel: AuthViewModel = viewModel(
        factory = remember(dependencies) { AuthViewModelFactory(dependencies) }
    )
    val state by viewModel.state.collectAsState()
    val navController = rememberNavController()
    val snackbarHost = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    val onSlideLogin: () -> Unit = {
        scope.launch {
            try {
                dependencies.sessionManager.markOnboardingSeen()
                navController.navigateAuth(AuthRoute.Login) {
                    popUpTo<OnboardingRoute> { inclusive = true }
                    launchSingleTop = true
                }
            } catch (_: IOException) {
                snackbarHost.showSnackbar("Could not save your onboarding choice. Please try again.")
            }
        }
    }
    val onSlideGetStarted: () -> Unit = {
        scope.launch {
            try {
                dependencies.sessionManager.markOnboardingSeen()
                navController.navigateAuth(AuthRoute.CreateAccount) {
                    popUpTo<OnboardingRoute> { inclusive = true }
                    launchSingleTop = true
                }
            } catch (_: IOException) {
                snackbarHost.showSnackbar("Could not save your onboarding choice. Please try again.")
            }
        }
    }
    val photoPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri -> viewModel.updateAvatar(uri?.toString()) }
    val notificationPermission = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { viewModel.finishNotifications() }

    LaunchedEffect(viewModel, navController) {
        viewModel.events.collect { event ->
            when (event) {
                is AuthEvent.Navigate -> navController.navigateAuth(event.route)
                is AuthEvent.Message -> snackbarHost.showSnackbar(event.text)
            }
        }
    }

    Scaffold(
        modifier = modifier,
        snackbarHost = { SnackbarHost(snackbarHost) },
        containerColor = MaterialTheme.colorScheme.background
    ) { padding ->
        Surface(color = MaterialTheme.colorScheme.background) {
            NavHost(
                navController = navController,
                startDestination = RootRoute,
                modifier = Modifier.padding(padding).consumeWindowInsets(padding)
            ) {
                composable<RootRoute> {
                    LaunchedEffect(launchUri) {
                        val inviteUsername = launchUri?.inviteUsername()
                        if (inviteUsername != null) {
                            dependencies.sessionManager.savePendingInvite(inviteUsername)
                        }
                        val firstState = try {
                            dependencies.sessionManager.checkSession()
                        } catch (error: Exception) {
                            SessionState.Unauthenticated(false, "Unable to check your session. Please sign in.")
                        }
                        if (firstState is SessionState.NeedsEmailVerification) {
                            viewModel.updateEmail(firstState.email)
                        }
                        viewModel.showLoginBanner((firstState as? SessionState.Unauthenticated)?.banner)
                        val initialRoute = firstState.toAuthRoute()
                        if (initialRoute == AuthRoute.Home) {
                            navController.navigate(HomeRoute) {
                                popUpTo<RootRoute> { inclusive = true }
                                launchSingleTop = true
                            }
                        } else {
                            navController.navigateAuth(initialRoute) {
                                popUpTo<RootRoute> { inclusive = true }
                                launchSingleTop = true
                            }
                        }
                        SessionRuntime.ready = true
                    }
                }
                navigation<AuthGraph>(startDestination = OnboardingRoute) {
                    composable<OnboardingRoute> {
                        OnboardingScreen(
                            onGetStarted = onSlideGetStarted,
                            onLogin = onSlideLogin
                        )
                    }
                    composable<CreateAccountRoute> {
                        CreateAccountScreen(
                            state = state,
                            onBack = { viewModel.navigate(AuthRoute.Login) },
                            onPreviousStep = viewModel::previousSignUpStep,
                            onNextStep = viewModel::nextSignUpStep,
                            onFirstNameChange = viewModel::updateFirstName,
                            onLastNameChange = viewModel::updateLastName,
                            onAgeChange = viewModel::updateAge,
                            onEmailChange = viewModel::updateEmail,
                            onPasswordChange = viewModel::updatePassword,
                            onPasswordFocus = viewModel::passwordFocused,
                            onTogglePassword = viewModel::togglePassword,
                            onSubmit = viewModel::submitSignUp,
                            onLogin = { viewModel.navigate(AuthRoute.Login) }
                        )
                    }
                    composable<VerifyEmailRoute> {
                        VerifyEmailScreen(
                            state = state,
                            onBack = { viewModel.navigate(AuthRoute.CreateAccount) },
                            onCodeChange = viewModel::updateCode,
                            onComplete = { viewModel.submitVerification() },
                            onResend = viewModel::resendCode,
                            onChangeEmail = viewModel::changeEmail
                        )
                    }
                    composable<ChooseUsernameRoute> {
                        ChooseUsernameScreen(
                            state = state,
                            onBack = { viewModel.navigate(AuthRoute.VerifyEmail) },
                            onUsernameChange = viewModel::updateUsername,
                            onFocusChanged = viewModel::usernameFocusChanged,
                            onSubmit = viewModel::submitUsername
                        )
                    }
                    composable<ProfileSetupRoute> {
                        ProfileSetupScreen(
                            state = state,
                            onBack = { viewModel.navigate(AuthRoute.ChooseUsername) },
                            onNameChange = viewModel::updateDisplayName,
                            onPickPhoto = {
                                photoPicker.launch(
                                    PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                )
                            },
                            onContinue = { viewModel.submitProfile() },
                            onSkipPhoto = { viewModel.submitProfile(skipPhoto = true) }
                        )
                    }
                    composable<NotificationsRoute> {
                        NotificationsScreen(
                            onEnable = {
                                if (Build.VERSION.SDK_INT >= 33) {
                                    notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
                                } else {
                                    viewModel.finishNotifications()
                                }
                            },
                            onNotNow = viewModel::finishNotifications
                        )
                    }
                    composable<LoginRoute> {
                        LoginScreen(
                            state = state,
                            banner = state.banner,
                            onIdentifierChange = viewModel::updateIdentifier,
                            onPasswordChange = viewModel::updatePassword,
                            onPasswordFocus = viewModel::passwordFocused,
                            onTogglePassword = viewModel::togglePassword,
                            onLogin = viewModel::submitLogin,
                            onForgotPassword = { viewModel.navigate(AuthRoute.ForgotPassword) },
                            onCreateAccount = { viewModel.navigate(AuthRoute.CreateAccount) }
                        )
                    }
                    composable<ForgotPasswordRoute> {
                        ForgotPasswordScreen(
                            state = state,
                            onBack = { viewModel.navigate(AuthRoute.Login) },
                            onEmailChange = viewModel::updateEmail,
                            onSubmit = viewModel::requestReset
                        )
                    }
                    composable<ResetCodeRoute> {
                        ResetCodeScreen(
                            state = state,
                            onBack = { viewModel.navigate(AuthRoute.ForgotPassword) },
                            onCodeChange = viewModel::updateCode,
                            onComplete = { viewModel.submitResetCode() },
                            onResend = viewModel::resendCode
                        )
                    }
                    composable<NewPasswordRoute> {
                        NewPasswordScreen(
                            state = state,
                            onBack = { viewModel.navigate(AuthRoute.ResetCode) },
                            onPasswordChange = viewModel::updatePassword,
                            onConfirmChange = viewModel::updateConfirmPassword,
                            onTogglePassword = viewModel::togglePassword,
                            onToggleConfirm = viewModel::toggleConfirmPassword,
                            onPasswordFocus = viewModel::passwordFocused,
                            onSave = viewModel::saveNewPassword
                        )
                    }
                }
                navigation<MainGraph>(startDestination = HomeRoute) {
                    composable<HomeRoute> {
                        var invite by remember { mutableStateOf<String?>(null) }
                        var profile by remember { mutableStateOf<SessionProfile?>(null) }
                        var fcmRegistered by remember { mutableStateOf(false) }
                        LaunchedEffect(Unit) {
                            invite = dependencies.sessionManager.consumePendingInvite()
                            profile = dependencies.sessionManager.readProfile()
                        }
                        LaunchedEffect(dependencies.tokenStore) {
                            if (!fcmRegistered) {
                                fcmRegistered = true
                                try {
                                    val token = context.fcmToken
                                        ?: getFcmToken()
                                    dependencies.notificationRepository.registerDevice(token, "android")
                                } catch (_: Exception) {
                                    // FCM registration failures are non-fatal
                                }
                            }
                        }
                        PingletApp(
                            pendingInvite = invite,
                            username = profile?.username,
                            displayName = profile?.displayName,
                            email = profile?.email,
                            chatApi = dependencies.chatApi
                        )
                    }
                }
            }
        }
    }
}

private class AuthViewModelFactory(
    private val dependencies: AuthDependencies
) : ViewModelProvider.Factory {
    @Suppress("UNCHECKED_CAST")
    override fun <T : ViewModel> create(modelClass: Class<T>): T {
        require(modelClass.isAssignableFrom(AuthViewModel::class.java))
        return AuthViewModel(dependencies.repository, dependencies.sessionManager) as T
    }
}

private fun NavHostController.navigateAuth(
    route: AuthRoute,
    builder: NavOptionsBuilder.() -> Unit = {}
) {
    val destination = when (route) {
        AuthRoute.Onboarding -> OnboardingRoute
        AuthRoute.CreateAccount -> CreateAccountRoute
        AuthRoute.VerifyEmail -> VerifyEmailRoute
        AuthRoute.ChooseUsername -> ChooseUsernameRoute
        AuthRoute.ProfileSetup -> ProfileSetupRoute
        AuthRoute.Notifications -> NotificationsRoute
        AuthRoute.Login -> LoginRoute
        AuthRoute.ForgotPassword -> ForgotPasswordRoute
        AuthRoute.ResetCode -> ResetCodeRoute
        AuthRoute.NewPassword -> NewPasswordRoute
        AuthRoute.Home -> HomeRoute
    }
    navigate(destination) {
        launchSingleTop = true
        if (route == AuthRoute.Home) {
            popUpTo<AuthGraph> { inclusive = true }
        }
        builder()
    }
}

private fun SessionState.toAuthRoute(): AuthRoute = when (this) {
    SessionState.Loading -> AuthRoute.Login
    SessionState.NeedsOnboarding -> AuthRoute.Onboarding
    is SessionState.Unauthenticated -> AuthRoute.Login
    is SessionState.NeedsEmailVerification -> AuthRoute.VerifyEmail
    SessionState.NeedsUsername -> AuthRoute.ChooseUsername
    SessionState.NeedsProfile -> AuthRoute.ProfileSetup
    SessionState.NeedsNotificationPrompt -> AuthRoute.Notifications
    SessionState.Authenticated -> AuthRoute.Home
}

private fun Uri.inviteUsername(): String? {
    if (host != "pinglet.live") return null
    return pathSegments.firstOrNull()?.takeIf { it.isNotBlank() }
}

private suspend fun getFcmToken(): String = withContext(Dispatchers.IO) {
    val deferred = CompletableDeferred<String>()
    FirebaseMessaging.getInstance().token.addOnSuccessListener { deferred.complete(it) }
        .addOnFailureListener { deferred.completeExceptionally(it) }
    deferred.await()
}
