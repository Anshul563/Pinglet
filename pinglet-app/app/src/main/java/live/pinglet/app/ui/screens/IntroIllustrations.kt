package live.pinglet.app.ui.screens

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import live.pinglet.app.R
import live.pinglet.app.ui.components.PingMascot
import live.pinglet.app.ui.components.PingState

private val IntroViolet = Color(0xFFA828F5)
private val IntroLilac = Color(0xFFC77DFF)
private val IntroYellow = Color(0xFFFFD84D)
private val IntroCoral = Color(0xFFFF6B4A)
private val IntroMint = Color(0xFF2EC4A6)
private val IntroInk = Color(0xFF1B1030)

@Composable
private fun bob(phase: Int, enabled: Boolean, duration: Int = 2_500): Float {
    if (!enabled) return 0f
    val transition = rememberInfiniteTransition(label = "intro float $phase")
    val value by transition.animateFloat(
        initialValue = -1f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = duration, delayMillis = phase * 150),
            repeatMode = RepeatMode.Reverse
        ),
        label = "intro float"
    )
    return value
}

private fun Modifier.parallax(pageOffset: Float, factor: Float, enabled: Boolean) =
    graphicsLayer { translationX = if (enabled) pageOffset * size.width * factor else 0f }

@Composable
fun IntroIllustrationChat(
    modifier: Modifier = Modifier,
    pageOffset: Float = 0f,
    motionEnabled: Boolean = true,
    pingScale: Float = 1f
) {
    val illustrationDescription = stringResource(R.string.intro_chat_illustration_description)
    BoxWithConstraints(
        modifier.semantics {
            contentDescription = illustrationDescription
        }
    ) {
        val width = maxWidth
        val height = maxHeight
        val leftBob = bob(0, motionEnabled)
        val rightBob = bob(2, motionEnabled, 2_800)
        val topBob = bob(4, motionEnabled, 2_350)
        val bottomBob = bob(1, motionEnabled, 2_650)

        Sparkle(
            IntroYellow,
            Modifier.align(Alignment.TopStart).offset(x = width * .16f, y = height * .16f)
                .parallax(pageOffset, .32f, motionEnabled),
            motionEnabled,
            1
        )
        Sparkle(
            IntroLilac,
            Modifier.align(Alignment.TopEnd).offset(x = (-width * .17f), y = height * .09f)
                .parallax(pageOffset, .2f, motionEnabled),
            motionEnabled,
            3
        )
        Sparkle(
            IntroYellow,
            Modifier.align(Alignment.BottomEnd).offset(x = (-width * .15f), y = (-height * .2f))
                .parallax(pageOffset, .42f, motionEnabled),
            motionEnabled,
            5
        )
        Sparkle(
            IntroLilac,
            Modifier.align(Alignment.BottomStart).offset(x = width * .13f, y = (-height * .12f))
                .parallax(pageOffset, .28f, motionEnabled),
            motionEnabled,
            2
        )

        Avatar("M", IntroLilac, Modifier.align(Alignment.TopStart)
            .offset(x = width * .14f, y = height * .29f + 6.dp * leftBob)
            .parallax(pageOffset, .45f, motionEnabled))
        Avatar("J", IntroCoral, Modifier.align(Alignment.TopEnd)
            .offset(x = (-width * .13f), y = height * .31f + 5.dp * rightBob)
            .parallax(pageOffset, .25f, motionEnabled))
        Avatar("A", IntroMint, Modifier.align(Alignment.BottomStart)
            .offset(x = width * .2f, y = (-height * .29f) + 4.dp * topBob)
            .parallax(pageOffset, .3f, motionEnabled))
        Avatar("R", IntroYellow, Modifier.align(Alignment.BottomEnd)
            .offset(x = (-width * .2f), y = (-height * .27f) + 5.dp * bottomBob)
            .parallax(pageOffset, .5f, motionEnabled))

        ChatChip(
            text = stringResource(R.string.intro_chat_bubble_hey),
            modifier = Modifier.align(Alignment.CenterStart)
                .offset(x = width * .1f, y = (-height * .18f) + 4.dp * leftBob)
                .parallax(pageOffset, .5f, motionEnabled)
        )
        ChatChip(
            text = stringResource(R.string.intro_chat_bubble_meet),
            modifier = Modifier.align(Alignment.CenterEnd)
                .offset(x = (-width * .07f), y = height * .13f + 5.dp * rightBob)
                .parallax(pageOffset, .3f, motionEnabled)
        )

        PingMascot(
            state = PingState.Wave,
            modifier = Modifier.align(Alignment.Center)
                .graphicsLayer { scaleX = pingScale; scaleY = pingScale }
                .parallax(pageOffset, .18f, motionEnabled),
            size = (width * .34f).coerceIn(112.dp, 150.dp)
        )

        Surface(
            modifier = Modifier.align(Alignment.BottomCenter)
                .offset(y = (-height * .03f) + 3.dp * bottomBob)
                .parallax(pageOffset, .4f, motionEnabled),
            shape = CircleShape,
            color = MaterialTheme.colorScheme.surface,
            shadowElevation = 5.dp
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                CheckBadge()
                Text(
                    stringResource(R.string.intro_chat_pill),
                    color = MaterialTheme.colorScheme.onSurface,
                    style = MaterialTheme.typography.labelMedium
                )
            }
        }
    }
}

@Composable
fun IntroIllustrationNotes(
    modifier: Modifier = Modifier,
    pageOffset: Float = 0f,
    motionEnabled: Boolean = true,
    pingScale: Float = 1f
) {
    val illustrationDescription = stringResource(R.string.intro_notes_illustration_description)
    BoxWithConstraints(
        modifier.semantics {
            contentDescription = illustrationDescription
        }
    ) {
        val width = maxWidth
        val height = maxHeight
        val floatA = bob(1, motionEnabled, 2_700)
        val floatB = bob(3, motionEnabled, 2_400)
        val floatC = bob(0, motionEnabled, 2_900)

        Sparkle(
            IntroYellow,
            Modifier.align(Alignment.TopStart).offset(x = width * .17f, y = height * .19f)
                .parallax(pageOffset, .3f, motionEnabled),
            motionEnabled,
            2
        )
        Sparkle(
            IntroLilac,
            Modifier.align(Alignment.TopEnd).offset(x = (-width * .17f), y = height * .14f)
                .parallax(pageOffset, .25f, motionEnabled),
            motionEnabled,
            4
        )
        Sparkle(
            IntroMint,
            Modifier.align(Alignment.BottomEnd).offset(x = (-width * .17f), y = (-height * .2f))
                .parallax(pageOffset, .35f, motionEnabled),
            motionEnabled,
            1
        )

        PingMascot(
            state = PingState.Wave,
            modifier = Modifier.align(Alignment.BottomEnd)
                .offset(x = (-width * .05f), y = (-height * .12f) + 3.dp * floatA)
                .graphicsLayer { scaleX = pingScale; scaleY = pingScale }
                .parallax(pageOffset, .18f, motionEnabled),
            size = (width * .3f).coerceIn(100.dp, 132.dp)
        )
        NoteCard(
            title = "Weekend plans",
            lines = listOf(.75f, .52f, .66f),
            accent = IntroViolet,
            modifier = Modifier.align(Alignment.TopStart)
                .offset(x = width * .1f, y = height * .14f + 5.dp * floatA)
                .rotate(-8f)
                .parallax(pageOffset, .4f, motionEnabled)
        )
        NoteCard(
            title = "Grocery list",
            lines = listOf(.64f, .82f, .48f),
            accent = IntroMint,
            modifier = Modifier.align(Alignment.CenterEnd)
                .offset(x = (-width * .08f), y = height * .04f + 6.dp * floatB)
                .rotate(7f)
                .parallax(pageOffset, .26f, motionEnabled)
        )
        NoteCard(
            title = "Little reminders",
            lines = listOf(.72f, .55f, .84f),
            accent = IntroCoral,
            modifier = Modifier.align(Alignment.BottomStart)
                .offset(x = width * .13f, y = (-height * .15f) + 4.dp * floatC)
                .rotate(4f)
                .parallax(pageOffset, .48f, motionEnabled)
        )
    }
}

@Composable
fun IntroIllustrationFriends(
    modifier: Modifier = Modifier,
    pageOffset: Float = 0f,
    motionEnabled: Boolean = true
) {
    val illustrationDescription = stringResource(R.string.intro_friends_illustration_description)
    BoxWithConstraints(
        modifier.semantics {
            contentDescription = illustrationDescription
        }
    ) {
        val columnHeight = maxHeight * .74f
        val floatA = bob(0, motionEnabled, 2_650)
        val floatB = bob(3, motionEnabled, 2_850)
        val floatC = bob(1, motionEnabled, 2_500)

        Row(
            modifier = Modifier.align(Alignment.Center).fillMaxWidth(.86f),
            horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally),
            verticalAlignment = Alignment.CenterVertically
        ) {
            BlobColumn(IntroViolet, "P", columnHeight, floatA, pageOffset, .5f, motionEnabled)
            BlobColumn(IntroCoral, "B", columnHeight, floatB, pageOffset, .2f, motionEnabled)
            BlobColumn(IntroMint, "M", columnHeight, floatC, pageOffset, .38f, motionEnabled)
        }
        Sparkle(
            IntroYellow,
            Modifier.align(Alignment.TopStart).offset(x = maxWidth * .12f, y = maxHeight * .14f)
                .parallax(pageOffset, .25f, motionEnabled),
            motionEnabled,
            1
        )
        Sparkle(
            IntroLilac,
            Modifier.align(Alignment.TopEnd).offset(x = (-maxWidth * .12f), y = maxHeight * .12f)
                .parallax(pageOffset, .34f, motionEnabled),
            motionEnabled,
            4
        )
        IconBadge(
            "chat",
            Modifier.align(Alignment.CenterStart).offset(x = maxWidth * .07f, y = (-maxHeight * .08f))
                .parallax(pageOffset, .55f, motionEnabled)
        )
        IconBadge(
            "note",
            Modifier.align(Alignment.CenterEnd).offset(x = (-maxWidth * .08f), y = maxHeight * .05f)
                .parallax(pageOffset, .3f, motionEnabled)
        )
        IconBadge(
            "heart",
            Modifier.align(Alignment.BottomCenter).offset(y = (-maxHeight * .08f))
                .parallax(pageOffset, .45f, motionEnabled)
        )
    }
}

@Composable
private fun Avatar(initial: String, color: Color, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier.size(44.dp).background(color, CircleShape),
        contentAlignment = Alignment.Center
    ) {
        Text(initial, color = Color.White, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
    }
}

@Composable
private fun ChatChip(text: String, modifier: Modifier = Modifier) {
    Surface(modifier, shape = RoundedCornerShape(14.dp), color = MaterialTheme.colorScheme.surface, shadowElevation = 3.dp) {
        Text(
            text,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            color = MaterialTheme.colorScheme.onSurface,
            style = MaterialTheme.typography.labelMedium
        )
    }
}

@Composable
private fun CheckBadge() {
    Box(
        Modifier.size(20.dp).background(IntroViolet, CircleShape),
        contentAlignment = Alignment.Center
    ) {
        Canvas(Modifier.size(13.dp)) {
            val check = Path().apply {
                moveTo(size.width * .16f, size.height * .52f)
                lineTo(size.width * .42f, size.height * .78f)
                lineTo(size.width * .88f, size.height * .22f)
            }
            drawPath(check, Color.White, style = Stroke(width = 2.dp.toPx()))
        }
    }
}

@Composable
private fun NoteCard(
    title: String,
    lines: List<Float>,
    accent: Color,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier.size(width = 156.dp, height = 116.dp),
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surface,
        shadowElevation = 6.dp
    ) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(23.dp).background(accent, CircleShape), contentAlignment = Alignment.Center) {
                    Text(title.take(1), color = Color.White, style = MaterialTheme.typography.labelSmall)
                }
                Text(
                    "4h ago",
                    modifier = Modifier.padding(start = 7.dp),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelSmall
                )
            }
            Text(
                title,
                color = MaterialTheme.colorScheme.onSurface,
                style = MaterialTheme.typography.titleSmall
            )
            lines.forEach { fraction ->
                Box(
                    Modifier.fillMaxWidth(fraction).height(4.dp)
                        .background(accent.copy(alpha = .35f), CircleShape)
                )
            }
        }
    }
}

@Composable
private fun RowScope.BlobColumn(
    color: Color,
    initial: String,
    columnHeight: androidx.compose.ui.unit.Dp,
    bob: Float,
    pageOffset: Float,
    parallaxFactor: Float,
    motionEnabled: Boolean
) {
    Box(
        modifier = Modifier.weight(1f).height(columnHeight)
            .background(MaterialTheme.colorScheme.surface.copy(alpha = .8f), RoundedCornerShape(28.dp))
            .parallax(pageOffset, parallaxFactor, motionEnabled),
        contentAlignment = Alignment.Center
    ) {
        BlobCharacter(
            color = color,
            initial = initial,
            modifier = Modifier.size(76.dp).offset(y = 7.dp * bob)
        )
    }
}

@Composable
private fun BlobCharacter(color: Color, initial: String, modifier: Modifier = Modifier) {
    Canvas(modifier) {
        val path = Path().apply {
            moveTo(size.width * .5f, size.height * .05f)
            cubicTo(size.width * .15f, 0f, size.width * .02f, size.height * .25f, size.width * .06f, size.height * .54f)
            cubicTo(size.width * .08f, size.height * .88f, size.width * .3f, size.height, size.width * .54f, size.height * .94f)
            cubicTo(size.width * .84f, size.height * .98f, size.width * .98f, size.height * .72f, size.width * .94f, size.height * .44f)
            cubicTo(size.width * .92f, size.height * .18f, size.width * .76f, size.height * .05f, size.width * .5f, size.height * .05f)
            close()
        }
        drawPath(path, color)
        drawCircle(IntroInk, radius = size.width * .045f, center = androidx.compose.ui.geometry.Offset(size.width * .39f, size.height * .42f))
        drawCircle(IntroInk, radius = size.width * .045f, center = androidx.compose.ui.geometry.Offset(size.width * .62f, size.height * .42f))
        val smile = Path().apply {
            moveTo(size.width * .4f, size.height * .57f)
            quadraticTo(size.width * .51f, size.height * .68f, size.width * .62f, size.height * .57f)
        }
        drawPath(smile, IntroInk, style = Stroke(width = size.width * .035f))
    }
}

@Composable
private fun IconBadge(icon: String, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier.size(38.dp).background(MaterialTheme.colorScheme.surface, CircleShape),
        contentAlignment = Alignment.Center
    ) {
        Canvas(Modifier.size(18.dp)) {
            val c = IntroViolet
            when (icon) {
                "chat" -> {
                    drawRoundRect(c, cornerRadius = androidx.compose.ui.geometry.CornerRadius(size.width * .2f))
                    val tail = Path().apply {
                        moveTo(size.width * .27f, size.height * .72f)
                        lineTo(size.width * .2f, size.height)
                        lineTo(size.width * .52f, size.height * .72f)
                    }
                    drawPath(tail, c)
                }
                "note" -> {
                    drawRoundRect(c, cornerRadius = androidx.compose.ui.geometry.CornerRadius(size.width * .12f), style = Stroke(width = 2.dp.toPx()))
                    repeat(2) { row ->
                        drawLine(c, androidx.compose.ui.geometry.Offset(size.width * .24f, size.height * (.36f + row * .25f)), androidx.compose.ui.geometry.Offset(size.width * .76f, size.height * (.36f + row * .25f)), 1.5.dp.toPx())
                    }
                }
                else -> {
                    val heart = Path().apply {
                        moveTo(size.width * .5f, size.height * .88f)
                        cubicTo(-size.width * .05f, size.height * .52f, size.width * .08f, size.height * .12f, size.width * .35f, size.height * .22f)
                        cubicTo(size.width * .45f, size.height * .25f, size.width * .5f, size.height * .35f, size.width * .5f, size.height * .35f)
                        cubicTo(size.width * .5f, size.height * .35f, size.width * .63f, size.height * .12f, size.width * .82f, size.height * .23f)
                        cubicTo(size.width * 1.08f, size.height * .4f, size.width * .83f, size.height * .7f, size.width * .5f, size.height * .88f)
                    }
                    drawPath(heart, c)
                }
            }
        }
    }
}

@Composable
private fun Sparkle(color: Color, modifier: Modifier, motionEnabled: Boolean, phase: Int) {
    val transition = rememberInfiniteTransition(label = "sparkle")
    val scale by transition.animateFloat(
        initialValue = if (motionEnabled) .65f else 1f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(850, delayMillis = phase * 120), RepeatMode.Reverse),
        label = "sparkle scale"
    )
    val alpha by transition.animateFloat(
        initialValue = if (motionEnabled) .5f else 1f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(850, delayMillis = phase * 120), RepeatMode.Reverse),
        label = "sparkle alpha"
    )
    Canvas(modifier.size(20.dp).graphicsLayer {
        scaleX = if (motionEnabled) scale else 1f
        scaleY = if (motionEnabled) scale else 1f
        this.alpha = if (motionEnabled) alpha else 1f
    }) {
        val path = Path().apply {
            moveTo(size.width * .5f, 0f)
            cubicTo(size.width * .61f, size.height * .37f, size.width * .64f, size.height * .4f, size.width, size.height * .5f)
            cubicTo(size.width * .64f, size.height * .6f, size.width * .61f, size.height * .63f, size.width * .5f, size.height)
            cubicTo(size.width * .39f, size.height * .63f, size.width * .36f, size.height * .6f, 0f, size.height * .5f)
            cubicTo(size.width * .36f, size.height * .4f, size.width * .39f, size.height * .37f, size.width * .5f, 0f)
        }
        drawPath(path, color)
    }
}
