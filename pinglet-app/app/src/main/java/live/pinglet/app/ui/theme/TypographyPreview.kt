package live.pinglet.app.ui.theme

import android.content.res.Configuration
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import live.pinglet.app.ui.components.PingletText

@Preview(
    name = "Typography light",
    showBackground = true,
    backgroundColor = 0xFFFBF5FF,
    heightDp = 1500
)
@Composable
private fun TypographyPreviewLight() {
    PingletTheme(darkTheme = false) { TypographyPreviewContent() }
}

@Preview(
    name = "Typography dark",
    showBackground = true,
    backgroundColor = 0xFF0A0A0A,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
    heightDp = 1500
)
@Composable
private fun TypographyPreviewDark() {
    PingletTheme(darkTheme = true) { TypographyPreviewContent() }
}

@Composable
private fun TypographyPreviewContent() {
    val typography = MaterialTheme.typography

    Surface(
        color = MaterialTheme.colorScheme.background,
        contentColor = MaterialTheme.colorScheme.onBackground
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Text(
                text = "pinglet",
                style = PingletTextStyles.wordmark,
                color = MaterialTheme.colorScheme.primary
            )
            Text(text = "Material 3 roles", style = typography.titleLarge)

            StyleRow("headlineSmall · screen title", typography.headlineSmall, "Welcome to Pinglet")
            StyleRow("titleLarge · section title", typography.titleLarge, "Recent conversations")
            StyleRow("titleMedium · chat name", typography.titleMedium, "Maya Patel")
            StyleRow("titleSmall", typography.titleSmall, "Pinned message")
            StyleRow("bodyLarge · message / input", typography.bodyLarge, "That works for me — see you at 6!")
            StyleRow("bodyMedium · last message", typography.bodyMedium, "Sent the design files over.")
            StyleRow("bodySmall · caption", typography.bodySmall, "Delivered · 9:41")
            StyleRow("labelLarge · button", typography.labelLarge, "Send message")
            StyleRow("labelMedium · bottom nav", typography.labelMedium, "Chats")
            StyleRow("labelSmall · timestamp", typography.labelSmall, "9:41")
            StyleRow("headlineLarge", typography.headlineLarge, "Pinglet")
            StyleRow("headlineMedium", typography.headlineMedium, "Good evening")
            StyleRow("displaySmall", typography.displaySmall, "Aa")
            StyleRow("displayMedium", typography.displayMedium, "Aa")
            StyleRow("displayLarge", typography.displayLarge, "Aa")

            Text(text = "App styles", style = typography.titleLarge)
            StyleRow("wordmark · 28 / 600 / 32", PingletTextStyles.wordmark, "pinglet")
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = "unreadBadge · 11 / 700 / 14",
                    style = typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Box(
                    modifier = Modifier
                        .size(20.dp)
                        .background(PingletViolet, CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "9",
                        style = PingletTextStyles.unreadBadge,
                        color = Color.White
                    )
                }
            }

            Text(text = "Mixed script bubble", style = typography.titleLarge)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        shape = RoundedCornerShape(20.dp)
                    )
                    .padding(14.dp)
            ) {
                PingletText(
                    text = "नमस्ते! 😊 I'll send the files by 5 pm. धन्यवाद!",
                    style = typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}

@Composable
private fun StyleRow(label: String, style: TextStyle, sample: String) {
    Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        PingletText(text = sample, style = style)
    }
}
