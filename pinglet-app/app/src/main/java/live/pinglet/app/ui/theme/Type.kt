package live.pinglet.app.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.sp
import live.pinglet.app.R

val Outfit = FontFamily(
    Font(R.font.outfit_regular, FontWeight.W400),
    Font(R.font.outfit_medium, FontWeight.W500),
    Font(R.font.outfit_semibold, FontWeight.W600),
    Font(R.font.outfit_bold, FontWeight.W700)
)

val NotoSansDevanagari = FontFamily(
    Font(R.font.noto_sans_devanagari_regular, FontWeight.W400),
    Font(R.font.noto_sans_devanagari_medium, FontWeight.W500),
    Font(R.font.noto_sans_devanagari_semibold, FontWeight.W600),
    Font(R.font.noto_sans_devanagari_bold, FontWeight.W700)
)

// Trimming keeps text visually centred inside bubbles, labels, and buttons.
private val PingletLineHeightStyle = LineHeightStyle(
    alignment = LineHeightStyle.Alignment.Center,
    trim = LineHeightStyle.Trim.Both
)

internal fun pingletTextStyle(
    fontSize: TextUnit,
    lineHeight: TextUnit,
    fontWeight: FontWeight,
    letterSpacing: TextUnit = 0.sp
): TextStyle = TextStyle(
    fontFamily = Outfit,
    fontWeight = fontWeight,
    fontSize = fontSize,
    lineHeight = lineHeight,
    letterSpacing = letterSpacing,
    platformStyle = PlatformTextStyle(includeFontPadding = false),
    lineHeightStyle = PingletLineHeightStyle
)

val Typography = Typography(
    displayLarge = pingletTextStyle(57.sp, 64.sp, FontWeight.Medium, (-0.25).sp),
    displayMedium = pingletTextStyle(45.sp, 52.sp, FontWeight.Medium),
    displaySmall = pingletTextStyle(36.sp, 44.sp, FontWeight.Medium),
    headlineLarge = pingletTextStyle(32.sp, 40.sp, FontWeight.SemiBold),
    headlineMedium = pingletTextStyle(28.sp, 36.sp, FontWeight.SemiBold),
    headlineSmall = pingletTextStyle(24.sp, 32.sp, FontWeight.SemiBold),
    titleLarge = pingletTextStyle(20.sp, 28.sp, FontWeight.SemiBold),
    titleMedium = pingletTextStyle(16.sp, 22.sp, FontWeight.Medium),
    titleSmall = pingletTextStyle(14.sp, 20.sp, FontWeight.Medium),
    bodyLarge = pingletTextStyle(16.sp, 22.sp, FontWeight.Normal),
    bodyMedium = pingletTextStyle(14.sp, 20.sp, FontWeight.Normal),
    bodySmall = pingletTextStyle(12.sp, 16.sp, FontWeight.Normal),
    labelLarge = pingletTextStyle(16.sp, 20.sp, FontWeight.SemiBold),
    labelMedium = pingletTextStyle(11.sp, 14.sp, FontWeight.Medium, 0.3.sp),
    labelSmall = pingletTextStyle(11.sp, 14.sp, FontWeight.Medium, 0.3.sp)
)
