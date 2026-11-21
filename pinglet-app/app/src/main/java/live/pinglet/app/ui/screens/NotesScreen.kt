package live.pinglet.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import live.pinglet.app.R

private val NotesCanvas = Color(0xFF1B1B1B)
private val NotesInk = Color(0xFFE0E0E0)

@Composable
fun NotesScreen(modifier: Modifier = Modifier) {
    val notes = remember {
        mutableStateListOf<String>().apply {
            repeat(12) { add("") }
        }
    }
    var draft by rememberSaveable { mutableStateOf("") }
    val bottomInset = WindowInsets.navigationBars
        .asPaddingValues()
        .calculateBottomPadding()

    fun addNote() {
        val note = draft.trim()
        if (note.isNotEmpty()) {
            notes.add(0, note)
            draft = ""
        } else {
            notes.add(0, "")
        }
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(NotesCanvas)
            .statusBarsPadding()
            .padding(horizontal = 24.dp)
            .padding(bottom = 94.dp + bottomInset)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(76.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = stringResource(R.string.tab_notes),
                modifier = Modifier.weight(1f),
                color = NotesInk,
                fontFamily = FontFamily.Cursive,
                fontSize = 32.sp
            )
            Box(
                modifier = Modifier
                    .size(42.dp)
                    .border(1.dp, NotesInk, CircleShape)
                    .clickable(onClick = ::addNote),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_plus_circle),
                    contentDescription = stringResource(R.string.notes_add),
                    tint = NotesInk,
                    modifier = Modifier.size(24.dp)
                )
            }
        }

        LazyVerticalGrid(
            columns = GridCells.Fixed(3),
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            contentPadding = PaddingValues(top = 8.dp, bottom = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            items(notes.size) { index ->
                val newNoteLabel = stringResource(R.string.notes_new_note)
                NoteCard(
                    note = notes[index],
                    onClick = {
                        if (notes[index].isEmpty()) {
                            notes[index] = newNoteLabel
                        }
                    }
                )
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(28.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            BasicTextField(
                value = draft,
                onValueChange = { draft = it },
                modifier = Modifier
                    .weight(1f)
                    .height(48.dp)
                    .border(1.dp, NotesInk, MaterialTheme.shapes.small)
                    .padding(horizontal = 12.dp),
                singleLine = true,
                textStyle = MaterialTheme.typography.bodyMedium.copy(color = NotesInk),
                decorationBox = { innerTextField ->
                    Box(contentAlignment = Alignment.CenterStart) {
                        if (draft.isEmpty()) {
                            Text(
                                text = stringResource(R.string.notes_input_hint),
                                color = NotesInk.copy(alpha = 0.6f),
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }
                        innerTextField()
                    }
                },
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                keyboardActions = KeyboardActions(onSend = { addNote() })
            )

            IconButton(
                onClick = ::addNote,
                modifier = Modifier
                    .size(48.dp)
                    .border(1.dp, NotesInk, MaterialTheme.shapes.small)
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_tab_add),
                    contentDescription = stringResource(R.string.notes_add),
                    tint = NotesInk,
                    modifier = Modifier.size(22.dp)
                )
            }
        }
    }
}

@Composable
private fun NoteCard(
    note: String,
    onClick: () -> Unit
) {
    val preview = stringResource(R.string.notes_preview)
    val author = stringResource(R.string.notes_author)
    val time = stringResource(R.string.notes_time)
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .aspectRatio(0.74f)
            .border(1.dp, NotesInk.copy(alpha = 0.9f))
            .clickable(onClick = onClick)
            .padding(6.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = note.ifEmpty { preview },
                color = NotesInk.copy(alpha = 0.88f),
                fontFamily = FontFamily.Cursive,
                fontSize = 18.sp,
                modifier = Modifier.rotate(-32f)
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.End,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(horizontalAlignment = Alignment.End) {
                Text(
                    text = author,
                    color = NotesInk,
                    fontSize = 6.sp,
                    lineHeight = 7.sp
                )
                Text(
                    text = time,
                    color = NotesInk.copy(alpha = 0.75f),
                    fontSize = 6.sp,
                    lineHeight = 7.sp
                )
            }
            Spacer(modifier = Modifier.width(4.dp))
            Box(
                modifier = Modifier
                    .size(18.dp)
                    .border(1.dp, NotesInk, CircleShape)
            )
        }
    }
}
