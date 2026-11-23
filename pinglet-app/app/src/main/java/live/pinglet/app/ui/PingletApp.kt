package live.pinglet.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.activity.compose.BackHandler
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import live.pinglet.app.R
import live.pinglet.app.chat.ChatApi
import live.pinglet.app.chat.ChatConversation
import live.pinglet.app.auth.TokenStore
import live.pinglet.app.ui.components.PingletBottomBar
import live.pinglet.app.ui.components.PingletTab
import live.pinglet.app.ui.screens.ChatScreen
import live.pinglet.app.ui.screens.ChatsScreen
import live.pinglet.app.ui.screens.CreateNoteScreen
import live.pinglet.app.ui.screens.NotesScreen
import live.pinglet.app.ui.screens.ProfileScreen
import live.pinglet.app.ui.screens.QrCodeScreen
import live.pinglet.app.ui.screens.SearchScreen
import live.pinglet.app.ui.theme.PingletTheme
import live.pinglet.app.ui.model.Note
import live.pinglet.app.ui.model.NoteAction

@Composable
fun PingletApp(
    modifier: Modifier = Modifier,
    pendingInvite: String? = null,
    username: String? = null,
    displayName: String? = null,
    email: String? = null,
    chatApi: ChatApi? = null,
    tokenStore: TokenStore? = null
) {
    var selectedTab by rememberSaveable { mutableStateOf(PingletTab.Pings) }
    var showProfile by rememberSaveable { mutableStateOf(false) }
    var showQrCode by rememberSaveable { mutableStateOf(false) }
    var showNewNoteScreen by rememberSaveable { mutableStateOf(false) }
    var selectedNote by remember { mutableStateOf<Note?>(null) }
    var selectedChat by remember { mutableStateOf<ChatConversation?>(null) }
    var searchingUsers by rememberSaveable { mutableStateOf(false) }
    var pendingInviteError by remember { mutableStateOf<String?>(null) }
    val notes = remember { mutableStateListOf<Note>() }
    androidx.compose.runtime.LaunchedEffect(pendingInvite, chatApi) {
        if (pendingInvite != null && chatApi != null) {
            pendingInviteError = null
            try {
                selectedChat = chatApi.openDirectChat(pendingInvite)
            } catch (error: Exception) {
                pendingInviteError = error.message ?: "Could not open this invitation"
            }
        }
    }

    Surface(
        modifier = modifier.fillMaxSize(),
        color = MaterialTheme.colorScheme.background,
        contentColor = MaterialTheme.colorScheme.onBackground
    ) {
        BackHandler(
            enabled = showProfile || showQrCode || showNewNoteScreen ||
                selectedNote != null || selectedChat != null || searchingUsers ||
                selectedTab == PingletTab.Search
        ) {
            if (selectedChat != null) {
                selectedChat = null
            } else if (searchingUsers) {
                searchingUsers = false
            } else if (showProfile) {
                showProfile = false
            } else if (showQrCode) {
                showQrCode = false
            } else if (selectedNote != null) {
                selectedNote = null
            } else if (showNewNoteScreen) {
                showNewNoteScreen = false
            } else {
                selectedChat = null
                selectedTab = PingletTab.Pings
            }
        }

        Box(modifier = Modifier.fillMaxSize()) {
            if (showProfile) {
                ProfileScreen(
                    username = username,
                    displayName = displayName,
                    email = email,
                    onBackClick = { showProfile = false },
                    tokenStore = tokenStore
                )
            } else if (showQrCode) {
                QrCodeScreen(onBackClick = { showQrCode = false })
            } else if (selectedNote != null) {
                selectedNote?.let { note ->
                    NoteRouteScreen(note = note, onBackClick = { selectedNote = null })
                }
            } else if (showNewNoteScreen) {
                CreateNoteScreen(
                    onBackClick = { showNewNoteScreen = false },
                    onSave = { preview ->
                        notes.add(
                            0,
                            Note(
                                id = System.currentTimeMillis().toString(),
                                preview = preview,
                                authorName = "Pinglet User",
                                timeAgo = "Now"
                            )
                        )
                        showNewNoteScreen = false
                    }
                )
            } else if (selectedChat != null) {
                val conversation = selectedChat
                if (conversation != null && chatApi != null) {
                    ChatScreen(
                        conversation = conversation,
                        chatApi = chatApi,
                        onBackClick = { selectedChat = null }
                    )
                }
            } else {
                when (selectedTab) {
                    PingletTab.Pings -> ChatsScreen(
                        chatApi = chatApi,
                        searchMode = searchingUsers,
                        noticeMessage = pendingInviteError,
                        onProfileClick = { showProfile = true },
                        onSearchClick = { searchingUsers = !searchingUsers },
                        onChatClick = { selectedChat = it }
                    )
                    PingletTab.Notes -> NotesScreen(
                        notes = notes,
                        onNoteClick = { selectedNote = it },
                        onAddClick = { showNewNoteScreen = true },
                        onNoteLongClick = { note, action ->
                            if (action == NoteAction.Delete) notes.remove(note)
                        }
                    )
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

@Composable
private fun NoteRouteScreen(
    note: Note,
    onBackClick: () -> Unit,
) {
    androidx.compose.foundation.layout.Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .statusBarsPadding()
            .padding(24.dp)
    ) {
        TextButton(onClick = onBackClick) {
            Text(stringResource(R.string.note_back))
        }
        Text(
            text = note.authorName,
            style = MaterialTheme.typography.headlineSmall
        )
        Text(
            text = note.preview,
            modifier = Modifier.padding(top = 16.dp),
            style = MaterialTheme.typography.bodyLarge
        )
    }
}

@Preview(showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun PingletAppPreview() {
    PingletTheme {
        PingletApp()
    }
}
