import { StyleSheet, TouchableOpacity } from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import { useTheme } from "@/context/ThemeContext";

export function BackButton({
  onPress,
  isBackgroundVisible = true,
}: {
  onPress: () => void;
  isBackgroundVisible?: boolean;
}) {
  const { theme } = useTheme();

  return (
    <TouchableOpacity
      style={[
        styles.container,
        isBackgroundVisible && { backgroundColor: theme.surface },
      ]}
      onPress={onPress}
      accessibilityLabel="Go back"
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    >
      <HugeiconsIcon
        icon={ArrowLeft01Icon}
        size={22}
        color={theme.text}
        strokeWidth={2.5}
      />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
  },
});
