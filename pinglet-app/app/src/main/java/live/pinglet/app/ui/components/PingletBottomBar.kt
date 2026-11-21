package live.pinglet.app.ui.components

import android.os.Build
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.chrisbanes.haze.HazeState
import dev.chrisbanes.haze.HazeTint
import dev.chrisbanes.haze.hazeEffect
import live.pinglet.app.R
import live.pinglet.app.ui.theme.Outfit

enum class PingletTab(
    @param:StringRes val contentDescriptionRes: Int,
    @param:DrawableRes val iconRes: Int
) {
    Pings(R.string.tab_pings, R.drawable.ic_tab_chats),
    Friends(R.string.tab_friends, R.drawable.ic_tab_friends),
    Add(R.string.tab_add, R.drawable.ic_tab_add)
}

private val PillShape = RoundedCornerShape(percent = 50)
private val UnreadYellow = Color(0xFFFFD84D)
private val GlassBlurRadius = 40.dp
private val DarkGlass = Color(0xFF140B22)
private val SelectedGlass = Color(0xFFA828F5)
private val AccessibleSelectedViolet = Color(0xFF7010AA)

@Composable
fun PingletBottomBar(
    selectedTab: PingletTab,
    onTabSelected: (PingletTab) -> Unit,
    onAddClick: () -> Unit,
    modifier: Modifier = Modifier,
    hazeState: HazeState? = null,
    unreadPingCount: Int = 0
) {
    val darkTheme = MaterialTheme.colorScheme.background.luminance() < 0.5f
    val fillColor = if (darkTheme) {
        DarkGlass.copy(alpha = 0.55f)
    } else {
        Color.White.copy(alpha = 0.65f)
    }
    val fallbackFill = if (darkTheme) {
        DarkGlass.copy(alpha = 0.94f)
    } else {
        Color.White.copy(alpha = 0.92f)
    }
    val borderColor = Color.White.copy(alpha = 0.35f)
    val selectedColor = if (darkTheme) Color.White else AccessibleSelectedViolet
    val unselectedColor = if (darkTheme) Color(0xFFD4C8E1) else Color(0xFF5B5066)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(horizontal = 16.dp, vertical = 16.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .weight(1f)
                .height(72.dp)
                .shadow(
                    elevation = 6.dp,
                    shape = PillShape,
                    clip = false,
                    ambientColor = Color.Black.copy(alpha = 0.10f),
                    spotColor = Color.Black.copy(alpha = 0.10f)
                )
                .clip(PillShape)
                .pingletGlass(hazeState, fillColor, fallbackFill)
                .topGlassHighlight()
                .border(width = 1.dp, color = borderColor, shape = PillShape)
        ) {
            BoxWithConstraints(Modifier.fillMaxWidth().height(72.dp)) {
                val selectedIndex = if (selectedTab == PingletTab.Friends) 1 else 0
                val highlightOffset by animateDpAsState(
                    targetValue = maxWidth / 2 * selectedIndex,
                    animationSpec = spring(
                        dampingRatio = Spring.DampingRatioNoBouncy,
                        stiffness = Spring.StiffnessMediumLow
                    ),
                    label = "tabHighlightOffset"
                )
                Box(
                    modifier = Modifier
                        .offset(x = highlightOffset)
                        .padding(start = 4.dp, top = 4.dp, bottom = 4.dp)
                        .width(maxWidth / 2 - 8.dp)
                        .fillMaxHeight()
                        .clip(RoundedCornerShape(percent = 50))
                        .background(SelectedGlass.copy(alpha = 0.20f))
                        .border(
                            width = 1.dp,
                            color = SelectedGlass.copy(alpha = 0.16f),
                            shape = RoundedCornerShape(percent = 50)
                        )
                )
                Row(
                    modifier = Modifier.fillMaxSize(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    listOf(PingletTab.Pings, PingletTab.Friends).forEach { tab ->
                        TabItem(
                            tab = tab,
                            selected = selectedTab == tab ||
                                (selectedTab == PingletTab.Add && tab == PingletTab.Pings),
                            selectedColor = selectedColor,
                            unselectedColor = unselectedColor,
                            unreadPingCount = unreadPingCount,
                            modifier = Modifier.weight(1f).fillMaxHeight(),
                            onClick = { onTabSelected(tab) }
                        )
                    }
                }
            }
        }

        AddButton(
            tint = selectedColor,
            onClick = onAddClick,
            modifier = Modifier
                .size(72.dp)
                .shadow(
                    elevation = 6.dp,
                    shape = CircleShape,
                    clip = false,
                    ambientColor = Color.Black.copy(alpha = 0.10f),
                    spotColor = Color.Black.copy(alpha = 0.10f)
                )
                .clip(CircleShape)
                .pingletGlass(hazeState, fillColor, fallbackFill)
                .topGlassHighlight()
                .border(width = 1.dp, color = borderColor, shape = CircleShape)
        )
    }
}

private fun Modifier.pingletGlass(
    hazeState: HazeState?,
    fillColor: Color,
    fallbackFill: Color
): Modifier = if (hazeState != null) {
    hazeEffect(state = hazeState) {
        blurEnabled = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
        blurRadius = GlassBlurRadius
        noiseFactor = 0f
        backgroundColor = Color.Transparent
        tints = listOf(HazeTint(fillColor))
        fallbackTint = HazeTint(fallbackFill)
    }
} else {
    background(fallbackFill)
}

private fun Modifier.topGlassHighlight(): Modifier = drawWithContent {
    drawContent()
    drawLine(
        color = Color.White.copy(alpha = 0.13f),
        start = Offset(size.width * 0.24f, 1.dp.toPx()),
        end = Offset(size.width * 0.76f, 1.dp.toPx()),
        strokeWidth = 1.dp.toPx(),
        cap = StrokeCap.Round
    )
}

@Composable
private fun TabItem(
    tab: PingletTab,
    selected: Boolean,
    selectedColor: Color,
    unselectedColor: Color,
    unreadPingCount: Int,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    val tint by animateColorAsState(
        targetValue = if (selected) selectedColor else unselectedColor,
        label = "tabTint"
    )
    val iconScale = remember { Animatable(1f) }
    LaunchedEffect(selected) {
        if (selected) {
            iconScale.snapTo(0.9f)
            iconScale.animateTo(
                targetValue = 1f,
                animationSpec = spring(
                    dampingRatio = Spring.DampingRatioMediumBouncy,
                    stiffness = Spring.StiffnessMedium
                )
            )
        }
    }
    val label = stringResource(tab.contentDescriptionRes)
    val unreadLabel = stringResource(R.string.unread_pings, unreadPingCount)
    val showUnread = tab == PingletTab.Pings && unreadPingCount > 0

    Column(
        modifier = modifier
            .selectable(
                selected = selected,
                onClick = onClick,
                role = Role.Tab
            )
            .padding(vertical = 7.dp)
            .semantics {
                contentDescription = label
                if (showUnread) stateDescription = unreadLabel
            },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Box(contentAlignment = Alignment.Center) {
            Icon(
                painter = painterResource(tab.iconRes),
                contentDescription = null,
                modifier = Modifier
                    .size(22.dp)
                    .graphicsLayer {
                        scaleX = iconScale.value
                        scaleY = iconScale.value
                    },
                tint = tint
            )
            if (showUnread) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .offset(x = 3.dp, y = (-2).dp)
                        .size(7.dp)
                        .background(UnreadYellow, CircleShape)
                )
            }
        }
        Spacer(Modifier.height(2.dp))
        Text(
            text = label,
            color = tint,
            fontFamily = Outfit,
            fontWeight = FontWeight.Medium,
            fontSize = 11.sp,
            lineHeight = 13.sp,
            textAlign = TextAlign.Center,
            maxLines = 1
        )
    }
}

@Composable
private fun AddButton(
    tint: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) 0.92f else 1f,
        animationSpec = spring(dampingRatio = Spring.DampingRatioNoBouncy),
        label = "addIconScale"
    )
    val label = stringResource(R.string.tab_add)

    Box(
        modifier = modifier
            .clickable(
                interactionSource = interactionSource,
                indication = null,
                onClick = onClick,
                role = Role.Button
            )
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painter = painterResource(R.drawable.ic_tab_add),
            contentDescription = null,
            modifier = Modifier
                .size(28.dp)
                .graphicsLayer {
                    scaleX = scale
                    scaleY = scale
                },
            tint = tint
        )
    }
}

@Composable
@OptIn(ExperimentalMaterial3Api::class)
fun AddBottomSheet(
    onDismissRequest: () -> Unit,
    onNewPingClick: () -> Unit,
    onAddFriendClick: () -> Unit
) {
    ModalBottomSheet(onDismissRequest = onDismissRequest) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 24.dp)
        ) {
            Text(
                text = stringResource(R.string.add_sheet_title),
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onSurface,
                modifier = Modifier.padding(start = 24.dp, end = 24.dp, bottom = 8.dp)
            )
            AddSheetOption(
                iconRes = R.drawable.ic_tab_chats,
                labelRes = R.string.add_new_ping,
                onClick = onNewPingClick
            )
            AddSheetOption(
                iconRes = R.drawable.ic_tab_friends,
                labelRes = R.string.add_friend,
                onClick = onAddFriendClick
            )
        }
    }
}

@Composable
private fun AddSheetOption(
    @DrawableRes iconRes: Int,
    @StringRes labelRes: Int,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(64.dp)
            .clickable(onClick = onClick)
            .padding(horizontal = 24.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(iconRes),
            contentDescription = null,
            modifier = Modifier.size(24.dp),
            tint = MaterialTheme.colorScheme.onSurface
        )
        Text(
            text = stringResource(labelRes),
            style = MaterialTheme.typography.bodyLarge,
            color = MaterialTheme.colorScheme.onSurface
        )
    }
}
