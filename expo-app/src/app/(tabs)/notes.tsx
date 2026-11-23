import { Text, View, StyleSheet } from "react-native";

export default function Notes() {
  return (
    <View style={styles.container}>
      <Text>Notes</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
