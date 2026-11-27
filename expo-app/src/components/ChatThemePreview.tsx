import { StyleSheet, Text, View } from "react-native";
import { ChatWallpaper } from "@/components/ChatWallpaper";
import { readableOn, type ChatThemePalette } from "@/lib/chatThemes";

export function ChatThemePreview({
  palette,
  name,
  title = "Pinglet",
}: {
  palette: ChatThemePalette;
  name?: string;
  title?: string;
}) {
  return (
    <View
      style={[
        styles.frame,
        { borderColor: palette.border, backgroundColor: palette.background },
      ]}
    >
      <ChatWallpaper
        wallpaper={palette.wallpaper}
        fallbackColor={palette.background}
      >
        <View style={[styles.appBar, { backgroundColor: palette.surface }]}>
          <View style={[styles.avatar, { backgroundColor: palette.accent }]}>
            <Text
              style={[styles.avatarText, { color: readableOn(palette.accent) }]}
            >
              {title[0] ?? "P"}
            </Text>
          </View>
          <View style={styles.identity}>
            <Text style={[styles.title, { color: palette.text }]} numberOfLines={1}>
              {title}
            </Text>
            {name ? (
              <Text
                style={[styles.subtitle, { color: palette.muted }]}
                numberOfLines={1}
              >
                {name}
              </Text>
            ) : null}
          </View>
          <View style={[styles.actionDot, { backgroundColor: palette.muted }]} />
          <View style={[styles.actionDot, { backgroundColor: palette.muted }]} />
          <View style={[styles.actionDot, { backgroundColor: palette.muted }]} />
        </View>

        <View style={styles.body}>
          <View style={[styles.dateChip, { backgroundColor: palette.surface }]}>
            <Text style={[styles.dateText, { color: palette.muted }]}>Today</Text>
          </View>

          <View
            style={[
              styles.bubble,
              styles.theirs,
              {
                backgroundColor: palette.otherBubble,
                borderRadius: palette.radius,
              },
            ]}
          >
            <Text
              style={[styles.bubbleText, { color: palette.otherBubbleText }]}
            >
              Hey! How are you?
            </Text>
          </View>

          <View
            style={[
              styles.bubble,
              styles.mine,
              {
                backgroundColor: palette.myBubble,
                borderRadius: palette.radius,
              },
            ]}
          >
            <Text style={[styles.bubbleText, { color: palette.myBubbleText }]}>
              Loving this theme ✨
            </Text>
          </View>

          <View
            style={[
              styles.bubble,
              styles.theirs,
              {
                backgroundColor: palette.otherBubble,
                borderRadius: palette.radius,
              },
            ]}
          >
            <Text
              style={[styles.bubbleText, { color: palette.otherBubbleText }]}
            >
              Looks great on you.
            </Text>
          </View>
        </View>

        <View style={styles.composerWrap}>
          <View
            style={[
              styles.composer,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
                borderRadius: Math.max(palette.radius, 12) * 1.6,
              },
            ]}
          >
            <Text style={[styles.composerText, { color: palette.muted }]}>
              Message…
            </Text>
            <View
              style={[styles.send, { backgroundColor: palette.accent }]}
            >
              <Text
                style={[
                  styles.sendText,
                  { color: readableOn(palette.accent) },
                ]}
              >
                ↑
              </Text>
            </View>
          </View>
        </View>
      </ChatWallpaper>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    height: 320,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  appBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 14, fontFamily: "OutfitBold" },
  identity: { flex: 1 },
  title: { fontSize: 15, fontFamily: "OutfitSemiBold" },
  subtitle: { fontSize: 11, fontFamily: "Outfit" },
  actionDot: { width: 5, height: 5, borderRadius: 3, marginLeft: 3 },
  body: { flex: 1, paddingHorizontal: 14, paddingTop: 12, gap: 8 },
  dateChip: {
    alignSelf: "center",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
    marginBottom: 2,
  },
  dateText: { fontSize: 10, fontFamily: "OutfitMedium" },
  bubble: { maxWidth: "78%", paddingHorizontal: 12, paddingVertical: 8 },
  mine: { alignSelf: "flex-end" },
  theirs: { alignSelf: "flex-start" },
  bubbleText: { fontSize: 13, fontFamily: "Outfit" },
  composerWrap: { padding: 12 },
  composer: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 14,
    paddingRight: 5,
    paddingVertical: 5,
  },
  composerText: { flex: 1, fontSize: 12, fontFamily: "Outfit" },
  send: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  sendText: { fontSize: 14, fontFamily: "OutfitBold" },
});
