package live.pinglet.app.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.activity.compose.BackHandler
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
import live.pinglet.app.ui.components.PingletBottomBar
import live.pinglet.app.ui.components.PingletTab
import live.pinglet.app.ui.screens.ChatScreen
import live.pinglet.app.ui.screens.ChatsScreen
import live.pinglet.app.ui.screens.NotesScreen
import live.pinglet.app.ui.screens.ProfileScreen
import live.pinglet.app.ui.screens.QrCodeScreen
import live.pinglet.app.ui.screens.SearchScreen
import live.pinglet.app.ui.theme.PingletTheme

@Composable
fun PingletApp(modifier: Modifier = Modifier) {
    var selectedTab by rememberSaveable { mutableStateOf(PingletTab.Chats) }
    var showProfile by rememberSaveable { mutableStateOf(false) }
    var showQrCode by rememberSaveable { mutableStateOf(false) }
    var selectedChat by rememberSaveable { mutableStateOf<String?>(null) }

    Surface(
        modifier = modifier.fillMaxSize(),
        color = MaterialTheme.colorScheme.background,
        contentColor = MaterialTheme.colorScheme.onBackground
    ) {
        BackHandler(enabled = showProfile || showQrCode || selectedChat != null) {
            if (showProfile) {
                showProfile = false
            } else if (showQrCode) {
                showQrCode = false
            } else {
                selectedChat = null
            }
        }

        Box(modifier = Modifier.fillMaxSize()) {
            if (showProfile) {
                ProfileScreen(onBackClick = { showProfile = false })
            } else if (showQrCode) {
                QrCodeScreen(onBackClick = { showQrCode = false })
            } else if (selectedChat != null) {
                ChatScreen(
                    contactName = selectedChat.orEmpty(),
                    onBackClick = { selectedChat = null }
                )
            } else {
                when (selectedTab) {
                    PingletTab.Chats -> ChatsScreen(
                        onProfileClick = { showProfile = true },
                        onChatClick = { selectedChat = it }
                    )
                    PingletTab.Notes -> NotesScreen()
                    PingletTab.Search -> SearchScreen(onQrClick = { showQrCode = true })
                }

                PingletBottomBar(
                    selectedTab = selectedTab,
                    onTabSelected = { selectedTab = it },
                    modifier = Modifier.align(Alignment.BottomCenter)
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
