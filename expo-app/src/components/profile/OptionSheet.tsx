import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/context/ThemeContext";

export function OptionSheet<T extends string>({
  visible,
  title,
  options,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: { value: T; label: string }[];
  value: T;
  onSelect: (value: T) => Promise<void>;
  onClose: () => void;
}) {
  const { theme } = useTheme();
  const palette = theme.profile;
  const insets = useSafeAreaInsets();
  const [pending, setPending] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSelect = async (next: T) => {
    if (next === value) {
      onClose();
      return;
    }
    Haptics.selectionAsync();
    setPending(next);
    setError(null);
    try {
      await onSelect(next);
      onClose();
    } catch (e) {
      setError((e as Error).message || "Could not save this setting");
    } finally {
      setPending(null);
    }
  };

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
        accessibilityLabel="Close picker"
      />
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: palette.sheet,
            borderColor: palette.cardBorder,
            paddingBottom: insets.bottom + 20,
          },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: palette.divider }]} />
        <Text style={[styles.title, { color: theme.text }]}>{title}</Text>

        <View
          style={[
            styles.card,
            {
              backgroundColor: palette.card,
              borderColor: palette.cardBorder,
            },
          ]}
        >
          {options.map((option, index) => {
            const selected = option.value === value;
            return (
              <TouchableOpacity
                key={option.value}
                onPress={() => handleSelect(option.value)}
                disabled={pending !== null}
                style={[
                  styles.option,
                  index < options.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: palette.divider,
                  },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={option.label}
              >
                <Text style={[styles.optionText, { color: theme.text }]}>
                  {option.label}
                </Text>
                {pending === option.value ? (
                  <ActivityIndicator size="small" color={palette.icon} />
                ) : selected ? (
                  <HugeiconsIcon
                    icon={Tick02Icon}
                    size={18}
                    color={palette.icon}
                    strokeWidth={2.4}
                  />
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>

        {error ? (
          <Text style={[styles.error, { color: palette.danger }]}>{error}</Text>
        ) : null}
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
  option: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 54,
    paddingHorizontal: 16,
  },
  optionText: { flex: 1, fontSize: 15, fontFamily: "OutfitMedium" },
  error: { marginTop: 12, fontSize: 13, fontFamily: "Outfit" },
});
