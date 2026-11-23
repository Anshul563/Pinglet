import { Text, View, StyleSheet } from "react-native";
import { useTheme } from "@/context/ThemeContext";

export default function Notes() {
  const { theme } = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Text style={[styles.text, { color: theme.text }]}>Notes</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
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
