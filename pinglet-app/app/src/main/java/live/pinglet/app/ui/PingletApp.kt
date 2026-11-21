package live.pinglet.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.activity.compose.BackHandler
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Button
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
import live.pinglet.app.ui.components.PingletBottomBar
import live.pinglet.app.ui.components.PingletTab
import live.pinglet.app.ui.screens.ChatScreen
import live.pinglet.app.ui.screens.ChatsScreen
import live.pinglet.app.ui.screens.NotesScreen
import live.pinglet.app.ui.screens.ProfileScreen
import live.pinglet.app.ui.screens.QrCodeScreen
import live.pinglet.app.ui.screens.SearchScreen
import live.pinglet.app.ui.theme.PingletTheme
import live.pinglet.app.ui.model.Note
import live.pinglet.app.ui.model.NoteAction

@Composable
fun PingletApp(modifier: Modifier = Modifier) {
    var selectedTab by rememberSaveable { mutableStateOf(PingletTab.Pings) }
    var showProfile by rememberSaveable { mutableStateOf(false) }
    var showQrCode by rememberSaveable { mutableStateOf(false) }
    var showNewNoteScreen by rememberSaveable { mutableStateOf(false) }
    var selectedNote by remember { mutableStateOf<Note?>(null) }
    var selectedChat by rememberSaveable { mutableStateOf<String?>(null) }
    val notes = remember { mutableStateListOf<Note>() }

    Surface(
        modifier = modifier.fillMaxSize(),
        color = MaterialTheme.colorScheme.background,
        contentColor = MaterialTheme.colorScheme.onBackground
    ) {
        BackHandler(
            enabled = showProfile || showQrCode || showNewNoteScreen ||
                selectedNote != null || selectedChat != null || selectedTab == PingletTab.Search
        ) {
            if (showProfile) {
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
                ProfileScreen(onBackClick = { showProfile = false })
            } else if (showQrCode) {
                QrCodeScreen(onBackClick = { showQrCode = false })
            } else if (selectedNote != null) {
                NoteRouteScreen(
                    note = selectedNote,
                    onBackClick = { selectedNote = null }
                )
            } else if (showNewNoteScreen) {
                NoteRouteScreen(
                    note = null,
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
                ChatScreen(
                    contactName = selectedChat.orEmpty(),
                    onBackClick = { selectedChat = null }
                )
            } else {
                when (selectedTab) {
                    PingletTab.Pings -> ChatsScreen(
                        onProfileClick = { showProfile = true },
                        onSearchClick = { selectedTab = PingletTab.Search },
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
    note: Note?,
    onBackClick: () -> Unit,
    onSave: (String) -> Unit = {}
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
            text = if (note == null) {
                stringResource(R.string.notes_new_note)
            } else {
                note.authorName
            },
            style = MaterialTheme.typography.headlineSmall
        )
        if (note == null) {
            var preview by rememberSaveable { mutableStateOf("") }
            OutlinedTextField(
                value = preview,
                onValueChange = { preview = it },
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
                placeholder = {
                    Text(stringResource(R.string.note_editor_hint))
                }
            )
            Button(
                onClick = { if (preview.isNotBlank()) onSave(preview.trim()) },
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(stringResource(R.string.note_save))
            }
        } else {
            Text(
                text = note.preview,
                modifier = Modifier.padding(top = 16.dp),
                style = MaterialTheme.typography.bodyLarge
            )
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
