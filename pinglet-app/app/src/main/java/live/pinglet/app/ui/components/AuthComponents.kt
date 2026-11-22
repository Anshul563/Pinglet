package live.pinglet.app.ui.components

import android.database.ContentObserver
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import live.pinglet.app.R
import live.pinglet.app.auth.PasswordStrength

val ScreenHorizontalPadding = 24.dp
private val LocalAuthMotionEnabled = compositionLocalOf<Boolean?> { null }

@Composable
fun PrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    loading: Boolean = false,
    contentDescription: String? = null,
    trailingIcon: (@Composable () -> Unit)? = null,
    pill: Boolean = false
) {
    val motionEnabled = rememberAuthMotionEnabled()
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) .98f else 1f,
        animationSpec = tween(if (motionEnabled) 100 else 0),
        label = "auth button press scale"
    )
    Button(
        onClick = onClick,
        enabled = enabled && !loading,
        interactionSource = interactionSource,
        modifier = modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = 56.dp)
            .graphicsLayer { scaleX = scale; scaleY = scale }
            .then(if (contentDescription != null) Modifier.semantics {
                this.contentDescription = contentDescription
            } else Modifier),
        shape = if (pill) CircleShape else RoundedCornerShape(16.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = MaterialTheme.colorScheme.primary,
            contentColor = MaterialTheme.colorScheme.onPrimary
        )
    ) {
        if (loading) {
            androidx.compose.material3.CircularProgressIndicator(
                modifier = Modifier.size(22.dp),
                color = MaterialTheme.colorScheme.onPrimary,
                strokeWidth = 2.dp
            )
        } else {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center
            ) {
                Text(
                    text,
                    style = MaterialTheme.typography.labelLarge.copy(
                        fontSize = 16.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                )
                if (trailingIcon != null) {
                    Spacer(Modifier.width(10.dp))
                    trailingIcon()
                }
            }
        }
    }
}

@Composable
fun PingletTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    placeholder: String = "",
    isError: Boolean = false,
    errorText: String? = null,
    leading: (@Composable () -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    singleLine: Boolean = true,
    initiallyFocused: Boolean = false,
    onFocusChanged: (Boolean) -> Unit = {},
    keyboardActions: KeyboardActions = KeyboardActions.Default
) {
    var focused by remember(initiallyFocused) { mutableStateOf(initiallyFocused) }
    val motionEnabled = rememberAuthMotionEnabled()
    val borderColor by animateColorAsState(
        targetValue = when {
            isError -> MaterialTheme.colorScheme.error
            focused -> MaterialTheme.colorScheme.primary
            else -> MaterialTheme.colorScheme.outline.copy(alpha = .45f)
        },
        animationSpec = tween(if (motionEnabled) 180 else 0),
        label = "auth field border color"
    )
    val borderWidth by animateDpAsState(
        targetValue = if (focused && !isError) 2.dp else 1.dp,
        animationSpec = tween(if (motionEnabled) 180 else 0),
        label = "auth field border width"
    )
    Column(modifier = Modifier.fillMaxWidth()) {
        Text(
            label,
            modifier = Modifier.padding(start = 2.dp, bottom = 6.dp),
            color = MaterialTheme.colorScheme.onSurface,
            style = MaterialTheme.typography.labelMedium.copy(fontSize = 13.sp, fontWeight = FontWeight.Medium)
        )
        BasicTextField(
            value = value,
            onValueChange = onValueChange,
            modifier = modifier
                .fillMaxWidth()
                .onFocusChanged {
                    focused = it.isFocused
                    onFocusChanged(it.isFocused)
                }
                .semantics { this.contentDescription = label },
            singleLine = singleLine,
            textStyle = MaterialTheme.typography.bodyLarge.copy(color = MaterialTheme.colorScheme.onSurface),
            cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
            visualTransformation = visualTransformation,
            keyboardOptions = keyboardOptions,
            keyboardActions = keyboardActions,
            decorationBox = { innerTextField ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(56.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(MaterialTheme.colorScheme.surfaceVariant)
                        .border(borderWidth, borderColor, RoundedCornerShape(16.dp))
                        .padding(horizontal = 16.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    if (leading != null) {
                        Box(Modifier.size(24.dp), contentAlignment = Alignment.Center) { leading() }
                        Spacer(Modifier.width(12.dp))
                    }
                    Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                        if (value.isEmpty() && placeholder.isNotEmpty()) {
                            Text(
                                placeholder,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                style = MaterialTheme.typography.bodyLarge
                            )
                        }
                        innerTextField()
                    }
                    if (trailing != null) {
                        Spacer(Modifier.width(8.dp))
                        Box(Modifier.height(48.dp).widthIn(min = 48.dp), contentAlignment = Alignment.Center) { trailing() }
                    }
                }
            }
        )
        AnimatedVisibility(
            visible = !errorText.isNullOrBlank(),
            enter = if (motionEnabled) expandVertically() + fadeIn() else androidx.compose.animation.EnterTransition.None,
            exit = if (motionEnabled) shrinkVertically() + fadeOut() else androidx.compose.animation.ExitTransition.None
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(start = 4.dp, top = 6.dp),
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                AuthGlyphIcon(AuthGlyph.Error, "Error", MaterialTheme.colorScheme.error, 16.dp)
                Text(
                    text = errorText.orEmpty(),
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodySmall
                )
            }
        }
    }
}

enum class AuthGlyph { Lock, Info, Error }

@Composable
fun AuthGlyphIcon(glyph: AuthGlyph, description: String, tint: Color, iconSize: Dp = 22.dp) {
    androidx.compose.foundation.Canvas(
        Modifier.size(iconSize).semantics { contentDescription = description }
    ) {
        val canvasSize = this.size
        val stroke = androidx.compose.ui.graphics.drawscope.Stroke(
            width = canvasSize.minDimension * .09f,
            cap = androidx.compose.ui.graphics.StrokeCap.Round,
            join = androidx.compose.ui.graphics.StrokeJoin.Round
        )
        when (glyph) {
            AuthGlyph.Lock -> {
                drawArc(
                    tint, 180f, 180f, false,
                    topLeft = androidx.compose.ui.geometry.Offset(canvasSize.width * .27f, canvasSize.height * .08f),
                    size = androidx.compose.ui.geometry.Size(canvasSize.width * .46f, canvasSize.height * .5f),
                    style = stroke
                )
                drawRoundRect(
                    tint,
                    topLeft = androidx.compose.ui.geometry.Offset(canvasSize.width * .16f, canvasSize.height * .42f),
                    size = androidx.compose.ui.geometry.Size(canvasSize.width * .68f, canvasSize.height * .48f),
                    cornerRadius = androidx.compose.ui.geometry.CornerRadius(canvasSize.width * .1f),
                    style = stroke
                )
                drawCircle(tint, stroke.width * .55f, androidx.compose.ui.geometry.Offset(canvasSize.width * .5f, canvasSize.height * .63f))
                drawLine(
                    tint,
                    androidx.compose.ui.geometry.Offset(canvasSize.width * .5f, canvasSize.height * .66f),
                    androidx.compose.ui.geometry.Offset(canvasSize.width * .5f, canvasSize.height * .77f),
                    stroke.width,
                    cap = stroke.cap
                )
            }
            AuthGlyph.Info, AuthGlyph.Error -> {
                drawCircle(tint, radius = canvasSize.minDimension * .43f, style = stroke)
                val centerX = canvasSize.width * .5f
                if (glyph == AuthGlyph.Info) {
                    drawCircle(tint, stroke.width * .55f, androidx.compose.ui.geometry.Offset(centerX, canvasSize.height * .31f))
                    drawLine(
                        tint,
                        androidx.compose.ui.geometry.Offset(centerX, canvasSize.height * .44f),
                        androidx.compose.ui.geometry.Offset(centerX, canvasSize.height * .72f),
                        stroke.width,
                        cap = stroke.cap
                    )
                } else {
                    drawLine(
                        tint,
                        androidx.compose.ui.geometry.Offset(centerX, canvasSize.height * .27f),
                        androidx.compose.ui.geometry.Offset(centerX, canvasSize.height * .57f),
                        stroke.width,
                        cap = stroke.cap
                    )
                    drawCircle(tint, stroke.width * .55f, androidx.compose.ui.geometry.Offset(centerX, canvasSize.height * .73f))
                }
            }
        }
    }
}

@Composable
fun CodeInput(
    code: String,
    onCodeChange: (String) -> Unit,
    onComplete: (String) -> Unit,
    modifier: Modifier = Modifier,
    error: Boolean = false
) {
    var focused by remember { mutableStateOf(false) }
    LaunchedEffect(code) {
        if (code.length == 6) onComplete(code)
    }
    Box(modifier = modifier.fillMaxWidth()) {
        BasicTextField(
            value = code,
            onValueChange = { onCodeChange(it.filter(Char::isDigit).take(6)) },
            modifier = Modifier
                .matchParentSize()
                .onFocusChanged { focused = it.isFocused },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
            decorationBox = { innerTextField ->
                Box {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { focused = true },
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        repeat(6) { index ->
                            val digit = code.getOrNull(index)?.toString().orEmpty()
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .height(56.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(MaterialTheme.colorScheme.surfaceVariant)
                                    .border(
                                        BorderStroke(
                                            width = if (focused && index == code.length) 2.dp else 1.dp,
                                            color = if (error) MaterialTheme.colorScheme.error
                                            else if (focused && index == code.length) MaterialTheme.colorScheme.primary
                                            else MaterialTheme.colorScheme.outline.copy(alpha = .45f)
                                        ),
                                        RoundedCornerShape(12.dp)
                                    ),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(digit, style = MaterialTheme.typography.headlineSmall)
                            }
                        }
                    }
                    Box(Modifier.alpha(0f)) { innerTextField() }
                }
            }
        )
    }
}

@Composable
fun PasswordStrengthMeter(
    strength: PasswordStrength,
    hint: String,
    modifier: Modifier = Modifier
) {
    val segments = when (strength) {
        PasswordStrength.Weak -> 1
        PasswordStrength.Okay -> 2
        PasswordStrength.Strong -> 3
    }
    val color = when (strength) {
        PasswordStrength.Weak -> MaterialTheme.colorScheme.error
        PasswordStrength.Okay -> MaterialTheme.colorScheme.tertiary
        PasswordStrength.Strong -> MaterialTheme.colorScheme.primary
    }
    Column(modifier = modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            repeat(3) { index ->
                Spacer(
                    modifier = Modifier
                        .weight(1f)
                        .height(6.dp)
                        .clip(CircleShape)
                        .background(
                            if (index < segments) color
                            else MaterialTheme.colorScheme.outline.copy(alpha = .25f)
                        )
                )
            }
        }
        Text(
            hint,
            modifier = Modifier.padding(top = 6.dp),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall
        )
    }
}

@Composable
fun AuthBackButton(onClick: () -> Unit, modifier: Modifier = Modifier) {
    IconButton(onClick = onClick, modifier = modifier.size(48.dp)) {
        Surface(
            modifier = Modifier.size(40.dp),
            shape = CircleShape,
            color = MaterialTheme.colorScheme.surfaceVariant
        ) {
            Box(contentAlignment = Alignment.Center) {
                Icon(
                    painter = painterResource(R.drawable.ic_auth_arrow_left),
                    contentDescription = "Go back",
                    tint = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.size(20.dp)
                )
            }
        }
    }
}

@Composable
fun SignUpStepIndicator(step: Int, total: Int, modifier: Modifier = Modifier) {
    require(total > 0) { "Sign-up step total must be positive" }
    val currentStep = step.coerceIn(1, total)
    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(6.dp)
            .semantics { contentDescription = "Step $currentStep of $total" },
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        val motionEnabled = rememberAuthMotionEnabled()
        repeat(total) { index ->
            val fill by animateFloatAsState(
                targetValue = if (index < currentStep) 1f else 0f,
                animationSpec = tween(if (motionEnabled) 320 else 0),
                label = "sign-up step $index"
            )
            Box(
                Modifier.weight(1f).fillMaxSize()
                    .clip(CircleShape)
                    .background(MaterialTheme.colorScheme.onSurface.copy(alpha = .12f))
            ) {
                if (fill > 0f) {
                    Box(
                        Modifier.fillMaxSize().fillMaxWidth(fill)
                            .background(MaterialTheme.colorScheme.primary, CircleShape)
                    )
                }
            }
        }
    }
}

@Composable
fun AuthEntrance(delayMillis: Int = 0, content: @Composable () -> Unit) {
    val motionEnabled = rememberAuthMotionEnabled()
    val offsetPx = with(androidx.compose.ui.platform.LocalDensity.current) { 8.dp.roundToPx() }
    AnimatedVisibility(
        visible = true,
        enter = if (motionEnabled) {
            fadeIn(androidx.compose.animation.core.tween(180, delayMillis = delayMillis)) +
                androidx.compose.animation.slideInVertically(
                    androidx.compose.animation.core.tween(180, delayMillis = delayMillis)
                ) { offsetPx }
        } else androidx.compose.animation.EnterTransition.None
    ) { content() }
}

@Composable
fun rememberAuthMotionEnabled(): Boolean {
    LocalAuthMotionEnabled.current?.let { return it }
    val context = androidx.compose.ui.platform.LocalContext.current
    var enabled by remember(context) {
        mutableStateOf(
            Settings.Global.getFloat(
                context.contentResolver,
                Settings.Global.ANIMATOR_DURATION_SCALE,
                1f
            ) != 0f
        )
    }
    androidx.compose.runtime.DisposableEffect(context) {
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

@Composable
fun AuthMotionProvider(enabled: Boolean, content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalAuthMotionEnabled provides enabled, content = content)
}
