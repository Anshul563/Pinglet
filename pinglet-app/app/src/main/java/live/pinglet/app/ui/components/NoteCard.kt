package live.pinglet.app.ui.components

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import androidx.compose.animation.core.Animatable
import kotlinx.coroutines.delay
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import live.pinglet.app.R
import live.pinglet.app.ui.model.Note
import live.pinglet.app.ui.model.NoteAction
import live.pinglet.app.ui.theme.Outfit
import androidx.compose.ui.graphics.luminance

private val SharedMarker = Color(0xFFFFD84D)

@Composable
fun NoteCard(
    note: Note,
    onClick: () -> Unit,
    onAction: (NoteAction) -> Unit,
    modifier: Modifier = Modifier,
    enterDelayMillis: Int? = null
) {
    var menuExpanded by remember(note.id) { mutableStateOf(false) }
    val haptic = LocalHapticFeedback.current
    val interactionSource = remember(note.id) { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    val pressScale by animateFloatAsState(
        targetValue = if (pressed) 0.97f else 1f,
        animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
        label = "notePressScale"
    )
    val entranceScale = remember(note.id) { Animatable(if (enterDelayMillis == null) 1f else 0.94f) }
    val entranceAlpha = remember(note.id) { Animatable(if (enterDelayMillis == null) 1f else 0f) }

    LaunchedEffect(enterDelayMillis) {
        if (enterDelayMillis != null) {
            delay(enterDelayMillis.toLong())
            coroutineScope {
                launch {
                    entranceScale.animateTo(
                        1f,
                        spring(dampingRatio = Spring.DampingRatioMediumBouncy)
                    )
                }
                launch {
                    entranceAlpha.animateTo(1f, spring(stiffness = Spring.StiffnessMedium))
                }
            }
        }
    }

    val isDark = MaterialTheme.colorScheme.background.luminance() < 0.5f
    val cardColor = if (isDark) Color(0xFF2A1B42) else Color(0xFFF0E6FA)
    val textColor = MaterialTheme.colorScheme.onSurface
    val subtleBorder = textColor.copy(alpha = 0.12f)
    val avatarColor = Color(0xFFA828F5)
    val authorInitial = note.authorName.firstOrNull()?.uppercaseChar()?.toString().orEmpty()
    val imagePlaceholder = stringResource(R.string.note_image_placeholder)
    val shareLabel = stringResource(R.string.note_action_share)
    val pinLabel = stringResource(R.string.note_action_pin)
    val deleteLabel = stringResource(R.string.note_action_delete)

    Box(
        modifier = modifier
            .fillMaxWidth()
            .aspectRatio(0.74f)
            .zIndex(if (menuExpanded) 1f else 0f)
            .graphicsLayer {
                scaleX = pressScale * entranceScale.value
                scaleY = pressScale * entranceScale.value
                alpha = entranceAlpha.value
            }
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .clip(RoundedCornerShape(16.dp))
                .background(cardColor)
                .border(1.dp, subtleBorder, RoundedCornerShape(16.dp))
                .combinedClickable(
                    interactionSource = interactionSource,
                    indication = null,
                    onClick = onClick,
                    onLongClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                        menuExpanded = true
                    }
                )
        ) {
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .padding(horizontal = 10.dp, vertical = 9.dp)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .graphicsLayer {
                            compositingStrategy = CompositingStrategy.Offscreen
                        }
                        .then(
                            Modifier.drawWithCache {
                                val fade = Brush.verticalGradient(
                                    colors = listOf(Color.White, Color.White, Color.Transparent),
                                    startY = size.height * 0.66f,
                                    endY = size.height
                                )
                                onDrawWithContent {
                                    drawContent()
                                    drawRect(brush = fade, blendMode = BlendMode.DstIn)
                                }
                            }
                        ),
                    verticalArrangement = Arrangement.Top
                ) {
                    if (note.imageUrl != null) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(52.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                painter = painterResource(R.drawable.ic_phosphor_note),
                                contentDescription = imagePlaceholder,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(24.dp)
                            )
                        }
                        Spacer(modifier = Modifier.height(6.dp))
                    }
                    Text(
                        text = note.preview,
                        color = textColor,
                        fontFamily = Outfit,
                        fontSize = 13.sp,
                        lineHeight = 18.sp,
                        fontWeight = FontWeight.Normal,
                        maxLines = if (note.imageUrl == null) 8 else 5
                    )
                }

                if (note.isShared) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .padding(top = 2.dp, end = 2.dp)
                            .size(8.dp)
                            .background(SharedMarker, CircleShape)
                    )
                }
            }

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        Brush.verticalGradient(
                            listOf(Color.Transparent, cardColor.copy(alpha = 0.96f))
                        )
                    )
                    .padding(start = 6.dp, end = 6.dp, bottom = 7.dp, top = 14.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(
                        horizontalAlignment = Alignment.End,
                        verticalArrangement = Arrangement.spacedBy(1.dp)
                    ) {
                        Text(
                            text = note.authorName,
                            color = textColor,
                            fontFamily = Outfit,
                            fontSize = 10.sp,
                            lineHeight = 12.sp,
                            fontWeight = FontWeight.Medium,
                            maxLines = 1
                        )
                        Text(
                            text = note.timeAgo,
                            color = textColor.copy(alpha = 0.75f),
                            fontFamily = Outfit,
                            fontSize = 10.sp,
                            lineHeight = 12.sp,
                            fontWeight = FontWeight.Medium,
                            maxLines = 1
                        )
                    }
                    Spacer(modifier = Modifier.width(5.dp))
                    Box(
                        modifier = Modifier
                            .size(24.dp)
                            .background(avatarColor, CircleShape)
                            .border(1.dp, MaterialTheme.colorScheme.primary, CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = authorInitial,
                            color = Color.White,
                            fontFamily = Outfit,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }
        }

        DropdownMenu(
            expanded = menuExpanded,
            onDismissRequest = { menuExpanded = false }
        ) {
            listOf(
                NoteAction.Share to shareLabel,
                NoteAction.Pin to pinLabel,
                NoteAction.Delete to deleteLabel
            ).forEach { (action, label) ->
                DropdownMenuItem(
                    text = { Text(label) },
                    onClick = {
                        menuExpanded = false
                        onAction(action)
                    }
                )
            }
        }
    }
}
