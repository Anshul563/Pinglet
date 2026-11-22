package live.pinglet.app.ui.screens

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.database.ContentObserver
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.PagerDefaults
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.text.style.TextAlign
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch
import live.pinglet.app.R
import live.pinglet.app.ui.components.PrimaryButton
import live.pinglet.app.ui.theme.PingletTheme

private const val INTRO_PAGE_COUNT = 3
private val OnboardingBackground = Color(0xFF0A0A0A)

enum class OnboardingBackAction { Previous, Exit }

fun onboardingBackAction(page: Int): OnboardingBackAction =
    if (page > 0) OnboardingBackAction.Previous else OnboardingBackAction.Exit

@Composable
fun OnboardingScreen(
    onGetStarted: () -> Unit,
    onLogin: () -> Unit,
    modifier: Modifier = Modifier,
    initialPage: Int = 0
) {
    val context = LocalContext.current
    val backDescription = stringResource(R.string.intro_back)
    val motionEnabled = rememberMotionEnabled(context)
    val pagerState = rememberPagerState(initialPage = initialPage, pageCount = { INTRO_PAGE_COUNT })
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    val settledPage = pagerState.settledPage
    val arrowNudge = remember { Animatable(0f) }
    var lastSettledPage by remember { mutableStateOf<Int?>(null) }

    LaunchedEffect(pagerState, motionEnabled) {
        snapshotFlow { pagerState.settledPage }
            .distinctUntilChanged()
            .collect { page ->
                if (lastSettledPage != null && page != lastSettledPage) {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    if (motionEnabled) {
                        arrowNudge.snapTo(4f)
                        arrowNudge.animateTo(0f, spring(dampingRatio = .5f, stiffness = 350f))
                    }
                }
                lastSettledPage = page
            }
    }

    BackHandler {
        when (onboardingBackAction(pagerState.currentPage)) {
            OnboardingBackAction.Previous -> scope.launch {
                if (motionEnabled) pagerState.animateScrollToPage(pagerState.currentPage - 1)
                else pagerState.scrollToPage(pagerState.currentPage - 1)
            }
            OnboardingBackAction.Exit -> context.findActivity()?.finish()
        }
    }

    val onboardingColors = MaterialTheme.colorScheme.copy(
        background = OnboardingBackground,
        onBackground = Color.White,
        surface = Color(0xFF1B1B1B),
        onSurface = Color.White,
        surfaceVariant = Color(0xFF1B1B1B),
        onSurfaceVariant = Color(0xFFCACACA)
    )
    val scrollState = rememberScrollState()
    val fontScale = LocalDensity.current.fontScale

    MaterialTheme(colorScheme = onboardingColors) {
        Box(
            modifier = modifier
                .fillMaxSize()
                .background(OnboardingBackground)
                .windowInsetsPadding(WindowInsets.safeDrawing)
                .padding(horizontal = 24.dp, vertical = 14.dp)
        ) {
        BoxWithConstraints(Modifier.fillMaxSize()) {
            val illustrationHeight = minOf(
                maxHeight * .55f,
                maxHeight - 168.dp - 150.dp * fontScale
            ).coerceIn(130.dp, 350.dp)
            val actionText = stringResource(
                if (settledPage == INTRO_PAGE_COUNT - 1) R.string.intro_get_started else R.string.intro_next
            )
            val actionDescription = stringResource(
                R.string.intro_action_accessibility,
                actionText,
                settledPage + 1,
                INTRO_PAGE_COUNT
            )
            val loginDescription = stringResource(R.string.intro_existing_account) +
                " " + stringResource(R.string.intro_log_in)

            Column(
                modifier = Modifier.fillMaxSize(),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    val backAlpha by androidx.compose.animation.core.animateFloatAsState(
                        targetValue = if (settledPage > 0) 1f else 0f,
                        animationSpec = if (motionEnabled) tween(220) else tween(0),
                        label = "onboarding back fade"
                    )
                    Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                        if (settledPage > 0) {
                            IconButton(
                                onClick = {
                                    scope.launch {
                                        if (motionEnabled) pagerState.animateScrollToPage(settledPage - 1)
                                        else pagerState.scrollToPage(settledPage - 1)
                                    }
                                },
                                modifier = Modifier.size(48.dp).alpha(backAlpha)
                                    .semantics { contentDescription = backDescription }
                            ) {
                                Surface(
                                    modifier = Modifier.size(40.dp),
                                    shape = CircleShape,
                                    color = MaterialTheme.colorScheme.surface
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(
                                            painter = painterResource(R.drawable.ic_auth_arrow_left),
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.onSurface,
                                            modifier = Modifier.size(18.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                    OnboardingProgress(
                        page = settledPage,
                        motionEnabled = motionEnabled,
                        modifier = Modifier.weight(1f)
                    )
                }
                Spacer(Modifier.height(12.dp))
                HorizontalPager(
                    state = pagerState,
                    modifier = Modifier.fillMaxWidth().height(illustrationHeight),
                    flingBehavior = PagerDefaults.flingBehavior(
                        state = pagerState,
                        snapAnimationSpec = if (motionEnabled) spring() else tween(durationMillis = 0)
                    )
                ) { page ->
                    val parallax = ((pagerState.currentPage - page) + pagerState.currentPageOffsetFraction)
                        .coerceIn(-1f, 1f)
                    val pingBounce = remember(page) { Animatable(1f) }
                    LaunchedEffect(settledPage, motionEnabled) {
                        if (settledPage == page && motionEnabled) {
                            pingBounce.snapTo(.92f)
                            pingBounce.animateTo(1f, spring(dampingRatio = .45f, stiffness = 420f))
                        } else {
                            pingBounce.snapTo(1f)
                        }
                    }
                    when (page) {
                        0 -> IntroIllustrationChat(
                            Modifier.fillMaxSize(),
                            parallax,
                            motionEnabled,
                            pingBounce.value
                        )
                        1 -> IntroIllustrationNotes(
                            Modifier.fillMaxSize(),
                            parallax,
                            motionEnabled,
                            pingBounce.value
                        )
                        else -> IntroIllustrationFriends(
                            Modifier.fillMaxSize(),
                            parallax,
                            motionEnabled
                        )
                    }
                }

                BoxWithConstraints(Modifier.weight(1f).fillMaxWidth()) {
                    val textBlockEstimate = 150.dp * fontScale
                    val topSpace = ((maxHeight - textBlockEstimate) / 2).coerceAtLeast(0.dp)
                    Column(
                        modifier = Modifier.fillMaxSize().verticalScroll(scrollState),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Spacer(Modifier.height(topSpace))
                        AnimatedVisibility(
                            visible = settledPage == pagerState.currentPage,
                            enter = if (motionEnabled) fadeIn(tween(220)) + slideInVertically(tween(220)) { it / 6 }
                            else EnterTransition.None
                        ) {
                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Text(
                                    text = stringResource(
                                        when (settledPage) {
                                            0 -> R.string.intro_chat_title
                                            1 -> R.string.intro_notes_title
                                            else -> R.string.intro_friends_title
                                        }
                                    ),
                                    modifier = Modifier.fillMaxWidth(),
                                    color = MaterialTheme.colorScheme.onBackground,
                                    style = MaterialTheme.typography.headlineMedium.copy(fontSize = 28.sp),
                                    textAlign = TextAlign.Center,
                                    maxLines = 2
                                )
                                Text(
                                    text = stringResource(
                                        when (settledPage) {
                                            0 -> R.string.intro_chat_subtitle
                                            1 -> R.string.intro_notes_subtitle
                                            else -> R.string.intro_friends_subtitle
                                        }
                                    ),
                                    modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    style = MaterialTheme.typography.bodyMedium.copy(fontSize = 15.sp),
                                    textAlign = TextAlign.Center,
                                    maxLines = 3
                                )
                            }
                        }
                    }
                }

                Spacer(Modifier.height(8.dp))
                PrimaryButton(
                    text = actionText,
                    onClick = {
                        if (settledPage == INTRO_PAGE_COUNT - 1) {
                            onGetStarted()
                        } else {
                            scope.launch {
                                if (motionEnabled) pagerState.animateScrollToPage(settledPage + 1)
                                else pagerState.scrollToPage(settledPage + 1)
                            }
                        }
                    },
                    contentDescription = actionDescription,
                    trailingIcon = {
                        ArrowRight(Modifier.graphicsLayer { translationX = arrowNudge.value })
                    },
                    pill = true
                )
                TextButton(
                    onClick = onLogin,
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
                        .semantics { contentDescription = loginDescription }
                ) {
                    Text(
                        buildAnnotatedString {
                            append(stringResource(R.string.intro_existing_account))
                            append(" ")
                            withStyle(SpanStyle(color = MaterialTheme.colorScheme.primary)) {
                                append(stringResource(R.string.intro_log_in))
                            }
                        },
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                        textAlign = TextAlign.Center
                    )
                }
            }

        }
    }
}
}

@Composable
fun OnboardingProgress(page: Int, motionEnabled: Boolean, modifier: Modifier = Modifier) {
    val progressDescription = stringResource(R.string.intro_page_progress, page + 1, INTRO_PAGE_COUNT)
    Row(
        modifier = modifier
            .height(48.dp)
            .semantics { contentDescription = progressDescription },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        repeat(INTRO_PAGE_COUNT) { segment ->
            val targetAlpha = when {
                segment < page -> .56f
                segment == page -> 1f
                else -> 0f
            }
            val segmentAlpha by androidx.compose.animation.core.animateFloatAsState(
                targetValue = targetAlpha,
                animationSpec = if (motionEnabled) tween(320) else tween(0),
                label = "onboarding progress segment $segment"
            )
            Box(
                Modifier.weight(1f).height(6.dp)
                    .background(MaterialTheme.colorScheme.onSurface.copy(alpha = .12f), CircleShape)
            ) {
                if (segment <= page) {
                    Box(
                        Modifier.fillMaxSize()
                            .background(MaterialTheme.colorScheme.primary.copy(alpha = segmentAlpha), CircleShape)
                    )
                }
            }
        }
    }
}

@Composable
private fun ArrowRight(modifier: Modifier = Modifier) {
    Canvas(modifier.size(20.dp)) {
        val path = Path().apply {
            moveTo(size.width * .15f, size.height * .5f)
            lineTo(size.width * .82f, size.height * .5f)
            moveTo(size.width * .56f, size.height * .22f)
            lineTo(size.width * .84f, size.height * .5f)
            lineTo(size.width * .56f, size.height * .78f)
        }
        drawPath(path, Color.White, style = Stroke(width = 2.dp.toPx(), cap = StrokeCap.Round))
    }
}

@Composable
private fun rememberMotionEnabled(context: Context): Boolean {
    var enabled by remember(context) {
        mutableStateOf(
            Settings.Global.getFloat(
                context.contentResolver,
                Settings.Global.ANIMATOR_DURATION_SCALE,
                1f
            ) != 0f
        )
    }
    DisposableEffect(context) {
        val observer = object : ContentObserver(Handler(Looper.getMainLooper())) {
            override fun onChange(selfChange: Boolean) {
                enabled = Settings.Global.getFloat(
                    context.contentResolver,
                    Settings.Global.ANIMATOR_DURATION_SCALE,
                    1f
                ) != 0f
            }
        }
        val uri = Settings.Global.getUriFor(Settings.Global.ANIMATOR_DURATION_SCALE)
        context.contentResolver.registerContentObserver(uri, false, observer)
        onDispose { context.contentResolver.unregisterContentObserver(observer) }
    }
    return enabled
}

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

@Preview(name = "Onboarding slide 1 - Light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun OnboardingSlideOneLightPreview() {
    PingletTheme(darkTheme = false) { OnboardingScreen({}, {}, initialPage = 0) }
}

@Preview(name = "Onboarding slide 1 - Dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun OnboardingSlideOneDarkPreview() {
    PingletTheme(darkTheme = true) { OnboardingScreen({}, {}, initialPage = 0) }
}

@Preview(name = "Onboarding slide 2 - Light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun OnboardingSlideTwoLightPreview() {
    PingletTheme(darkTheme = false) { OnboardingScreen({}, {}, initialPage = 1) }
}

@Preview(name = "Onboarding slide 2 - Dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun OnboardingSlideTwoDarkPreview() {
    PingletTheme(darkTheme = true) { OnboardingScreen({}, {}, initialPage = 1) }
}

@Preview(name = "Onboarding slide 3 - Light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun OnboardingSlideThreeLightPreview() {
    PingletTheme(darkTheme = false) { OnboardingScreen({}, {}, initialPage = 2) }
}

@Preview(name = "Onboarding slide 3 - Dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun OnboardingSlideThreeDarkPreview() {
    PingletTheme(darkTheme = true) { OnboardingScreen({}, {}, initialPage = 2) }
}

@Preview(name = "Onboarding small phone", showBackground = true, widthDp = 360, heightDp = 640)
@Composable
private fun OnboardingSmallPreview() {
    PingletTheme { OnboardingScreen({}, {}, initialPage = 0) }
}
