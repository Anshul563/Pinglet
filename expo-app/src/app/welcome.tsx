import { StyleSheet, Text, View, TouchableOpacity, FlatList } from "react-native";

import Welcome1 from "@/components/WelcomeScreens/1";
import Welcome2 from "@/components/WelcomeScreens/2";
import Welcome3 from "@/components/WelcomeScreens/3";

const PAGES = [Welcome1, Welcome2, Welcome3];

export default function Welcome() {
  return (
    <View style={styles.container}>
      <FlatList
        data={PAGES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.slider}
        renderItem={({ item }) => {
          const Page = item;
          return <Page />;
        }}
        keyExtractor={(_, index) => String(index)}
      />
      <View style={styles.dots}>
        {PAGES.map((_, index) => (
          <View key={index} style={[styles.dot, index === 0 && styles.activeDot]} />
        ))}
      </View>
      <TouchableOpacity style={styles.button} onPress={() => {}}>
        <Text style={styles.buttonText}>Get Started</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  slider: {
    flex: 1,
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    marginVertical: 16,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#ddd",
    marginHorizontal: 4,
  },
  activeDot: {
    backgroundColor: "#208AEF",
    width: 24,
  },
  button: {
    backgroundColor: "#208AEF",
    paddingVertical: 16,
    borderRadius: 12,
    marginHorizontal: 24,
    marginBottom: 40,
    alignItems: "center",
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
});
