import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import * as Haptics from "expo-haptics";
import type { ReactNode } from "react";
import { useTheme } from "@/context/ThemeContext";

export type ChatMenuItem = {
  key: string;
  label: string;
  icon: any;
  onPress: () => void;
  destructive?: boolean;
};

export function ChatMenuSheet({
  visible,
  title = "Chat options",
  items,
  onClose,
  header,
}: {
  visible: boolean;
  title?: string;
  items: ChatMenuItem[];
  onClose: () => void;
  /** Optional custom content rendered above the action rows. */
  header?: ReactNode;
}) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: theme.profile.overlay }]}
        onPress={onClose}
        accessibilityLabel="Close chat options"
      />
      <View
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
        <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
        {header}

        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          {items.map((item, index) => (
            <TouchableOpacity
              key={item.key}
              onPress={() => {
                Haptics.selectionAsync();
                item.onPress();
              }}
              activeOpacity={0.7}
              style={[
                styles.row,
                index < items.length - 1 && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: theme.border,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={item.label}
            >
              <View
                style={[
                  styles.iconWrap,
                  { backgroundColor: theme.accent + "1F" },
                ]}
              >
                <HugeiconsIcon
                  icon={item.icon}
                  size={19}
                  color={item.destructive ? theme.profile.danger : theme.accent}
                  strokeWidth={2}
                />
              </View>
              <Text
                style={[
                  styles.label,
                  {
                    color: item.destructive ? theme.profile.danger : theme.text,
                  },
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          onPress={onClose}
          activeOpacity={0.7}
          style={[styles.cancel, { backgroundColor: theme.surface, borderColor: theme.border }]}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
        >
          <Text style={[styles.cancelText, { color: theme.muted }]}>Cancel</Text>
        </TouchableOpacity>
      </View>
    </Modal>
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
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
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
    marginBottom: 14,
  },
  title: { fontSize: 18, fontFamily: "OutfitSemiBold", marginBottom: 14 },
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
