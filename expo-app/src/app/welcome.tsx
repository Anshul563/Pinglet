import { StyleSheet, Text, View, TouchableOpacity, FlatList } from "react-native";
import { router } from "expo-router";
import { useTheme } from "@/context/ThemeContext";

import Welcome1 from "@/components/WelcomeScreens/1";
import Welcome2 from "@/components/WelcomeScreens/2";
import Welcome3 from "@/components/WelcomeScreens/3";

const PAGES = [Welcome1, Welcome2, Welcome3];

export default function Welcome() {
  const { theme } = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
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
          <View
            key={index}
            style={[
              styles.dot,
              { backgroundColor: theme.muted },
              index === 0 && styles.activeDot,
            ]}
          />
        ))}
      </View>
      <TouchableOpacity
        style={[styles.button, { backgroundColor: theme.accent }]}
        onPress={() => router.push("/login")}
      >
        <Text style={[styles.buttonText, { color: theme.white }]}>
          Get Started
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
    marginHorizontal: 4,
  },
  activeDot: {
    width: 24,
  },
  button: {
    paddingVertical: 16,
    borderRadius: 12,
    marginHorizontal: 24,
    marginBottom: 40,
    alignItems: "center",
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "600",
    fontFamily: "OutfitSemiBold",
  },
});
