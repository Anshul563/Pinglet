package live.pinglet.app.ui.theme

import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

object PingletTextStyles {
    // Lowercase brand wordmark.
    val wordmark: TextStyle = pingletTextStyle(
        fontSize = 28.sp,
        lineHeight = 32.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = (-0.5).sp
    )

    // Compact count inside the unread badge.
    val unreadBadge: TextStyle = pingletTextStyle(
        fontSize = 11.sp,
        lineHeight = 14.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = 0.2.sp
    )
}
