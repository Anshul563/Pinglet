import { View, StyleSheet, TextInput, TouchableOpacity, Keyboard } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import PlusIcon from "@hugeicons/core-free-icons/PlusIcon";
import SendIcon from "@hugeicons/core-free-icons/SendIcon";
import { useTheme } from "@/context/ThemeContext";
import React, { useEffect, useState } from "react";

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
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener("keyboardDidHide", () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const bottomPadding = keyboardVisible ? 8 : Math.max(insets.bottom, 10);
  const canSend = value.trim().length > 0 && !sending && !disabled;

  return (
    <View style={[styles.container, { backgroundColor: theme.background, paddingBottom: bottomPadding }]}>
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
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  inputWrap: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: 16,
    justifyContent: "center",
  },
  input: {
    fontSize: 15,
    fontFamily: "Outfit",
    paddingVertical: 0,
    maxHeight: 120,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
});