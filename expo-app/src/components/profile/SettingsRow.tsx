import { memo, type ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/context/ThemeContext";

type IconType = ComponentProps<typeof HugeiconsIcon>["icon"];

export const SettingsRow = memo(function SettingsRow({
  icon,
  label,
  value,
  onPress,
  danger = false,
  showChevron = true,
  showDivider = true,
  accessibilityHint,
}: {
  icon: IconType;
  label: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  showChevron?: boolean;
  showDivider?: boolean;
  accessibilityHint?: string;
}) {
  const { theme } = useTheme();
  const palette = theme.profile;

  const handlePress = () => {
    Haptics.selectionAsync();
    onPress?.();
  };

  return (
    <Pressable
      onPress={handlePress}
      android_ripple={{ color: palette.divider }}
      style={({ pressed }) => [
        styles.row,
        {
          borderBottomWidth: showDivider ? StyleSheet.hairlineWidth : 0,
          borderBottomColor: palette.divider,
          opacity: pressed ? 0.72 : 1,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      accessibilityHint={accessibilityHint}
    >
      <View
        style={[
          styles.iconChip,
          {
            backgroundColor: danger
              ? palette.dangerBackground
              : palette.iconBackground,
          },
        ]}
      >
        <HugeiconsIcon
          icon={icon}
          size={18}
          color={danger ? palette.danger : palette.icon}
          strokeWidth={2}
        />
      </View>
      <Text
        style={[styles.label, { color: danger ? palette.danger : theme.text }]}
        numberOfLines={2}
      >
        {label}
      </Text>
      {value ? (
        <Text
          style={[styles.value, { color: palette.muted }]}
          numberOfLines={1}
        >
          {value}
        </Text>
      ) : null}
      {showChevron ? (
        <HugeiconsIcon
          icon={ArrowRight01Icon}
          size={18}
          color={palette.muted}
          strokeWidth={2}
        />
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  iconChip: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { flex: 1, fontSize: 16, lineHeight: 21, fontFamily: "OutfitMedium" },
  value: {
    fontSize: 13,
    fontFamily: "Outfit",
    maxWidth: "46%",
    textAlign: "right",
  },
});
