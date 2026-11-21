package live.pinglet.app.ui.components

import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import live.pinglet.app.ui.theme.NotoSansDevanagari

// A run that starts and ends in Devanagari, keeping joiners inside the run so conjuncts shape correctly.
private val DevanagariRun = Regex(
    "[\\u0900-\\u097F\\u1CD0-\\u1CFF\\uA8E0-\\uA8FF]" +
        "(?:[\\u0900-\\u097F\\u1CD0-\\u1CFF\\uA8E0-\\uA8FF\\u200C\\u200D]*" +
        "[\\u0900-\\u097F\\u1CD0-\\u1CFF\\uA8E0-\\uA8FF])?"
)

fun String.toPingletAnnotatedString(
    fontWeight: FontWeight = FontWeight.W400
): AnnotatedString {
    if (!DevanagariRun.containsMatchIn(this)) return AnnotatedString(this)

    return buildAnnotatedString {
        append(this@toPingletAnnotatedString)
        DevanagariRun.findAll(this@toPingletAnnotatedString).forEach { match ->
            addStyle(
                style = SpanStyle(
                    fontFamily = NotoSansDevanagari,
                    fontWeight = fontWeight
                ),
                start = match.range.first,
                end = match.range.last + 1
            )
        }
    }
}

/**
 * Text that keeps Latin, emoji, and Devanagari in one string by applying the bundled
 * Noto Sans Devanagari family to Hindi runs only.
 */
@Composable
fun PingletText(
    text: String,
    modifier: Modifier = Modifier,
    style: TextStyle = LocalTextStyle.current,
    color: Color = Color.Unspecified,
    textAlign: TextAlign? = null,
    overflow: TextOverflow = TextOverflow.Clip,
    maxLines: Int = Int.MAX_VALUE
) {
    Text(
        text = text.toPingletAnnotatedString(style.fontWeight ?: FontWeight.W400),
        modifier = modifier,
        color = color,
        style = style,
        textAlign = textAlign,
        overflow = overflow,
        maxLines = maxLines
    )
}
