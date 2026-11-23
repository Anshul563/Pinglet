import { View, Text, StyleSheet } from "react-native";
import { useTheme } from "@/context/ThemeContext";
import { TopAppBar } from "@/components/TopAppBar";
import { router } from "expo-router";

export default function Chats() {
  const { theme } = useTheme();
  const onProfilePress = () => {
    router.push("/profile");
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <TopAppBar onProfilePress={onProfilePress} />
      <View style={styles.content}>
        <Text style={[styles.text, { color: theme.text }]}>Chats</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    fontSize: 18,
    fontWeight: "600",
    fontFamily: "OutfitSemiBold",
  },
});
