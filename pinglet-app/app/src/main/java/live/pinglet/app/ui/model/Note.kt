package live.pinglet.app.ui.model

data class Note(
    val id: String,
    val preview: String,
    val imageUrl: String? = null,
    val authorName: String,
    val authorAvatarUrl: String? = null,
    val timeAgo: String,
    val isShared: Boolean = false
)

enum class NoteAction {
    Share,
    Pin,
    Delete
}
