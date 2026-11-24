import { View, StyleSheet, TextInput, TouchableOpacity } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import PlusIcon from "@hugeicons/core-free-icons/PlusIcon";
import SendIcon from "@hugeicons/core-free-icons/SendIcon";
import { useTheme } from "@/context/ThemeContext";

interface MessageInputProps {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  onPlusPress?: () => void;
  sending?: boolean;
  disabled?: boolean;
  placeholder?: string;
}

export function MessageInput({
  value,
  onChangeText,
  onSend,
  onPlusPress,
  sending = false,
  disabled = false,
  placeholder = "Type a message…",
}: MessageInputProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const canSend = value.trim().length > 0 && !sending && !disabled;

  return (
    <View style={[styles.container, { backgroundColor: theme.background, paddingBottom: Math.max(insets.bottom, 10) }]}>
      <TouchableOpacity
        style={[styles.plusButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
        onPress={onPlusPress}
        activeOpacity={0.8}
        accessibilityLabel="Add attachment"
      >
        <HugeiconsIcon icon={PlusIcon} size={20} color={theme.text} strokeWidth={2} />
      </TouchableOpacity>

      <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <TextInput
          style={[styles.input, { color: theme.text }]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.muted}
          multiline
          editable={!disabled}
        />
      </View>

      <TouchableOpacity
        style={[styles.sendButton, { backgroundColor: canSend ? theme.accent : theme.surface, borderColor: theme.border }]}
        onPress={onSend}
        disabled={!canSend}
        activeOpacity={0.85}
        accessibilityLabel="Send message"
      >
        <HugeiconsIcon
          icon={SendIcon}
          size={18}
          color={canSend ? theme.white : theme.muted}
          strokeWidth={2}
        />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  plusButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  inputWrap: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 4,
    minHeight: 40,
    justifyContent: "center",
  },
  input: {
    fontSize: 15,
    fontFamily: "Outfit",
    paddingVertical: 8,
    maxHeight: 120,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
});