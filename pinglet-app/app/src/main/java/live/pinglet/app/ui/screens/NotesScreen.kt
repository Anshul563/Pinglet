package live.pinglet.app.ui.screens

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import live.pinglet.app.R

@Composable
fun NotesScreen(modifier: Modifier = Modifier) {
    EmptyState(
        iconRes = R.drawable.ic_tab_notes,
        title = stringResource(R.string.notes_empty_title),
        subtitle = stringResource(R.string.notes_empty_subtitle),
        modifier = modifier
            .fillMaxSize()
            .statusBarsPadding()
    )
}
