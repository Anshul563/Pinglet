import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import Menu01Icon from "@hugeicons/core-free-icons/Menu01Icon";
import { useTheme } from "@/context/ThemeContext";
import { Colors } from "@/constants/colors";

interface ChatAppBarProps {
  title: string;
  initials?: string;
  onBack: () => void;
  onMenuPress?: () => void;
}

export function ChatAppBar({
  title,
  initials,
  onBack,
  onMenuPress,
}: ChatAppBarProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 8 }]}>
      <View
        style={[
          styles.bar,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
            shadowColor: Colors.black,
          },
        ]}
      >
        <TouchableOpacity
          onPress={onBack}
          style={[styles.iconButton, { backgroundColor: theme.background }]}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <HugeiconsIcon
            icon={ArrowLeft01Icon}
            size={22}
            color={theme.text}
            strokeWidth={2.2}
          />
        </TouchableOpacity>

        <View style={styles.identity}>
          <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
            <Text style={[styles.avatarInitials, { color: theme.white }]}>
              {initials || "?"}
            </Text>
          </View>
          <Text
            style={[styles.title, { color: theme.text }]}
            numberOfLines={1}
          >
            {title}
          </Text>
        </View>

        <TouchableOpacity
          onPress={onMenuPress}
          style={[styles.iconButton, { backgroundColor: theme.background }]}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Chat menu"
        >
          <HugeiconsIcon
            icon={Menu01Icon}
            size={20}
            color={theme.text}
            strokeWidth={2}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  identity: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 4,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    fontSize: 12,
    fontFamily: "OutfitBold",
  },
  title: {
    flexShrink: 1,
    fontSize: 16,
    fontFamily: "OutfitSemiBold",
  },
});
