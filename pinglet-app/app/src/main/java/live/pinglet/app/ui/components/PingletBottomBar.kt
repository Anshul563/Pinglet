package live.pinglet.app.ui.components

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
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
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import live.pinglet.app.R

enum class PingletTab(
    @param:StringRes val labelRes: Int,
    @param:DrawableRes val iconRes: Int
) {
    Chats(R.string.tab_chats, R.drawable.ic_tab_chats),
    Notes(R.string.tab_notes, R.drawable.ic_tab_notes),
    Search(R.string.tab_search, R.drawable.ic_tab_search)
}

private val BarShape = RoundedCornerShape(percent = 50)
private val GlassTop = Color(0xFF202020)
private val GlassBottom = Color(0xFF050505)
private val GlassBorder = Color(0xFFB8B8B8)
private val SelectedGlass = Color(0xFF242424)
private val SelectedBorder = Color(0xFF454545)
private val IconWhite = Color(0xFFF7F7F7)

@Composable
fun PingletBottomBar(
    selectedTab: PingletTab,
    onTabSelected: (PingletTab) -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier
            .navigationBarsPadding()
            .widthIn(max = 280.dp)
            .fillMaxWidth()
            .padding(start = 12.dp, end = 12.dp, top = 10.dp, bottom = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            modifier = Modifier
                .weight(1f)
                .height(58.dp)
                .shadow(12.dp, BarShape, ambientColor = Color.Black.copy(alpha = 0.55f))
                .clip(BarShape)
                .background(
                    Brush.verticalGradient(
                        colors = listOf(GlassTop, Color(0xFF111111), GlassBottom)
                    )
                )
                .border(1.dp, GlassBorder, BarShape)
                .padding(3.dp),
            horizontalArrangement = Arrangement.spacedBy(2.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            listOf(PingletTab.Chats, PingletTab.Notes).forEach { tab ->
                NavigationTab(
                    tab = tab,
                    selected = selectedTab == tab,
                    modifier = Modifier.weight(1f),
                    onClick = { onTabSelected(tab) }
                )
            }
        }

        SearchButton(selected = selectedTab == PingletTab.Search) {
            onTabSelected(PingletTab.Search)
        }
    }
}

@Composable
private fun NavigationTab(
    tab: PingletTab,
    selected: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    val tint by animateColorAsState(
        targetValue = IconWhite.copy(alpha = if (selected) 1f else 0.9f),
        label = "navigationTabTint"
    )
    val label = stringResource(tab.labelRes)

    Column(
        modifier = modifier
            .fillMaxHeight()
            .clip(BarShape)
            .background(
                if (selected) {
                    Brush.verticalGradient(
                        colors = listOf(Color(0xFF242424), Color(0xFF121212))
                    )
                } else {
                    Brush.verticalGradient(
                        colors = listOf(Color.Transparent, Color.Transparent)
                    )
                }
            )
            .then(
                if (selected) Modifier.border(1.dp, SelectedBorder, BarShape)
                else Modifier
            )
            .clickable(onClick = onClick)
            .semantics {
                contentDescription = label
                role = Role.Tab
            }
            .padding(vertical = 5.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Icon(
            painter = painterResource(tab.iconRes),
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(21.dp)
        )
        Spacer(modifier = Modifier.height(2.dp))
        Text(
            text = label,
            color = tint,
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1
        )
    }
}

@Composable
private fun SearchButton(
    selected: Boolean,
    onClick: () -> Unit
) {
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) 0.92f else 1f,
        animationSpec = spring(dampingRatio = Spring.DampingRatioNoBouncy),
        label = "searchButtonScale"
    )
    val label = stringResource(R.string.tab_search)

    Box(
        modifier = Modifier
            .size(58.dp)
            .shadow(12.dp, CircleShape, ambientColor = Color.Black.copy(alpha = 0.55f))
            .clip(CircleShape)
            .background(
                Brush.verticalGradient(
                    colors = listOf(GlassTop, Color(0xFF111111), GlassBottom)
                )
            )
            .border(
                1.dp,
                if (selected) Color.White else GlassBorder,
                CircleShape
            )
            .padding(2.dp)
            .clip(CircleShape)
            .background(
                if (selected) {
                    Brush.verticalGradient(
                        colors = listOf(SelectedGlass, Color(0xFF111111))
                    )
                } else {
                    Brush.verticalGradient(
                        colors = listOf(Color.Transparent, Color.Transparent)
                    )
                }
            )
            .clickable(
                interactionSource = interactionSource,
                indication = null,
                onClick = onClick,
                role = Role.Tab
            )
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painter = painterResource(R.drawable.ic_tab_search),
            contentDescription = null,
            tint = IconWhite,
            modifier = Modifier
                .size(24.dp)
                .graphicsLayer {
                    scaleX = scale
                    scaleY = scale
                }
        )
    }
}
