import { View, StyleSheet, TextInput, TouchableOpacity, Keyboard, Platform, type TextInputInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import PlusIcon from "@hugeicons/core-free-icons/PlusIcon";
import SendIcon from "@hugeicons/core-free-icons/SendIcon";
import SmileIcon from "@hugeicons/core-free-icons/SmileIcon";
import KeyboardIcon from "@hugeicons/core-free-icons/KeyboardIcon";
import { useTheme } from "@/context/ThemeContext";
import { EmojiPicker } from "@/components/EmojiPicker";
import React, { useEffect, useRef, useState } from "react";

interface MessageInputProps {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  onPlusPress?: () => void;
  onEmojiPress?: () => void;
  sending?: boolean;
  disabled?: boolean;
  placeholder?: string;
  /** Increment this to focus the text input (for example after starting a reply). */
  focusSignal?: number;
  colors?: {
    surface: string;
    background: string;
    text: string;
    muted: string;
    border: string;
    accent: string;
    onAccent: string;
  };
}

export function MessageInput({
  value,
  onChangeText,
  onSend,
  onPlusPress,
  onEmojiPress,
  sending = false,
  disabled = false,
  placeholder = "Type a message…",
  focusSignal,
  colors,
}: MessageInputProps) {
  const { theme } = useTheme();
  const localInputRef = useRef<TextInputInstance>(null);

  const surface = colors?.surface ?? theme.surface;
  const background = colors?.background ?? theme.background;
  const textColor = colors?.text ?? theme.text;
  const mutedColor = colors?.muted ?? theme.muted;
  const borderColor = colors?.border ?? theme.border;
  const accentColor = colors?.accent ?? theme.accent;
  const onAccent = colors?.onAccent ?? theme.white;
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  // When the emoji keyboard is open the system keyboard is dismissed and this
  // panel takes its place, like a standard messenger.
  const [emojiOpen, setEmojiOpen] = useState(false);

  // Focus the composer when the parent starts a reply.
  useEffect(() => {
    if (!focusSignal) return;
    setEmojiOpen(false);
    localInputRef.current?.focus();
  }, [focusSignal]);

  useEffect(() => {
    // iOS emits the will* events, which keeps the safe-area padding change in
    // sync with KeyboardAvoidingView's animation. Android only has did*.
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvent, () => {
      setKeyboardVisible(true);
      // The real keyboard and the emoji panel are mutually exclusive.
      setEmojiOpen(false);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const bottomPadding = keyboardVisible ? 8 : Math.max(insets.bottom, 10);
  const canSend = value.trim().length > 0 && !sending && !disabled;
  const showInlineActions = value.length === 0;

  /** Airplane-mode emoji: show the emoji keyboard, or bring the system one back. */
  const toggleEmoji = () => {
    if (onEmojiPress) {
      onEmojiPress();
      return;
    }
    if (emojiOpen) {
      setEmojiOpen(false);
      requestAnimationFrame(() => localInputRef.current?.focus());
      return;
    }
    Keyboard.dismiss();
    setEmojiOpen(true);
  };

  const insertEmoji = (emoji: string) => {
    onChangeText(value + emoji);
  };

  const deleteLastCharacter = () => {
    if (!value) return;
    onChangeText(Array.from(value).slice(0, -1).join(""));
  };

  return (
    <View pointerEvents="box-none">
      <View
        style={[
          styles.container,
          { paddingBottom: emojiOpen ? 8 : bottomPadding },
        ]}
      >
        <View
          style={[
            styles.inputWrap,
            {
              backgroundColor: surface,
              borderColor: borderColor,
              paddingLeft: showInlineActions ? 6 : 14,
              paddingRight: 4,
            },
          ]}
        >
          {showInlineActions ? (
            <TouchableOpacity
              style={[styles.inlineButton, styles.plusButton, { backgroundColor: background }]}
              onPress={onPlusPress}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Add attachment"
              hitSlop={6}
            >
              <HugeiconsIcon icon={PlusIcon} size={20} color={textColor} strokeWidth={2} />
            </TouchableOpacity>
          ) : null}

          <TextInput
            ref={localInputRef}
            style={[styles.input, { color: textColor }]}
            value={value}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor={mutedColor}
            multiline
            editable={!disabled}
            onFocus={() => setEmojiOpen(false)}
          />

          <TouchableOpacity
            style={[styles.inlineButton, styles.emojiButton, { backgroundColor: background }]}
            onPress={toggleEmoji}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={emojiOpen ? "Show keyboard" : "Open emoji keyboard"}
            hitSlop={6}
          >
            <HugeiconsIcon
              icon={emojiOpen ? KeyboardIcon : SmileIcon}
              size={18}
              color={textColor}
              strokeWidth={2}
            />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[styles.sendButton, { backgroundColor: canSend ? accentColor : surface, borderColor: borderColor }]}
          onPress={() => {
            setEmojiOpen(false);
            onSend();
          }}
          disabled={!canSend}
          activeOpacity={0.85}
          accessibilityLabel="Send message"
        >
          <HugeiconsIcon
            icon={SendIcon}
            size={18}
            color={canSend ? onAccent : mutedColor}
            strokeWidth={2}
          />
        </TouchableOpacity>
      </View>

      {emojiOpen ? (
        <View
          style={{ backgroundColor: background, paddingBottom: insets.bottom }}
        >
          <EmojiPicker
            onSelect={insertEmoji}
            onBackspace={deleteLastCharacter}
            colors={{
              background,
              surface,
              border: borderColor,
              text: textColor,
              muted: mutedColor,
              accent: accentColor,
            }}
          />
        </View>
      ) : null}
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
  inputWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 22,
    paddingLeft: 6,
    paddingRight: 6,
    paddingVertical: 5,
  },
  inlineButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  plusButton: {
    marginRight: 2,
  },
  emojiButton: {
    marginLeft: 2,
  },
  input: {
    flex: 1,
    minHeight: 32,
    fontSize: 15,
    fontFamily: "Outfit",
    paddingVertical: 7,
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