import { View, StyleSheet, TextInput, TouchableOpacity, Text } from "react-native";
import { useTheme } from "@/context/ThemeContext";

interface MessageInputProps {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  sending?: boolean;
  disabled?: boolean;
  placeholder?: string;
}

export function MessageInput({
  value,
  onChangeText,
  onSend,
  sending = false,
  disabled = false,
  placeholder = "Type a message…",
}: MessageInputProps) {
  const { theme } = useTheme();
  const canSend = value.trim().length > 0 && !sending && !disabled;

  return (
    <View style={[styles.inputBar, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
      <TextInput
        style={[styles.input, { color: theme.text }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.muted}
        multiline
        editable={!disabled}
      />
      <TouchableOpacity
        style={[styles.sendButton, { backgroundColor: theme.accent, opacity: canSend ? 1 : 0.5 }]}
        onPress={onSend}
        disabled={!canSend}
        activeOpacity={0.85}
      >
        <Text style={[styles.sendText, { color: theme.white }]}>
          {sending ? "…" : "Send"}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    fontFamily: "Outfit",
  },
  sendButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    justifyContent: "center",
  },
  sendText: { fontSize: 14, fontWeight: "600", fontFamily: "OutfitSemiBold" },
});