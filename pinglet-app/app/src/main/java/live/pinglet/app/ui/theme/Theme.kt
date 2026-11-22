package live.pinglet.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val LightColorScheme = lightColorScheme(
    primary = PingletViolet,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFF0D9FF),
    onPrimaryContainer = Color(0xFF2B0A45),
    secondary = Color(0xFF7A5A99),
    onSecondary = Color.White,
    tertiary = Color(0xFFFFD84D),
    onTertiary = Color(0xFF1B1030),
    background = PingletLightBackground,
    onBackground = PingletLightText,
    surface = Color(0xFFF0E6FA),
    onSurface = PingletLightText,
    surfaceVariant = Color(0xFFF0E6FA),
    onSurfaceVariant = PingletLightMuted,
    outline = Color(0xFF8A7899),
    error = Color(0xFFD6264A)
)

private val DarkColorScheme = darkColorScheme(
    // The lighter violet keeps the selected tab above 4.5:1 on the dark glass.
    primary = PingletViolet,
    onPrimary = Color.White,
    primaryContainer = Color(0xFF3D1B5C),
    onPrimaryContainer = Color(0xFFF0D9FF),
    secondary = Color(0xFFFFD84D),
    onSecondary = Color(0xFF1B1030),
    tertiary = Color(0xFFFFD84D),
    onTertiary = Color(0xFF1B1030),
    background = PingletDarkBackground,
    onBackground = PingletDarkText,
    surface = PingletDarkSurface,
    onSurface = PingletDarkText,
    surfaceVariant = Color(0xFF2A1B42),
    onSurfaceVariant = PingletDarkMuted,
    outline = Color(0xFF9B83B6),
    error = Color(0xFFFF5C7A)
)

@Composable
fun PingletTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme,
        typography = Typography,
        content = content
    )
}
