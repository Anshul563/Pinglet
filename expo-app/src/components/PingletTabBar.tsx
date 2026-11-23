import { Tabs } from "expo-router";
import { Pressable, Text, StyleSheet } from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import AiChat01Icon from "@hugeicons/core-free-icons/AiChat01Icon";
import AiFileIcon from "@hugeicons/core-free-icons/AiFileIcon";
import AiSearchIcon from "@hugeicons/core-free-icons/AiSearchIcon";

const VIOLET = "#FFA828F5";
const GLASS_BORDER = "#B8B8B8";
const SELECTED_BORDER = "#454545";
const ICON_WHITE = "#F7F7F7";

type PingletTab = {
  name: string;
  label: string;
  icon: any;
};

const TABS: PingletTab[] = [
  { name: "index", label: "Chats", icon: AiChat01Icon },
  { name: "notes", label: "Notes", icon: AiFileIcon },
  { name: "search", label: "Search", icon: AiSearchIcon },
];

type PingletTabButtonProps = {
  focused: boolean;
  color: string;
  size: number;
  onPress?: (e?: unknown) => void;
  label: string;
  icon: any;
};

function PingletTabButton({
  focused,
  color,
  size,
  onPress,
  label,
  icon,
}: PingletTabButtonProps) {
  const tint = focused ? VIOLET : color;
  return (
    <Pressable
      onPress={onPress}
      style={[styles.tabBtn, focused && styles.tabBtnSelected]}
    >
      <HugeiconsIcon icon={icon} size={size * 0.85} color={tint} strokeWidth={2.5} />
      <Text style={[styles.tabLabel, focused && styles.tabLabelSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function PingletTabBar() {
  return (
    <Tabs
      screenOptions={{
        tabBarStyle: styles.bar,
        tabBarActiveTintColor: VIOLET,
        tabBarInactiveTintColor: "rgba(247, 247, 247, 0.9)",
        tabBarShowLabel: true,
        tabBarLabelStyle: styles.labelText,
        tabBarIconStyle: styles.iconStyle,
        tabBarActiveBackgroundColor: "transparent",
        tabBarInactiveBackgroundColor: "transparent",
        tabBarButton: (props: any) => {
          const routeName = props.route?.name;
          const tab = TABS.find((t) => t.name === routeName) || TABS[0];
          return (
            <PingletTabButton
              focused={props.focused}
              color={props.color as string}
              size={props.size as number}
              onPress={props.onPress}
              label={tab.label}
              icon={tab.icon}
            />
          );
        },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.label }} />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: "#111111",
    borderColor: GLASS_BORDER,
    borderWidth: 1,
    borderRadius: 29,
    overflow: "hidden",
    padding: 4,
    height: 60,
    marginHorizontal: 16,
    marginBottom: 6,
    elevation: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.55,
    shadowRadius: 12,
  },
  tabBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 22,
    minHeight: 52,
  },
  tabBtnSelected: {
    backgroundColor: "#1A1A1A",
    borderColor: SELECTED_BORDER,
    borderWidth: 1,
  },
  tabLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: ICON_WHITE,
    marginTop: 2,
  },
  tabLabelSelected: {
    color: VIOLET,
  },
  labelText: {
    fontSize: 13,
    fontWeight: "600",
  },
  iconStyle: {},
});
