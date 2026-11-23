import { Text, View, StyleSheet } from "react-native";

export default function Chats() {
  return (
    <View style={styles.container}>
      <Text>Chats</Text>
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
