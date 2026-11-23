import { Tabs } from "expo-router";
import { HugeiconsIcon } from "@hugeicons/react-native";
import AiChat01Icon from "@hugeicons/core-free-icons/AiChat01Icon";
import AiFileIcon from "@hugeicons/core-free-icons/AiFileIcon";
import AiSearchIcon from "@hugeicons/core-free-icons/AiSearchIcon";

export default function TabLayout() {
  return (
    <Tabs>
      <Tabs.Screen
        name="index"
        options={{
          title: "Chats",
          tabBarLabel: "Chats",
          tabBarIcon: ({ color, size }) => (
            <HugeiconsIcon
              icon={AiChat01Icon}
              size={size}
              color={color as string}
              strokeWidth={2.5}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="notes"
        options={{
          title: "Notes",
          tabBarLabel: "Notes",
          tabBarIcon: ({ color, size }) => (
            <HugeiconsIcon
              icon={AiFileIcon}
              size={size}
              color={color as string}
              strokeWidth={2.5}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: "Search",
          tabBarLabel: "Search",
          tabBarIcon: ({ color, size }) => (
            <HugeiconsIcon
              icon={AiSearchIcon}
              size={size}
              color={color as string}
              strokeWidth={2.5}
            />
          ),
        }}
      />
    </Tabs>
  );
}
