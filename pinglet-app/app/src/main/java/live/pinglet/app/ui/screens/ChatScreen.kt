package live.pinglet.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.Image
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import android.graphics.BitmapFactory
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import live.pinglet.app.R
import live.pinglet.app.chat.ChatApi
import live.pinglet.app.chat.ChatConversation
import live.pinglet.app.chat.ChatMessage
import live.pinglet.app.chat.ChatSocketEvent
import live.pinglet.app.ui.components.PingMascot
import live.pinglet.app.ui.components.PingState
import okhttp3.WebSocket
import kotlin.math.roundToInt
import java.util.UUID

@Composable
fun ChatScreen(
    conversation: ChatConversation,
    chatApi: ChatApi,
    onBackClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    var draft by rememberSaveable { mutableStateOf("") }
    var messages by remember(conversation.id) {
        mutableStateOf(emptyList<ChatMessage>())
    }
    var socket by remember(conversation.id) { mutableStateOf<WebSocket?>(null) }
    var currentUserId by remember(conversation.id) { mutableStateOf<String?>(null) }
    var connectionStatus by remember(conversation.id) { mutableStateOf("Connecting") }
    var errorMessage by remember(conversation.id) { mutableStateOf<String?>(null) }
    var isPeerOnline by remember(conversation.id) { mutableStateOf(false) }
    var isPeerTyping by remember(conversation.id) { mutableStateOf(false) }
    val context = LocalContext.current
    val density = LocalDensity.current
    var mascotDragX by rememberSaveable(conversation.id) { mutableIntStateOf(0) }
    var mascotDragY by rememberSaveable(conversation.id) { mutableIntStateOf(0) }
    val pingletLogo = remember(context) {
        runCatching {
            context.assets.open("Pinglet.png").use { stream ->
                BitmapFactory.decodeStream(stream)?.asImageBitmap()
            }
        }.getOrNull()
    }
    val listState = rememberLazyListState()

    fun sendMessage() {
        val message = draft.trim()
        val activeSocket = socket
        if (message.isNotEmpty() && activeSocket != null) {
            val sent = activeSocket.send(
                buildJsonObject {
                    put("type", "message")
                    put("clientMessageId", UUID.randomUUID().toString())
                    put("text", message)
                }.toString()
            )
            if (sent) {
                errorMessage = null
                draft = ""
            } else {
                errorMessage = "Message could not be sent. Reconnecting…"
            }
        } else if (message.isNotEmpty()) {
            errorMessage = "Not connected. Your message was not sent."
        }
    }

    LaunchedEffect(conversation.id) {
        currentUserId = chatApi.currentUserId()
    }

    LaunchedEffect(conversation.id) {
        var retryDelay = 1_000L
        while (isActive) {
            val disconnected = CompletableDeferred<Unit>()
            try {
                connectionStatus = "Connecting"
                val activeSocket = chatApi.connect(conversation.id) { event ->
                    when (event) {
                        ChatSocketEvent.Connected -> {
                            connectionStatus = "Connected"
                            errorMessage = null
                            retryDelay = 1_000L
                        }
                        is ChatSocketEvent.Message -> {
                            messages = (messages + event.value)
                                .distinctBy(ChatMessage::id)
                                .sortedBy(ChatMessage::createdAt)
                        }
                        is ChatSocketEvent.PresenceSnapshot -> {
                            isPeerOnline = conversation.participant.id in event.onlineUserIds
                        }
                        is ChatSocketEvent.Presence -> {
                            if (event.userId == conversation.participant.id) {
                                isPeerOnline = event.online
                                if (!event.online) isPeerTyping = false
                            }
                        }
                        is ChatSocketEvent.Typing -> {
                            if (event.userId == conversation.participant.id) {
                                isPeerTyping = event.isTyping
                            }
                        }
                        is ChatSocketEvent.Error -> errorMessage = event.message
                        is ChatSocketEvent.Disconnected -> {
                            connectionStatus = "Reconnecting"
                            errorMessage = event.message
                            disconnected.complete(Unit)
                        }
                    }
                }
                socket = activeSocket
                val history = chatApi.getMessages(conversation.id)
                messages = (messages + history)
                    .distinctBy(ChatMessage::id)
                    .sortedBy(ChatMessage::createdAt)
                disconnected.await()
            } catch (error: Exception) {
                connectionStatus = "Reconnecting"
                errorMessage = error.message ?: "Chat connection failed"
            } finally {
                socket?.close(1000, "Chat screen closed")
                socket = null
            }
            delay(retryDelay)
            retryDelay = (retryDelay * 2).coerceAtMost(15_000L)
        }
    }

    LaunchedEffect(draft, socket) {
        val activeSocket = socket ?: return@LaunchedEffect
        if (draft.isNotBlank()) {
            activeSocket.send(
                buildJsonObject {
                    put("type", "typing")
                    put("isTyping", true)
                }.toString()
            )
            delay(900)
        }
        activeSocket.send(
            buildJsonObject {
                put("type", "typing")
                put("isTyping", false)
            }.toString()
        )
    }

    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) {
            listState.animateScrollToItem(messages.lastIndex)
        }
    }

    BoxWithConstraints(
        modifier = modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        val mascotSize = 72.dp
        val mascotSizePx = with(density) { mascotSize.roundToPx() }
        val screenWidthPx = with(density) { maxWidth.roundToPx() }
        val screenHeightPx = with(density) { maxHeight.roundToPx() }
        val marginPx = with(density) { 12.dp.roundToPx() }
        val topPositionPx = with(density) { 84.dp.roundToPx() }
        val bottomReservedPx = with(density) { 92.dp.roundToPx() }
        val baseX = screenWidthPx - mascotSizePx - marginPx

        Column(
            modifier = Modifier
                .fillMaxSize()
                .imePadding()
                .navigationBarsPadding()
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .statusBarsPadding()
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = onBackClick) {
                    Icon(
                        painter = painterResource(R.drawable.ic_arrow_back),
                        contentDescription = stringResource(R.string.navigate_back)
                    )
                }
                Box(
                    modifier = Modifier
                        .size(42.dp)
                        .clip(CircleShape)
                        .background(MaterialTheme.colorScheme.primaryContainer),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = conversation.participant.displayName
                            .split(' ')
                            .take(2)
                            .mapNotNull { it.firstOrNull() }
                            .joinToString("")
                            .ifBlank { "@" },
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                        style = MaterialTheme.typography.titleSmall
                    )
                }
                Spacer(modifier = Modifier.width(12.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = conversation.participant.displayName,
                        style = MaterialTheme.typography.titleMedium
                    )
                    Text(
                        text = when {
                            isPeerTyping -> "Typing…"
                            isPeerOnline -> "Online"
                            connectionStatus == "Connected" -> "@${conversation.participant.username}"
                            else -> connectionStatus
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                IconButton(onClick = {}) {
                    Icon(
                        painter = painterResource(R.drawable.ic_three_dot),
                        contentDescription = stringResource(
                            R.string.chat_call,
                            conversation.participant.displayName
                        )
                    )
                }
            }

            errorMessage?.let { message ->
                Text(
                    text = message,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.labelSmall
                )
            }

            if (messages.isEmpty()) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .padding(24.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = stringResource(
                            R.string.chat_start_message,
                            conversation.participant.displayName
                        ),
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            } else {
                LazyColumn(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp),
                    state = listState,
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(
                        vertical = 16.dp
                    ),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    itemsIndexed(messages, key = { _, message -> message.id }) { _, message ->
                        val isMine = message.senderId == currentUserId
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = if (isMine) {
                                Arrangement.End
                            } else {
                                Arrangement.Start
                            }
                        ) {
                            Text(
                                text = message.text,
                                modifier = Modifier
                                    .clip(
                                        RoundedCornerShape(
                                            topStart = 20.dp,
                                            topEnd = 20.dp,
                                            bottomStart = if (isMine) 20.dp else 4.dp,
                                            bottomEnd = if (isMine) 4.dp else 20.dp
                                        )
                                    )
                                    .background(
                                        if (isMine) MaterialTheme.colorScheme.primary
                                        else MaterialTheme.colorScheme.surfaceVariant
                                    )
                                    .padding(horizontal = 16.dp, vertical = 11.dp),
                                color = if (isMine) Color.White
                                else MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }

            AnimatedVisibility(
                visible = isPeerTyping,
                enter = fadeIn(tween(160)) + expandVertically(
                    animationSpec = tween(200, easing = FastOutSlowInEasing)
                ),
                exit = fadeOut(tween(120)) + shrinkVertically(
                    animationSpec = tween(160, easing = FastOutSlowInEasing)
                )
            ) {
                TypingIndicator(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 16.dp, end = 16.dp, bottom = 8.dp),
                    contactName = conversation.participant.displayName
                )
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 12.dp, end = 12.dp, top = 8.dp, bottom = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(
                    onClick = {},
                    modifier = Modifier
                        .size(48.dp)
                        .clip(CircleShape)
                        .background(MaterialTheme.colorScheme.surfaceVariant)
                ) {
                    Icon(
                        painter = painterResource(R.drawable.ic_plus_circle),
                        contentDescription = stringResource(R.string.chat_add_attachment),
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(24.dp)
                    )
                }
                Spacer(modifier = Modifier.width(8.dp))
                Row(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .height(48.dp)
                        .clip(CircleShape)
                        .background(MaterialTheme.colorScheme.surfaceVariant)
                        .padding(start = 14.dp, end = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    BasicTextField(
                        value = draft,
                        onValueChange = { draft = it.take(4000) },
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxHeight(),
                        singleLine = true,
                        textStyle = MaterialTheme.typography.bodyLarge.copy(
                            color = MaterialTheme.colorScheme.onSurface
                        ),
                        decorationBox = { innerTextField ->
                            Box(
                                modifier = Modifier.fillMaxSize(),
                                contentAlignment = Alignment.CenterStart
                            ) {
                                if (draft.isEmpty()) {
                                    Text(
                                        text = stringResource(R.string.chat_message_hint),
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        style = MaterialTheme.typography.bodyLarge
                                    )
                                }
                                innerTextField()
                            }
                        },
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                        keyboardActions = KeyboardActions(onSend = { sendMessage() })
                    )
                    IconButton(onClick = {}, modifier = Modifier.size(40.dp)) {
                        if (pingletLogo != null) {
                            Image(
                                bitmap = pingletLogo,
                                contentDescription = stringResource(R.string.app_name),
                                modifier = Modifier.size(34.dp),
                                contentScale = ContentScale.Fit
                            )
                        } else {
                            Icon(
                                painter = painterResource(R.drawable.ic_tab_chats),
                                contentDescription = stringResource(R.string.app_name),
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(24.dp)
                            )
                        }
                    }

                }

                Spacer(modifier = Modifier.width(8.dp))
                IconButton(
                    onClick = { sendMessage() },
                    enabled = draft.isNotBlank(),
                    modifier = Modifier
                        .size(48.dp)
                        .clip(CircleShape)
                        .background(
                            if (draft.isNotBlank()) MaterialTheme.colorScheme.primary
                            else MaterialTheme.colorScheme.surfaceVariant
                        )
                ) {
                    Icon(
                        painter = painterResource(R.drawable.ic_tab_chats),
                        contentDescription = stringResource(R.string.chat_send),
                        tint = if (draft.isNotBlank()) Color.White
                        else MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(21.dp)
                    )
                }
            }

        }

        PingMascot(
            state = PingState.Idle,
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(top = 84.dp, end = 12.dp)
                .offset { IntOffset(mascotDragX, mascotDragY) }
                .pointerInput(screenWidthPx, screenHeightPx, mascotSizePx) {
                    detectDragGestures { change, dragAmount ->
                        change.consume()
                        val minX = marginPx - baseX
                        val maxX = screenWidthPx - marginPx - mascotSizePx - baseX
                        val minY = marginPx - topPositionPx
                        val maxY = screenHeightPx - bottomReservedPx -
                            mascotSizePx - topPositionPx
                        mascotDragX = (mascotDragX + dragAmount.x.roundToInt())
                            .coerceIn(minX, maxX.coerceAtLeast(minX))
                        mascotDragY = (mascotDragY + dragAmount.y.roundToInt())
                            .coerceIn(minY, maxY.coerceAtLeast(minY))
                    }
                },
            size = mascotSize
        )
    }
}

@Composable
private fun TypingIndicator(
    contactName: String,
    modifier: Modifier = Modifier
) {
    val dotColor = MaterialTheme.colorScheme.onSurfaceVariant
    val typingDescription = stringResource(R.string.chat_typing_indicator, contactName)
    Row(
        modifier = modifier,
        horizontalArrangement = Arrangement.Start,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            modifier = Modifier
                .clip(
                    RoundedCornerShape(
                        topStart = 20.dp,
                        topEnd = 20.dp,
                        bottomStart = 4.dp,
                        bottomEnd = 20.dp
                    )
                )
                .background(MaterialTheme.colorScheme.surfaceVariant)
                .padding(horizontal = 12.dp, vertical = 13.dp),
            horizontalArrangement = Arrangement.spacedBy(2.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            TypingDot(phase = 0, color = dotColor)
            TypingDot(phase = 1, color = dotColor)
            TypingDot(phase = 2, color = dotColor)
        }
        Spacer(Modifier.width(8.dp))
        Text(
            text = typingDescription,
            modifier = Modifier.semantics {
                contentDescription = typingDescription
            },
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.labelSmall
        )
    }
}

@Composable
private fun TypingDot(phase: Int, color: Color) {
    val transition = rememberInfiniteTransition(label = "typing dot $phase")
    val bounce by transition.animateFloat(
        initialValue = 0f,
        targetValue = 4f,
        animationSpec = infiniteRepeatable(
            animation = tween(
                durationMillis = 420,
                delayMillis = phase * 120,
                easing = FastOutSlowInEasing
            ),
            repeatMode = RepeatMode.Reverse
        ),
        label = "typing dot bounce $phase"
    )
    val alpha by transition.animateFloat(
        initialValue = 0.4f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(
                durationMillis = 420,
                delayMillis = phase * 120,
                easing = FastOutSlowInEasing
            ),
            repeatMode = RepeatMode.Reverse
        ),
        label = "typing dot alpha $phase"
    )
    Box(
        modifier = Modifier
            .padding(horizontal = 2.dp)
            .size(6.dp)
            .graphicsLayer {
                translationY = -bounce * density
                this.alpha = alpha
            }
            .clip(CircleShape)
            .background(color)
    )
}
