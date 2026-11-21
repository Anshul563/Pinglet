package live.pinglet.app.ui.screens

import android.database.ContentObserver
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.flow.first
import live.pinglet.app.R
import live.pinglet.app.ui.components.NoteCard
import live.pinglet.app.ui.components.PingMascot
import live.pinglet.app.ui.components.PingState
import live.pinglet.app.ui.model.Note
import live.pinglet.app.ui.model.NoteAction
import live.pinglet.app.ui.theme.Outfit
import live.pinglet.app.ui.theme.PingletTheme

private val DarkNoteCard = Color(0xFF2A1B42)

@Composable
fun NotesScreen(
    notes: List<Note>,
    onNoteClick: (Note) -> Unit,
    onAddClick: () -> Unit,
    onNoteLongClick: (Note, NoteAction) -> Unit,
    modifier: Modifier = Modifier,
    isLoading: Boolean = false
) {
    val gridState = rememberLazyGridState()
    var initialVisibleNoteIds by remember { mutableStateOf<Set<String>>(emptySet()) }
    val context = LocalContext.current
    var systemAnimationsEnabled by remember(context) {
        mutableStateOf(
            Settings.Global.getFloat(
                context.contentResolver,
                Settings.Global.ANIMATOR_DURATION_SCALE,
                1f
            ) != 0f
        )
    }
    val bottomInset = WindowInsets.navigationBars
        .asPaddingValues()
        .calculateBottomPadding()

    DisposableEffect(context) {
        val observer = object : ContentObserver(Handler(Looper.getMainLooper())) {
            override fun onChange(selfChange: Boolean) {
                systemAnimationsEnabled = Settings.Global.getFloat(
                    context.contentResolver,
                    Settings.Global.ANIMATOR_DURATION_SCALE,
                    1f
                ) != 0f
            }
        }
        context.contentResolver.registerContentObserver(
            Settings.Global.getUriFor(Settings.Global.ANIMATOR_DURATION_SCALE),
            false,
            observer
        )
        onDispose { context.contentResolver.unregisterContentObserver(observer) }
    }

    LaunchedEffect(isLoading, notes.isEmpty(), gridState) {
        if (!isLoading && notes.isNotEmpty() && initialVisibleNoteIds.isEmpty()) {
            initialVisibleNoteIds = snapshotFlow {
                gridState.layoutInfo.visibleItemsInfo.mapNotNull { item ->
                    item.key as? String
                }
            }.first { it.isNotEmpty() }.toSet()
        }
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .statusBarsPadding()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(64.dp)
                .padding(start = 16.dp, end = 16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = stringResource(R.string.tab_notes),
                modifier = Modifier.weight(1f),
                color = MaterialTheme.colorScheme.onBackground,
                fontFamily = Outfit,
                fontSize = 24.sp,
                fontWeight = FontWeight.SemiBold
            )
            IconButton(
                onClick = onAddClick,
                modifier = Modifier.size(48.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .border(1.dp, MaterialTheme.colorScheme.onBackground, CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        painter = painterResource(R.drawable.ic_phosphor_plus),
                        contentDescription = stringResource(R.string.notes_add),
                        tint = Color(0xFFA828F5),
                        modifier = Modifier.size(20.dp)
                    )
                }
            }
        }

        if (!isLoading && notes.isEmpty()) {
            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .padding(bottom = 96.dp + bottomInset),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                PingMascot(state = PingState.Wave, size = 160.dp)
                Text(
                    text = stringResource(R.string.notes_empty_message),
                    modifier = Modifier.padding(horizontal = 32.dp, vertical = 16.dp),
                    color = MaterialTheme.colorScheme.onBackground,
                    fontFamily = Outfit,
                    style = MaterialTheme.typography.bodyLarge
                )
            }
        } else {
            val displayCount = if (isLoading) 9 else notes.size
            val shimmerTransition = rememberInfiniteTransition(label = "note shimmer")
            val shimmerProgress = shimmerTransition.animateFloat(
                initialValue = 0f,
                targetValue = 1f,
                animationSpec = infiniteRepeatable(
                    animation = tween(900, easing = FastOutSlowInEasing),
                    repeatMode = RepeatMode.Reverse
                ),
                label = "note shimmer alpha"
            )

            LazyVerticalGrid(
                columns = GridCells.Fixed(3),
                state = gridState,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                contentPadding = PaddingValues(
                    start = 16.dp,
                    end = 16.dp,
                    top = 8.dp,
                    bottom = 96.dp + bottomInset
                ),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                if (isLoading) {
                    items(displayCount) {
                        NoteCardSkeleton(progress = shimmerProgress)
                    }
                } else {
                    itemsIndexed(notes, key = { _, note -> note.id }) { index, note ->
                        NoteCard(
                            note = note,
                            onClick = { onNoteClick(note) },
                            onAction = { action -> onNoteLongClick(note, action) },
                            enterDelayMillis = if (
                                systemAnimationsEnabled &&
                                    (initialVisibleNoteIds.isEmpty() ||
                                        note.id in initialVisibleNoteIds)
                            ) {
                                (index * 35).coerceAtMost(280)
                            } else {
                                null
                            }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun NoteCardSkeleton(progress: androidx.compose.runtime.State<Float>) {
    val isDark = MaterialTheme.colorScheme.background.luminance() < 0.5f
    val skeletonColor = if (isDark) DarkNoteCard else Color(0xFFF0E6FA)
    val shimmerBrush = remember {
        Brush.horizontalGradient(
            listOf(Color.Transparent, Color.White.copy(alpha = 0.14f), Color.Transparent)
        )
    }

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .aspectRatio(0.74f)
            .clip(RoundedCornerShape(16.dp))
            .background(skeletonColor)
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer {
                    translationX = (progress.value * 2f - 1f) * size.width
                }
                .background(shimmerBrush)
        )
    }
}

private val PreviewNotes = List(12) { index ->
    Note(
        id = "preview-$index",
        preview = listOf(
            "A little reminder to slow down and notice the good things around us.",
            "Weekend idea: coffee, a long walk, and absolutely no plans.",
            "Thanks for making yesterday feel a little brighter."
        )[index % 3],
        imageUrl = if (index == 2 || index == 7) "placeholder" else null,
        authorName = listOf("Maya Chen", "Arjun Rao", "Sam Lee")[index % 3],
        timeAgo = listOf("4h ago", "Yesterday", "2d ago")[index % 3],
        isShared = index % 4 == 0
    )
}

@Preview(name = "Notes - light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun NotesLightPreview() {
    PingletTheme(darkTheme = false) {
        NotesScreen(
            notes = PreviewNotes,
            onNoteClick = {},
            onAddClick = {},
            onNoteLongClick = { _, _ -> }
        )
    }
}

@Preview(name = "Notes - dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun NotesDarkPreview() {
    PingletTheme(darkTheme = true) {
        NotesScreen(
            notes = PreviewNotes,
            onNoteClick = {},
            onAddClick = {},
            onNoteLongClick = { _, _ -> }
        )
    }
}

@Preview(name = "Notes - empty", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun NotesEmptyPreview() {
    PingletTheme {
        NotesScreen(
            notes = emptyList(),
            onNoteClick = {},
            onAddClick = {},
            onNoteLongClick = { _, _ -> }
        )
    }
}
