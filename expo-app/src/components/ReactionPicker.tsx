import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/context/ThemeContext";

/** The quick reactions offered in the long-press action sheet. */
export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

/**
 * A compact emoji row shown above the message action rows. Emoji the user has
 * already reacted with stay highlighted so tapping again removes the reaction.
 */
export function ReactionPicker({
  selectedEmojis,
  onSelect,
}: {
  selectedEmojis: string[];
  onSelect: (emoji: string) => void;
}) {
  const { theme } = useTheme();

  return (
    <View style={styles.row}>
      {QUICK_REACTIONS.map((emoji) => {
        const selected = selectedEmojis.includes(emoji);
        return (
          <TouchableOpacity
            key={emoji}
            onPress={() => {
              Haptics.selectionAsync();
              onSelect(emoji);
            }}
            activeOpacity={0.7}
            style={[
              styles.option,
              {
                backgroundColor: selected
                  ? `${theme.accent}2E`
                  : theme.surface,
                borderColor: selected ? theme.accent : theme.border,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`React with ${emoji}`}
            accessibilityState={{ selected }}
          >
            <Text style={styles.emoji}>{emoji}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 14,
  },
  option: {
    flex: 1,
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  emoji: {
    fontSize: 22,
    lineHeight: 28,
  },
});
