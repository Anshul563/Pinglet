package live.pinglet.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import android.graphics.BitmapFactory
import live.pinglet.app.R
import live.pinglet.app.ui.components.PingletText
import live.pinglet.app.ui.theme.PingletTextStyles
import live.pinglet.app.ui.theme.PingletViolet

@Composable
fun ChatsScreen(
    modifier: Modifier = Modifier,
    searchMode: Boolean = false,
    onProfileClick: () -> Unit = {},
    onSearchClick: () -> Unit = {},
    onChatClick: (String) -> Unit = {}
) {
    var searchQuery by rememberSaveable { mutableStateOf("") }
    val visibleChats = if (searchMode) {
        fakeChats.filter { chat ->
            chat.name.contains(searchQuery, ignoreCase = true) ||
                chat.message.contains(searchQuery, ignoreCase = true)
        }
    } else {
        fakeChats
    }
    val navBarInset = WindowInsets.navigationBars
        .asPaddingValues()
        .calculateBottomPadding()

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .statusBarsPadding(),
        contentPadding = PaddingValues(
            start = 20.dp,
            end = 20.dp,
            top = 12.dp,
            bottom = 112.dp + navBarInset
        )
    ) {
        item {
            ChatsAppBar(
                onProfileClick = onProfileClick,
                onSearchClick = onSearchClick
            )
            if (searchMode) {
                Spacer(modifier = Modifier.height(12.dp))
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    placeholder = { Text(stringResource(R.string.search_chats_hint)) },
                    leadingIcon = {
                        Icon(
                            painter = painterResource(R.drawable.ic_tab_search),
                            contentDescription = null
                        )
                    },
                    shape = CircleShape,
                    colors = TextFieldDefaults.colors(
                        unfocusedContainerColor = MaterialTheme.colorScheme.surface,
                        focusedContainerColor = MaterialTheme.colorScheme.surface
                    )
                )
            }
            Spacer(modifier = Modifier.height(16.dp))
        }

        items(visibleChats, key = { it.name }) { chat ->
            ChatRow(chat, onClick = { onChatClick(chat.name) })
            HorizontalDivider(
                modifier = Modifier.padding(start = 60.dp),
                color = MaterialTheme.colorScheme.outline.copy(alpha = 0.14f)
            )
        }

        if (searchMode && visibleChats.isEmpty()) {
            item {
                Text(
                    text = stringResource(R.string.search_no_results),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 32.dp),
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}

@Composable
private fun ChatsAppBar(
    modifier: Modifier = Modifier,
    onProfileClick: () -> Unit,
    onSearchClick: () -> Unit
) {
    val context = LocalContext.current
    val logo = remember {
        runCatching {
            context.assets.open("Pinglet.png").use { stream ->
                BitmapFactory.decodeStream(stream)?.asImageBitmap()
            }
        }.getOrNull()
    }

    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(52.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (logo != null) {
            Image(
                bitmap = logo,
                contentDescription = "Pinglet",
                modifier = Modifier.size(50.dp)
            )
        } else {
            Box(
                modifier = Modifier
                    .size(50.dp)
                    .clip(CircleShape)
                    .background(PingletViolet)
            )
        }

        Spacer(modifier = Modifier.width(4.dp))
        Text(
            text = "Pinglet",
            style = PingletTextStyles.wordmark,
            color = MaterialTheme.colorScheme.onBackground,
            modifier = Modifier.weight(1f)
        )

        IconButton(
            onClick = onSearchClick,
            modifier = Modifier.size(42.dp)
        ) {
            Icon(
                painter = painterResource(R.drawable.ic_tab_search),
                contentDescription = stringResource(R.string.tab_search),
                tint = MaterialTheme.colorScheme.onBackground
            )
        }

        IconButton(
            onClick = {},
            modifier = Modifier.size(42.dp)
        ) {
            Icon(
                painter = painterResource(R.drawable.ic_notifications),
                contentDescription = "Notifications",
                tint = MaterialTheme.colorScheme.onBackground
            )
        }

        Spacer(modifier = Modifier.width(4.dp))
        IconButton(
            onClick = onProfileClick,
            modifier = Modifier.size(42.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(42.dp)
                    .clip(CircleShape)
                    .background(MaterialTheme.colorScheme.primaryContainer),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_tab_profile),
                    contentDescription = "Profile",
                    tint = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.size(22.dp)
                )
            }
        }
    }
}

@Composable
private fun ChatRow(chat: FakeChat, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .size(48.dp)
                .clip(CircleShape)
                .background(chat.avatarColor),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = chat.initials,
                style = MaterialTheme.typography.labelLarge,
                color = Color.White
            )
        }

        Spacer(modifier = Modifier.width(12.dp))

        Column(modifier = Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                PingletText(
                    text = chat.name,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Text(
                    text = chat.time,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Spacer(modifier = Modifier.height(2.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                PingletText(
                    text = chat.message,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                if (chat.unreadCount > 0) {
                    Spacer(modifier = Modifier.width(8.dp))
                    UnreadCountBadge(chat.unreadCount)
                }
            }
        }
    }
}

@Composable
private fun UnreadCountBadge(count: Int) {
    Box(
        modifier = Modifier
            .size(18.dp)
            .clip(CircleShape)
            .background(PingletViolet),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = count.toString(),
            style = PingletTextStyles.unreadBadge,
            color = Color.White
        )
    }
}

private data class FakeChat(
    val name: String,
    val message: String,
    val time: String,
    val avatarColor: Color,
    val unreadCount: Int = 0
) {
    val initials: String
        get() = name
            .split(' ')
            .take(2)
            .mapNotNull { it.firstOrNull() }
            .joinToString("")
}

private val fakeChats = listOf(
    FakeChat(
        name = "Maya Patel",
        message = "That works for me — see you at 6!",
        time = "9:41",
        avatarColor = Color(0xFF6C4AB6),
        unreadCount = 2
    ),
    FakeChat(
        name = "Arjun Mehta",
        message = "Sent the design files over.",
        time = "9:18",
        avatarColor = Color(0xFF2E7D6F),
        unreadCount = 1
    ),
    FakeChat(
        name = "Sofia Rossi",
        message = "The photos look amazing 😍",
        time = "8:52",
        avatarColor = Color(0xFFB04A5A)
    ),
    FakeChat(
        name = "Liam Chen",
        message = "Can you send the invite again?",
        time = "8:30",
        avatarColor = Color(0xFF3C6E9E)
    ),
    FakeChat(
        name = "Priya Nair",
        message = "कल लंच करें? See you at 1 😊",
        time = "Yesterday",
        avatarColor = Color(0xFF8A5A2B)
    ),
    FakeChat(
        name = "Noah Williams",
        message = "Haha, that was a good one.",
        time = "Yesterday",
        avatarColor = Color(0xFF5E6B3A)
    ),
    FakeChat(
        name = "Emma Garcia",
        message = "I'll call you after the meeting.",
        time = "Yesterday",
        avatarColor = Color(0xFF7A3E8C)
    ),
    FakeChat(
        name = "Rohan Kapoor",
        message = "Thanks for the help earlier!",
        time = "Mon",
        avatarColor = Color(0xFF2F5D8A)
    ),
    FakeChat(
        name = "Olivia Brown",
        message = "New playlist is live 🎧",
        time = "Mon",
        avatarColor = Color(0xFFA34A7A)
    ),
    FakeChat(
        name = "Kenji Tanaka",
        message = "See you at the studio.",
        time = "Mon",
        avatarColor = Color(0xFF4B6B5A)
    ),
    FakeChat(
        name = "Aisha Khan",
        message = "Just landed. Will text soon.",
        time = "Sun",
        avatarColor = Color(0xFF8A4B4B)
    ),
    FakeChat(
        name = "Lucas Silva",
        message = "The build passed on the first try!",
        time = "Sun",
        avatarColor = Color(0xFF4A5B8C)
    ),
    FakeChat(
        name = "Nina Petrova",
        message = "Sending the notes now.",
        time = "Sun",
        avatarColor = Color(0xFF6B4B8A)
    ),
    FakeChat(
        name = "Daniel Kim",
        message = "Let's catch up next week.",
        time = "Sat",
        avatarColor = Color(0xFF2F6B6B)
    ),
    FakeChat(
        name = "Zara Ali",
        message = "Happy birthday! 🎉",
        time = "Sat",
        avatarColor = Color(0xFF9A5A3A)
    ),
    FakeChat(
        name = "Mateo Lopez",
        message = "The coffee place is closed today.",
        time = "Fri",
        avatarColor = Color(0xFF5A5A8C)
    ),
    FakeChat(
        name = "Grace Lee",
        message = "Got the tickets!",
        time = "Fri",
        avatarColor = Color(0xFF3A6B4A)
    ),
    FakeChat(
        name = "Ethan Wright",
        message = "Sounds like a plan.",
        time = "Thu",
        avatarColor = Color(0xFF6B3A4A)
    )
)
