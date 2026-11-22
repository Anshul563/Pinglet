package live.pinglet.app.ui.components

import android.database.ContentObserver
import android.graphics.Paint
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.View
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.findViewTreeLifecycleOwner
import kotlinx.coroutines.delay
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin
import kotlin.random.Random

enum class PingState {
    Idle,
    Happy,
    Typing,
    Sleeping,
    Wave,
    Shy
}

private val PingBody = Color(0xFFA828F5)
private val PingBelly = Color(0xFFC77DFF)
private val PingDark = Color(0xFF1B1030)
private val PingYellow = Color(0xFFFFD84D)
private val PingCheek = Color(0x66FFD84D)
private val PingWhite = Color.White
private const val ShowPingOutline = false

@Composable
fun PingMascot(
    state: PingState,
    modifier: Modifier = Modifier,
    size: Dp = 160.dp
) {
    val context = LocalContext.current
    val view = LocalView.current
    var lifecycleOwner by remember(view) {
        mutableStateOf(view.findViewTreeLifecycleOwner())
    }
    var lifecycleStarted by remember(lifecycleOwner, view) {
        mutableStateOf(
            lifecycleOwner?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.STARTED) ?: true
        )
    }

    DisposableEffect(lifecycleOwner, view) {
        fun updateVisibility() {
            lifecycleStarted = lifecycleOwner?.lifecycle
                ?.currentState
                ?.isAtLeast(Lifecycle.State.STARTED)
                ?: view.isAttachedToWindow
        }

        val observer = LifecycleEventObserver { _, _ -> updateVisibility() }
        lifecycleOwner?.lifecycle?.addObserver(observer)
        val attachListener = object : View.OnAttachStateChangeListener {
            override fun onViewAttachedToWindow(view: View) {
                lifecycleOwner = view.findViewTreeLifecycleOwner()
                updateVisibility()
            }

            override fun onViewDetachedFromWindow(view: View) = updateVisibility()
        }
        view.addOnAttachStateChangeListener(attachListener)
        updateVisibility()

        onDispose {
            lifecycleOwner?.lifecycle?.removeObserver(observer)
            view.removeOnAttachStateChangeListener(attachListener)
        }
    }

    var systemAnimationsEnabled by remember(context) {
        mutableStateOf(readSystemAnimationsEnabled(context))
    }
    DisposableEffect(context) {
        val observer = object : ContentObserver(Handler(Looper.getMainLooper())) {
            override fun onChange(selfChange: Boolean) {
                systemAnimationsEnabled = readSystemAnimationsEnabled(context)
            }
        }
        val resolver = context.contentResolver
        val settingUri = Settings.Global.getUriFor(Settings.Global.ANIMATOR_DURATION_SCALE)
        resolver.registerContentObserver(settingUri, false, observer)

        onDispose { resolver.unregisterContentObserver(observer) }
    }

    val motionEnabled = lifecycleStarted && systemAnimationsEnabled
    val visualState = remember { mutableStateOf(state) }
    val bounce = remember { Animatable(0f) }
    LaunchedEffect(state, motionEnabled) {
        visualState.value = state
        bounce.snapTo(0f)
        if (state == PingState.Happy && motionEnabled) {
            bounce.animateTo(
                targetValue = 1f,
                animationSpec = spring(dampingRatio = 0.48f, stiffness = 320f)
            )
            bounce.animateTo(
                targetValue = 0f,
                animationSpec = spring(dampingRatio = 0.58f, stiffness = 360f)
            )
            visualState.value = PingState.Idle
        }
    }

    val currentState = visualState.value
    val blink = remember { Animatable(0f) }
    LaunchedEffect(currentState, motionEnabled) {
        if (motionEnabled && currentState == PingState.Idle) {
            while (true) {
                delay(Random.nextLong(3_000L, 6_001L))
                blink.animateTo(1f, animationSpec = tween(85))
                blink.animateTo(0f, animationSpec = tween(115))
            }
        } else {
            blink.snapTo(0f)
        }
    }

    val phase: State<Float>
    val breathing: State<Float>
    if (motionEnabled) {
        val transition = rememberInfiniteTransition(label = "Ping mascot motion")
        phase = transition.animateFloat(
            initialValue = 0f,
            targetValue = (2f * Math.PI).toFloat(),
            animationSpec = infiniteRepeatable(
                animation = tween(2_400, easing = FastOutSlowInEasing)
            ),
            label = "Ping motion phase"
        )
        breathing = transition.animateFloat(
            initialValue = 1f,
            targetValue = if (currentState == PingState.Sleeping) 1.025f else 1.04f,
            animationSpec = infiniteRepeatable(
                animation = tween(
                    durationMillis = if (currentState == PingState.Sleeping) 3_600 else 1_800,
                    easing = FastOutSlowInEasing
                ),
                repeatMode = androidx.compose.animation.core.RepeatMode.Reverse
            ),
            label = "Ping breathing"
        )
    } else {
        phase = rememberUpdatedState(0f)
        breathing = rememberUpdatedState(1f)
    }

    val animationSpec = if (motionEnabled) {
        spring<Float>(dampingRatio = 0.72f, stiffness = 420f)
    } else {
        snap()
    }
    val eyeClosure = animateFloatAsState(
        targetValue = when (currentState) {
            PingState.Happy -> 0.78f
            PingState.Sleeping -> 1f
            else -> 0f
        },
        animationSpec = animationSpec,
        label = "Ping eye shape"
    )
    val smile = animateFloatAsState(
        targetValue = when (currentState) {
            PingState.Happy, PingState.Wave -> 1f
            PingState.Sleeping -> 0.08f
            else -> 0.28f
        },
        animationSpec = animationSpec,
        label = "Ping smile"
    )
    val antennaRestAngle = animateFloatAsState(
        targetValue = if (currentState == PingState.Sleeping) 0.9f else 0f,
        animationSpec = animationSpec,
        label = "Ping antenna angle"
    )
    val gazeX = animateFloatAsState(
        targetValue = if (currentState == PingState.Typing) 0.42f else 0f,
        animationSpec = animationSpec,
        label = "Ping eye direction"
    )
    val gazeY = animateFloatAsState(
        targetValue = if (currentState == PingState.Typing) 0.18f else 0f,
        animationSpec = animationSpec,
        label = "Ping eye direction vertical"
    )
    val waveTilt = animateFloatAsState(
        targetValue = if (currentState == PingState.Wave) 1f else 0f,
        animationSpec = animationSpec,
        label = "Ping wave tilt"
    )

    val antennaPath = remember { Path() }
    val mouthPath = remember { Path() }
    val bodyPath = remember { Path() }
    val bodyHighlightPath = remember { Path() }
    val bellyBrush = remember {
        Brush.verticalGradient(
            listOf(
                Color(0xFFE2BDFF),
                PingBelly,
                Color(0xFFB954F0)
            )
        )
    }
    val bodyBrush = remember {
        Brush.verticalGradient(
            listOf(
                Color(0xFFBD50FF),
                PingBody,
                Color(0xFF8D1DCE)
            )
        )
    }
    val bodyGlowBrush = remember {
        Brush.radialGradient(
            colors = listOf(Color.White.copy(alpha = 0.2f), Color.Transparent)
        )
    }
    val cheekBrush = remember {
        Brush.verticalGradient(
            listOf(Color(0x99FFF0A0), PingCheek, Color(0x33F5A92A))
        )
    }
    val antennaBallBrush = remember {
        Brush.radialGradient(
            colors = listOf(Color(0xFFFFF1A8), PingYellow, Color(0xFFF2AE27))
        )
    }
    val density = androidx.compose.ui.platform.LocalDensity.current
    val lineWidth = with(density) { (size * 0.014f).toPx() }
    val featureStroke = remember(lineWidth) {
        Stroke(width = lineWidth, cap = StrokeCap.Round)
    }
    val outlineStroke = remember(lineWidth) {
        Stroke(width = lineWidth * 0.65f)
    }
    val highlightStroke = remember(lineWidth) {
        Stroke(width = lineWidth * 0.7f, cap = StrokeCap.Round)
    }
    val zPaint = remember {
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.rgb(27, 16, 48)
            textAlign = Paint.Align.CENTER
        }
    }

    Canvas(
        modifier = modifier
            .size(size)
            .semantics {
                contentDescription = "Ping mascot, ${state.name.lowercase()}"
            }
    ) {
        val width = this.size.width
        val height = this.size.height
        val side = minOf(width, height)
        val phaseValue = phase.value
        val waveMotion = if (motionEnabled && currentState == PingState.Wave) {
            sin(phaseValue) * 0.07f * waveTilt.value
        } else {
            0f
        }
        val idleSway = if (motionEnabled && currentState == PingState.Idle) {
            sin(phaseValue) * 0.035f
        } else {
            0f
        }
        val antennaWiggle = when (currentState) {
            PingState.Happy -> sin(phaseValue * 2f) * 0.27f
            PingState.Wave -> sin(phaseValue * 1.5f) * 0.25f
            PingState.Idle -> sin(phaseValue) * 0.035f
            else -> 0f
        }
        val typingPulse = if (motionEnabled && currentState == PingState.Typing) {
            1f + (sin(phaseValue * 2f) + 1f) * 0.08f
        } else {
            1f
        }
        val scale = breathing.value
        val lift = if (motionEnabled) bounce.value * side * 0.09f else 0f

        withTransform({
            translate(top = -lift)
            scale(scaleX = scale, scaleY = scale, pivot = center)
            rotate(degrees = waveMotion * (180f / Math.PI.toFloat()), pivot = center)
        }) {
            drawAntenna(
                path = antennaPath,
                angle = antennaRestAngle.value + antennaWiggle,
                ballScale = typingPulse,
                stroke = featureStroke,
                ballBrush = antennaBallBrush,
                side = side
            )
            drawBody(bodyPath, bodyBrush, outlineStroke)
            drawBodyHighlight(bodyHighlightPath, bodyGlowBrush, highlightStroke)
            drawBelly(bellyBrush)
            drawCheeks(cheekBrush)
            drawEyes(
                closure = if (currentState == PingState.Shy) 1f
                    else max(eyeClosure.value, blink.value),
                gazeX = gazeX.value,
                gazeY = gazeY.value,
                sleeping = currentState == PingState.Sleeping,
                stroke = featureStroke,
                side = side
            )
            drawMouth(
                path = mouthPath,
                smile = smile.value,
                stroke = featureStroke,
                side = side
            )
            when (currentState) {
                PingState.Typing -> drawTypingDots(phaseValue, side)
                PingState.Sleeping -> drawSleepZs(phaseValue, zPaint, side)
                PingState.Shy -> drawShyHands(side)
                else -> Unit
            }
        }
    }
}

private fun DrawScope.drawShyHands(side: Float) {
    val handRadius = side * 0.095f
    val centerY = size.height * 0.46f
    drawCircle(
        color = PingBelly,
        radius = handRadius,
        center = Offset(size.width * 0.39f, centerY)
    )
    drawCircle(
        color = PingBelly,
        radius = handRadius,
        center = Offset(size.width * 0.61f, centerY)
    )
}

private fun readSystemAnimationsEnabled(context: android.content.Context): Boolean =
    Settings.Global.getFloat(
        context.contentResolver,
        Settings.Global.ANIMATOR_DURATION_SCALE,
        1f
    ) != 0f

private fun DrawScope.drawBody(path: Path, brush: Brush, outline: Stroke) {
    val width = size.width
    val height = size.height
    path.reset()
    path.moveTo(width * 0.5f, height * 0.235f)
    path.cubicTo(
        width * 0.72f, height * 0.225f,
        width * 0.885f, height * 0.37f,
        width * 0.895f, height * 0.57f
    )
    path.cubicTo(
        width * 0.91f, height * 0.78f,
        width * 0.75f, height * 0.895f,
        width * 0.5f, height * 0.895f
    )
    path.cubicTo(
        width * 0.25f, height * 0.895f,
        width * 0.09f, height * 0.78f,
        width * 0.105f, height * 0.57f
    )
    path.cubicTo(
        width * 0.115f, height * 0.37f,
        width * 0.28f, height * 0.225f,
        width * 0.5f, height * 0.235f
    )
    path.close()
    drawPath(path, brush)
    if (ShowPingOutline) {
        drawPath(
            path = path,
            color = PingDark,
            style = outline
        )
    }
}

private fun DrawScope.drawBodyHighlight(
    path: Path,
    brush: Brush,
    stroke: Stroke
) {
    path.reset()
    path.moveTo(size.width * 0.2f, size.height * 0.51f)
    path.cubicTo(
        size.width * 0.2f, size.height * 0.37f,
        size.width * 0.34f, size.height * 0.29f,
        size.width * 0.45f, size.height * 0.3f
    )
    path.cubicTo(
        size.width * 0.36f, size.height * 0.34f,
        size.width * 0.29f, size.height * 0.4f,
        size.width * 0.27f, size.height * 0.5f
    )
    path.close()
    drawPath(path, brush)

    path.reset()
    path.moveTo(size.width * 0.17f, size.height * 0.59f)
    path.cubicTo(
        size.width * 0.19f, size.height * 0.76f,
        size.width * 0.32f, size.height * 0.84f,
        size.width * 0.43f, size.height * 0.84f
    )
    drawPath(
        path = path,
        color = Color.White.copy(alpha = 0.12f),
        style = stroke
    )
}

private fun DrawScope.drawBelly(brush: Brush) {
    drawOval(
        brush = brush,
        topLeft = androidx.compose.ui.geometry.Offset(size.width * 0.31f, size.height * 0.57f),
        size = androidx.compose.ui.geometry.Size(size.width * 0.38f, size.height * 0.24f)
    )
}

private fun DrawScope.drawAntenna(
    path: Path,
    angle: Float,
    ballScale: Float,
    stroke: Stroke,
    ballBrush: Brush,
    side: Float
) {
    val width = size.width
    val height = size.height
    val tipX = width * (0.5f + sin(angle) * 0.16f)
    val tipY = height * (0.055f + (1f - cos(angle)) * 0.075f)
    path.reset()
    path.moveTo(width * 0.5f, height * 0.27f)
    path.cubicTo(
        width * 0.49f, height * 0.17f,
        tipX - width * 0.035f, tipY + height * 0.12f,
        tipX, tipY
    )
    drawPath(path, PingBody, style = stroke)
    drawCircle(
        brush = ballBrush,
        radius = side * 0.039f * ballScale,
        center = Offset(tipX, tipY)
    )
    drawCircle(
        color = Color.White.copy(alpha = 0.7f),
        radius = side * 0.009f * ballScale,
        center = Offset(tipX - side * 0.012f, tipY - side * 0.013f)
    )
}

private fun DrawScope.drawEyes(
    closure: Float,
    gazeX: Float,
    gazeY: Float,
    sleeping: Boolean,
    stroke: Stroke,
    side: Float
) {
    val width = size.width
    val height = size.height
    val eyeY = height * 0.445f
    val eyeOffsetX = width * 0.125f
    val eyeRadius = side * 0.055f
    val openAmount = (1f - closure).coerceIn(0f, 1f)
    val pupilAlpha = (1f - closure * 1.35f).coerceIn(0f, 1f)
    val pupilOffsetX = gazeX * eyeRadius * 0.34f
    val pupilOffsetY = gazeY * eyeRadius * 0.3f

    drawEye(
        centerX = width * 0.5f - eyeOffsetX,
        centerY = eyeY,
        radius = eyeRadius,
        openAmount = openAmount,
        pupilAlpha = pupilAlpha,
        pupilOffsetX = pupilOffsetX,
        pupilOffsetY = pupilOffsetY,
        sleeping = sleeping,
        stroke = stroke
    )
    drawEye(
        centerX = width * 0.5f + eyeOffsetX,
        centerY = eyeY,
        radius = eyeRadius,
        openAmount = openAmount,
        pupilAlpha = pupilAlpha,
        pupilOffsetX = pupilOffsetX,
        pupilOffsetY = pupilOffsetY,
        sleeping = sleeping,
        stroke = stroke
    )
}

private fun DrawScope.drawEye(
    centerX: Float,
    centerY: Float,
    radius: Float,
    openAmount: Float,
    pupilAlpha: Float,
    pupilOffsetX: Float,
    pupilOffsetY: Float,
    sleeping: Boolean,
    stroke: Stroke
) {
    val eyeHeight = radius * 2f * max(0.08f, openAmount)
    drawOval(
        color = PingWhite,
        topLeft = androidx.compose.ui.geometry.Offset(centerX - radius, centerY - eyeHeight / 2f),
        size = androidx.compose.ui.geometry.Size(radius * 2f, eyeHeight),
        alpha = openAmount
    )
    drawCircle(
        color = PingDark,
        radius = radius * 0.48f,
        center = androidx.compose.ui.geometry.Offset(
            centerX + pupilOffsetX,
            centerY + pupilOffsetY
        ),
        alpha = pupilAlpha
    )
    drawCircle(
        color = PingWhite,
        radius = radius * 0.14f,
        center = androidx.compose.ui.geometry.Offset(
            centerX + pupilOffsetX - radius * 0.14f,
            centerY + pupilOffsetY - radius * 0.18f
        ),
        alpha = pupilAlpha
    )
    drawCircle(
        color = PingWhite.copy(alpha = 0.82f),
        radius = radius * 0.07f,
        center = androidx.compose.ui.geometry.Offset(
            centerX + pupilOffsetX + radius * 0.2f,
            centerY + pupilOffsetY + radius * 0.12f
        ),
        alpha = pupilAlpha
    )
    val closedAmount = (1f - openAmount).coerceIn(0f, 1f)
    if (closedAmount > 0.12f) {
        drawArc(
            color = PingDark,
            startAngle = if (sleeping) 18f else 205f,
            sweepAngle = 150f,
            useCenter = false,
            topLeft = androidx.compose.ui.geometry.Offset(
                centerX - radius,
                centerY - radius * 0.46f
            ),
            size = androidx.compose.ui.geometry.Size(radius * 2f, radius * 0.92f),
            alpha = closedAmount,
            style = stroke
        )
    }
}

private fun DrawScope.drawMouth(path: Path, smile: Float, stroke: Stroke, side: Float) {
    val width = size.width
    val height = size.height
    val mouthWidth = width * (0.085f + 0.075f * smile)
    val centerX = width * 0.5f
    val startY = height * 0.605f
    val smileDepth = side * (0.008f + 0.065f * smile)
    path.reset()
    path.moveTo(centerX - mouthWidth, startY)
    path.cubicTo(
        centerX - mouthWidth * 0.4f, startY + smileDepth,
        centerX + mouthWidth * 0.4f, startY + smileDepth,
        centerX + mouthWidth, startY
    )
    drawPath(path, PingDark, style = stroke)
}

private fun DrawScope.drawCheeks(brush: Brush) {
    val cheekWidth = size.width * 0.09f
    val cheekHeight = size.height * 0.045f
    drawOval(
        brush = brush,
        topLeft = androidx.compose.ui.geometry.Offset(
            size.width * 0.235f,
            size.height * 0.545f
        ),
        size = androidx.compose.ui.geometry.Size(cheekWidth, cheekHeight)
    )
    drawOval(
        brush = brush,
        topLeft = androidx.compose.ui.geometry.Offset(
            size.width * 0.675f,
            size.height * 0.545f
        ),
        size = androidx.compose.ui.geometry.Size(cheekWidth, cheekHeight)
    )
}

private fun DrawScope.drawTypingDots(phase: Float, side: Float) {
    val baseX = size.width * 0.74f
    val baseY = size.height * 0.17f
    val radius = side * 0.018f
    for (index in 0..2) {
        val dotPhase = phase + index * 2.1f
        val lift = (sin(dotPhase) + 1f) * side * 0.012f
        val alpha = 0.45f + (sin(dotPhase) + 1f) * 0.25f
        drawCircle(
            color = PingDark,
            radius = radius,
            center = androidx.compose.ui.geometry.Offset(
                baseX + index * side * 0.055f,
                baseY - lift
            ),
            alpha = alpha
        )
    }
}

private fun DrawScope.drawSleepZs(phase: Float, paint: Paint, side: Float) {
    drawSleepZ(
        progress = phase / (2f * Math.PI.toFloat()),
        x = size.width * 0.73f,
        y = size.height * 0.31f,
        paint = paint,
        side = side,
        sizeFactor = 0.09f
    )
    val secondProgress = (phase / (2f * Math.PI.toFloat()) + 0.5f) % 1f
    drawSleepZ(
        progress = secondProgress,
        x = size.width * 0.84f,
        y = size.height * 0.24f,
        paint = paint,
        side = side,
        sizeFactor = 0.07f
    )
}

private fun DrawScope.drawSleepZ(
    progress: Float,
    x: Float,
    y: Float,
    paint: Paint,
    side: Float,
    sizeFactor: Float
) {
    paint.textSize = side * sizeFactor
    paint.alpha = ((1f - progress) * 220f).toInt().coerceIn(0, 255)
    drawIntoCanvas { canvas ->
        canvas.nativeCanvas.drawText(
            "z",
            x,
            y - progress * side * 0.12f,
            paint
        )
    }
}
