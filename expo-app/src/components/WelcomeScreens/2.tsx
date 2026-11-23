import { StyleSheet, Text, View } from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import AiSearchIcon from "@hugeicons/core-free-icons/AiSearchIcon";

export default function WelcomeScreen2() {
  return (
    <View style={styles.container}>
      <View style={styles.iconWrapper}>
        <HugeiconsIcon icon={AiSearchIcon} size={80} color="#208AEF" strokeWidth={2.5} />
      </View>
      <Text style={styles.title}>Send messages instantly</Text>
      <Text style={styles.description}>
        Chat in real time with individuals or groups.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
    backgroundColor: "#fff",
  },
  iconWrapper: {
    marginBottom: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#111",
    textAlign: "center",
    marginBottom: 12,
  },
  description: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    lineHeight: 24,
  },
});
