package live.pinglet.app.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import dev.chrisbanes.haze.hazeSource
import dev.chrisbanes.haze.rememberHazeState
import live.pinglet.app.ui.components.AddBottomSheet
import live.pinglet.app.ui.components.PingletBottomBar
import live.pinglet.app.ui.components.PingletTab
import live.pinglet.app.ui.screens.AddScreen
import live.pinglet.app.ui.screens.ChatsScreen
import live.pinglet.app.ui.screens.FriendsScreen
import live.pinglet.app.ui.theme.PingletTheme

private const val UnreadPingCount = 3

@Composable
fun PingletApp(modifier: Modifier = Modifier) {
    var selectedTab by rememberSaveable { mutableStateOf(PingletTab.Pings) }
    var showAddSheet by rememberSaveable { mutableStateOf(false) }
    val hazeState = rememberHazeState()

    Surface(
        modifier = modifier.fillMaxSize(),
        color = MaterialTheme.colorScheme.background,
        contentColor = MaterialTheme.colorScheme.onBackground
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .hazeSource(hazeState)
            ) {
                when (selectedTab) {
                    PingletTab.Pings -> ChatsScreen()
                    PingletTab.Friends -> FriendsScreen()
                    PingletTab.Add -> AddScreen()
                }
            }

            PingletBottomBar(
                selectedTab = selectedTab,
                onTabSelected = { selectedTab = it },
                onAddClick = { showAddSheet = true },
                modifier = Modifier.align(Alignment.BottomCenter),
                hazeState = hazeState,
                unreadPingCount = UnreadPingCount
            )

            if (showAddSheet) {
                AddBottomSheet(
                    onDismissRequest = { showAddSheet = false },
                    onNewPingClick = {
                        showAddSheet = false
                        selectedTab = PingletTab.Add
                    },
                    onAddFriendClick = {
                        showAddSheet = false
                        selectedTab = PingletTab.Friends
                    }
                )
            }
        }
    }
}

@Preview(showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun PingletAppPreview() {
    PingletTheme {
        PingletApp()
    }
}
