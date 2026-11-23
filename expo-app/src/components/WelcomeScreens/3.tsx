import { StyleSheet, Text, View } from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import AiFileIcon from "@hugeicons/core-free-icons/AiFileIcon";

export default function WelcomeScreen3() {
  return (
    <View style={styles.container}>
      <View style={styles.iconWrapper}>
        <HugeiconsIcon icon={AiFileIcon} size={80} color="#208AEF" strokeWidth={2.5} />
      </View>
      <Text style={styles.title}>Organize your notes</Text>
      <Text style={styles.description}>
        Capture ideas and keep them synced across your devices.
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
