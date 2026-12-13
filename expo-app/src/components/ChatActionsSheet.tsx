import { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import PinIcon from "@hugeicons/core-free-icons/PinIcon";
import PinOffIcon from "@hugeicons/core-free-icons/PinOffIcon";
import StarIcon from "@hugeicons/core-free-icons/StarIcon";
import BellOffIcon from "@hugeicons/core-free-icons/BellOffIcon";
import UserPenIcon from "@hugeicons/core-free-icons/UserPenIcon";
import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/context/ThemeContext";
import { MUTE_FOREVER } from "@/stores/chatPrefsStore";

const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000;
const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_NICKNAME_LENGTH = 32;

export type ChatActionTarget = {
  conversationId: string;
  participantId: string;
  name: string;
  nickname: string | null;
  pinned: boolean;
  favorite: boolean;
  muted: boolean;
};

type ViewName = "menu" | "mute" | "nickname";

export function ChatActionsSheet({
  visible,
  target,
  onClose,
  onTogglePin,
  onToggleFavorite,
  onMute,
  onRename,
  onDelete,
}: {
  visible: boolean;
  target: ChatActionTarget | null;
  onClose: () => void;
  onTogglePin: () => void;
  onToggleFavorite: () => void;
  onMute: (mutedUntil: number | null) => void;
  onRename: (nickname: string | null) => void;
  onDelete: () => void;
}) {
  const { theme } = useTheme();
  const palette = theme.profile;
  const insets = useSafeAreaInsets();

  const [view, setView] = useState<ViewName>("menu");
  const [nickname, setNickname] = useState("");

  useEffect(() => {
    if (!visible) return;
    setView("menu");
    setNickname(target?.nickname ?? "");
  }, [visible, target?.participantId, target?.nickname]);

  const run = (action: () => void) => {
    action();
  };

  const handleMute = (mutedUntil: number | null) => {
    onMute(mutedUntil);
    onClose();
  };

  const handleSaveNickname = () => {
    const trimmed = nickname.trim();
    if (!trimmed) return;
    Haptics.selectionAsync();
    onRename(trimmed);
    onClose();
  };

  const handleResetNickname = () => {
    Haptics.selectionAsync();
    onRename(null);
    onClose();
  };

  const confirmDelete = () => {
    if (!target) return;
    Alert.alert(
      "Delete chat",
      `This removes ${target.name} and the messages cached on this device. The chat reappears if they message you again.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            onDelete();
            onClose();
          },
        },
      ]
    );
  };

  const title =
    view === "mute"
      ? "Mute notifications"
      : view === "nickname"
        ? "Change nickname"
        : "Chat options";

  const subtitle =
    view === "mute"
      ? "Pause notifications from this chat for a while, or until you turn them back on."
      : view === "nickname"
        ? "This nickname is saved on this device only. It never changes what others see."
        : (target?.name ?? "");

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: palette.overlay }]}
        onPress={onClose}
        accessibilityLabel="Close chat options"
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "height" : undefined}
        style={styles.keyboardView}
        pointerEvents="box-none"
      >
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: theme.background,
              borderColor: theme.border,
              paddingBottom: insets.bottom + 16,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: theme.border }]} />
          {view !== "menu" ? (
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync();
                setView("menu");
              }}
              style={styles.backRow}
              accessibilityRole="button"
              accessibilityLabel="Back to chat options"
              hitSlop={8}
            >
              <HugeiconsIcon
                icon={ArrowLeft01Icon}
                size={18}
                color={theme.accent}
                strokeWidth={2}
              />
              <Text style={[styles.backText, { color: theme.accent }]}>
                Back
              </Text>
            </TouchableOpacity>
          ) : null}
          <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
          <Text
            style={[styles.subtitle, { color: theme.muted }]}
            numberOfLines={2}
          >
            {subtitle}
          </Text>

          {view === "menu" ? (
            <View
              style={[
                styles.card,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <ActionRow
                icon={target?.pinned ? PinOffIcon : PinIcon}
                label={target?.pinned ? "Unpin chat" : "Pin chat"}
                onPress={() => run(onTogglePin)}
              />
              <ActionRow
                icon={StarIcon}
                label={
                  target?.favorite
                    ? "Remove from favorites"
                    : "Add to favorites"
                }
                onPress={() => run(onToggleFavorite)}
              />
              <ActionRow
                icon={BellOffIcon}
                label={
                  target?.muted ? "Mute — change duration" : "Mute notifications"
                }
                onPress={() => run(() => setView("mute"))}
              />
              <ActionRow
                icon={UserPenIcon}
                label={
                  target?.nickname
                    ? `Nickname: ${target.nickname}`
                    : "Change nickname"
                }
                onPress={() => run(() => setView("nickname"))}
              />
              <ActionRow
                icon={Delete02Icon}
                label="Delete chat"
                destructive
                last
                onPress={() => run(confirmDelete)}
              />
            </View>
          ) : null}

          {view === "mute" ? (
            <View
              style={[
                styles.card,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <ActionRow
                icon={BellOffIcon}
                label="For 8 hours"
                onPress={() =>
                  handleMute(Date.now() + EIGHT_HOURS_MS)
                }
              />
              <ActionRow
                icon={BellOffIcon}
                label="For 1 week"
                onPress={() => handleMute(Date.now() + ONE_WEEK_MS)}
              />
              <ActionRow
                icon={BellOffIcon}
                label="Always"
                onPress={() => handleMute(MUTE_FOREVER)}
                last={!target?.muted}
              />
              {target?.muted ? (
                <ActionRow
                  icon={BellOffIcon}
                  label="Unmute"
                  last
                  onPress={() => handleMute(null)}
                />
              ) : null}
            </View>
          ) : null}

          {view === "nickname" ? (
            <>
              <TextInput
                value={nickname}
                onChangeText={setNickname}
                placeholder={target?.name ?? "Nickname"}
                placeholderTextColor={theme.muted}
                maxLength={MAX_NICKNAME_LENGTH}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={handleSaveNickname}
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    color: theme.text,
                  },
                ]}
                accessibilityLabel="Nickname for this chat"
              />
              <Text style={[styles.counter, { color: theme.muted }]}>
                {nickname.length}/{MAX_NICKNAME_LENGTH} · saved on this device
              </Text>
              <TouchableOpacity
                onPress={handleSaveNickname}
                disabled={nickname.trim().length === 0}
                style={[
                  styles.primary,
                  {
                    backgroundColor: theme.accent,
                    opacity: nickname.trim().length > 0 ? 1 : 0.45,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Save nickname"
              >
                <Text style={[styles.primaryText, { color: theme.white }]}>
                  Save nickname
                </Text>
              </TouchableOpacity>
              {target?.nickname ? (
                <TouchableOpacity
                  onPress={handleResetNickname}
                  style={styles.secondary}
                  accessibilityRole="button"
                  accessibilityLabel="Remove nickname"
                >
                  <Text style={[styles.secondaryText, { color: palette.danger }]}>
                    Remove nickname
                  </Text>
                </TouchableOpacity>
              ) : null}
            </>
          ) : null}

          <TouchableOpacity
            onPress={() => {
              Haptics.selectionAsync();
              onClose();
            }}
            activeOpacity={0.7}
            style={[
              styles.cancel,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
          >
            <Text style={[styles.cancelText, { color: theme.muted }]}>
              Cancel
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ActionRow({
  icon,
  label,
  onPress,
  destructive,
  last,
}: {
  icon: any;
  label: string;
  onPress: () => void;
  destructive?: boolean;
  last?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <TouchableOpacity
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      activeOpacity={0.7}
      style={[
        styles.row,
        !last && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.border,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View
        style={[styles.iconWrap, { backgroundColor: theme.accent + "1F" }]}
      >
        <HugeiconsIcon
          icon={icon}
          size={19}
          color={destructive ? theme.profile.danger : theme.accent}
          strokeWidth={2}
        />
      </View>
      <Text
        style={[
          styles.label,
          { color: destructive ? theme.profile.danger : theme.text },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  keyboardView: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  handle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 12,
  },
  backRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 6,
  },
  backText: { fontSize: 14, fontFamily: "OutfitSemiBold" },
  title: { fontSize: 18, fontFamily: "OutfitSemiBold" },
  subtitle: {
    marginTop: 4,
    marginBottom: 14,
    fontSize: 13,
    fontFamily: "Outfit",
  },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    paddingHorizontal: 14,
    gap: 12,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { flex: 1, fontSize: 15, fontFamily: "OutfitMedium" },
  input: {
    height: 48,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    fontSize: 15,
    fontFamily: "Outfit",
  },
  counter: {
    marginTop: 6,
    fontSize: 12,
    fontFamily: "Outfit",
  },
  primary: {
    marginTop: 14,
    minHeight: 50,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { fontSize: 15, fontFamily: "OutfitSemiBold" },
  secondary: {
    marginTop: 10,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryText: { fontSize: 14, fontFamily: "OutfitSemiBold" },
  cancel: {
    marginTop: 10,
    minHeight: 50,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: { fontSize: 15, fontFamily: "OutfitSemiBold" },
});
