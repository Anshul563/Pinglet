package live.pinglet.app.ui.components

import android.os.SystemClock
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import live.pinglet.app.ui.theme.PingletTheme

@Composable
private fun PingMascotGallery() {
    var demoState by remember { mutableStateOf(PingState.Idle) }
    var happyTrigger by remember { mutableIntStateOf(0) }
    var lastActivity by remember { mutableLongStateOf(SystemClock.elapsedRealtime()) }

    LaunchedEffect(lastActivity) {
        delay(60_000L)
        if (SystemClock.elapsedRealtime() - lastActivity >= 60_000L) {
            demoState = PingState.Sleeping
        }
    }

    fun trigger(state: PingState) {
        demoState = state
        lastActivity = SystemClock.elapsedRealtime()
        if (state == PingState.Happy) happyTrigger++
    }

    Surface(
        modifier = Modifier.fillMaxSize(),
        color = MaterialTheme.colorScheme.background
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 16.dp, vertical = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = "Meet Ping",
                style = MaterialTheme.typography.headlineMedium,
                color = MaterialTheme.colorScheme.onBackground
            )
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                contentAlignment = Alignment.Center
            ) {
                key(happyTrigger) {
                    PingMascot(
                        state = demoState,
                        size = 152.dp
                    )
                }
            }
            Button(onClick = { trigger(PingState.Happy) }) {
                Text("Trigger Happy")
            }
            Spacer(modifier = Modifier.height(16.dp))
            Text(
                text = "Every state",
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onBackground
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                PingState.entries.forEach { state ->
                    Column(
                        modifier = Modifier.weight(1f),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        PingMascot(state = state, size = 54.dp)
                        Text(
                            text = state.name,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                    }
                }
            }
            Spacer(modifier = Modifier.height(16.dp))
            Text(
                text = "Chat event example",
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onBackground
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Button(
                    onClick = { trigger(PingState.Happy) },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("New message")
                }
                Button(
                    onClick = { trigger(PingState.Typing) },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Friend typing")
                }
            }
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Button(
                    onClick = { trigger(PingState.Sleeping) },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Do Not Disturb")
                }
                Button(
                    onClick = { trigger(PingState.Wave) },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Empty chat list")
                }
            }
        }
    }
}

@Preview(name = "Ping mascot - light", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun PingMascotLightPreview() {
    PingletTheme(darkTheme = false) {
        PingMascotGallery()
    }
}

@Preview(name = "Ping mascot - dark", showBackground = true, widthDp = 393, heightDp = 852)
@Composable
private fun PingMascotDarkPreview() {
    PingletTheme(darkTheme = true) {
        PingMascotGallery()
    }
}
