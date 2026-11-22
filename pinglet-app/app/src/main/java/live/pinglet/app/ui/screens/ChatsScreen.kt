package live.pinglet.app.ui.screens

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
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
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import live.pinglet.app.R
import live.pinglet.app.chat.ChatApi
import live.pinglet.app.chat.ChatConversation
import live.pinglet.app.chat.ChatUser
import live.pinglet.app.ui.components.PingletText
import live.pinglet.app.ui.theme.PingletTextStyles
import live.pinglet.app.ui.theme.PingletViolet

@Composable
fun ChatsScreen(
    chatApi: ChatApi?,
    modifier: Modifier = Modifier,
    searchMode: Boolean = false,
    noticeMessage: String? = null,
    onProfileClick: () -> Unit = {},
    onSearchClick: () -> Unit = {},
    onChatClick: (ChatConversation) -> Unit = {}
) {
    var searchQuery by rememberSaveable { mutableStateOf("") }
    var conversations by remember { mutableStateOf<List<ChatConversation>>(emptyList()) }
    var users by remember { mutableStateOf<List<ChatUser>>(emptyList()) }
    var isLoadingChats by remember { mutableStateOf(true) }
    var isSearching by remember { mutableStateOf(false) }
    var openingUsername by remember { mutableStateOf<String?>(null) }
    var chatsError by remember { mutableStateOf<String?>(null) }
    var searchError by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val navBarInset = WindowInsets.navigationBars
        .asPaddingValues()
        .calculateBottomPadding()

    LaunchedEffect(chatApi) {
        if (chatApi == null) {
            chatsError = "Chat service is unavailable"
            isLoadingChats = false
            return@LaunchedEffect
        }
        try {
            conversations = chatApi.getConversations()
            chatsError = null
        } catch (error: Exception) {
            chatsError = error.message ?: "Could not load your chats"
        } finally {
            isLoadingChats = false
        }
    }

    LaunchedEffect(searchMode, searchQuery, chatApi) {
        val query = searchQuery.trim().removePrefix("@").lowercase()
        users = emptyList()
        searchError = null
        if (!searchMode || query.length < MIN_SEARCH_LENGTH || chatApi == null) {
            isSearching = false
            return@LaunchedEffect
        }

        delay(300)
        isSearching = true
        try {
            users = chatApi.searchUsers(query)
        } catch (error: CancellationException) {
            throw error
        } catch (error: Exception) {
            searchError = error.message ?: "Could not search usernames"
        } finally {
            isSearching = false
        }
    }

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
                searchMode = searchMode,
                onProfileClick = onProfileClick,
                onSearchClick = onSearchClick
            )
            if (searchMode) {
                Spacer(modifier = Modifier.height(12.dp))
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it.take(30) },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    placeholder = { Text(stringResource(R.string.search_chats_hint)) },
                    leadingIcon = {
                        Text(
                            text = "@",
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    },
                    shape = CircleShape,
                    colors = TextFieldDefaults.colors(
                        unfocusedContainerColor = MaterialTheme.colorScheme.surface,
                        focusedContainerColor = MaterialTheme.colorScheme.surface
                    )
                )
                Text(
                    text = if (searchQuery.trim().removePrefix("@").length < MIN_SEARCH_LENGTH) {
                        stringResource(R.string.search_username_minimum)
                    } else {
                        stringResource(R.string.search_username_hint)
                    },
                    modifier = Modifier.padding(start = 16.dp, top = 4.dp),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelSmall
                )
            }
            Spacer(modifier = Modifier.height(16.dp))
            noticeMessage?.let { message -> ErrorMessage(message) }
        }

        if (searchMode) {
            when {
                searchError != null -> item {
                    ErrorMessage(searchError.orEmpty())
                }
                isSearching -> item {
                    LoadingMessage()
                }
                searchQuery.trim().removePrefix("@").length >= MIN_SEARCH_LENGTH &&
                    users.isEmpty() -> item {
                    EmptyMessage(stringResource(R.string.search_no_users))
                }
                else -> items(users, key = { it.id }) { user ->
                    UserRow(
                        user = user,
                        isOpening = openingUsername == user.username,
                        onClick = {
                            val api = chatApi ?: return@UserRow
                            if (openingUsername != null) return@UserRow
                            scope.launch {
                                openingUsername = user.username
                                try {
                                    val conversation = api.openDirectChat(user.username)
                                    conversations = (
                                        listOf(conversation) +
                                            conversations.filterNot { it.id == conversation.id }
                                        ).take(50)
                                    onChatClick(conversation)
                                } catch (error: Exception) {
                                    searchError =
                                        error.message ?: "Could not open this conversation"
                                } finally {
                                    openingUsername = null
                                }
                            }
                        }
                    )
                    HorizontalDivider(
                        modifier = Modifier.padding(start = 60.dp),
                        color = MaterialTheme.colorScheme.outline.copy(alpha = 0.14f)
                    )
                }
            }
        } else {
            when {
                chatsError != null -> item {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        ErrorMessage(chatsError.orEmpty())
                        TextButton(onClick = {
                            scope.launch {
                                isLoadingChats = true
                                try {
                                    conversations = chatApi?.getConversations().orEmpty()
                                    chatsError = null
                                } catch (error: Exception) {
                                    chatsError = error.message ?: "Could not load your chats"
                                } finally {
                                    isLoadingChats = false
                                }
                            }
                        }) {
                            Text(stringResource(R.string.retry))
                        }
                    }
                }
                isLoadingChats -> item { LoadingMessage() }
                conversations.isEmpty() -> item {
                    EmptyMessage(stringResource(R.string.chats_empty))
                }
                else -> items(conversations, key = { it.id }) { conversation ->
                    ConversationRow(conversation) { onChatClick(conversation) }
                    HorizontalDivider(
                        modifier = Modifier.padding(start = 60.dp),
                        color = MaterialTheme.colorScheme.outline.copy(alpha = 0.14f)
                    )
                }
            }
        }
    }
}

@Composable
private fun ChatsAppBar(
    searchMode: Boolean,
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
            Image(bitmap = logo, contentDescription = "Pinglet", modifier = Modifier.size(50.dp))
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

        IconButton(onClick = onSearchClick, modifier = Modifier.size(42.dp)) {
            Icon(
                painter = painterResource(
                    if (searchMode) R.drawable.ic_arrow_back else R.drawable.ic_tab_search
                ),
                contentDescription = stringResource(
                    if (searchMode) R.string.navigate_back else R.string.search_users
                ),
                tint = MaterialTheme.colorScheme.onBackground
            )
        }

        IconButton(onClick = {}, modifier = Modifier.size(42.dp)) {
            Icon(
                painter = painterResource(R.drawable.ic_notifications),
                contentDescription = "Notifications",
                tint = MaterialTheme.colorScheme.onBackground
            )
        }

        Spacer(modifier = Modifier.width(4.dp))
        IconButton(onClick = onProfileClick, modifier = Modifier.size(42.dp)) {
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
private fun ConversationRow(conversation: ChatConversation, onClick: () -> Unit) {
    ChatRow(
        title = conversation.participant.displayName,
        subtitle = "@${conversation.participant.username}",
        onClick = onClick
    )
}

@Composable
private fun UserRow(user: ChatUser, isOpening: Boolean, onClick: () -> Unit) {
    ChatRow(
        title = user.displayName,
        subtitle = "@${user.username}",
        onClick = onClick,
        trailing = if (isOpening) {
            { CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp) }
        } else {
            null
        }
    )
}

@Composable
private fun ChatRow(
    title: String,
    subtitle: String,
    onClick: () -> Unit,
    trailing: (@Composable () -> Unit)? = null
) {
    val initials = title.split(' ').take(2).mapNotNull { it.firstOrNull() }.joinToString("")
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
                .background(PingletViolet),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = initials.ifBlank { "@" },
                style = MaterialTheme.typography.labelLarge,
                color = Color.White
            )
        }

        Spacer(modifier = Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            PingletText(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onBackground,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        trailing?.invoke()
    }
}

@Composable
private fun LoadingMessage() {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 32.dp),
        contentAlignment = Alignment.Center
    ) {
        CircularProgressIndicator()
    }
}

@Composable
private fun ErrorMessage(message: String) {
    Text(
        text = message,
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 24.dp),
        color = MaterialTheme.colorScheme.error
    )
}

@Composable
private fun EmptyMessage(message: String) {
    Text(
        text = message,
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 32.dp),
        color = MaterialTheme.colorScheme.onSurfaceVariant
    )
}

private const val MIN_SEARCH_LENGTH = 3
