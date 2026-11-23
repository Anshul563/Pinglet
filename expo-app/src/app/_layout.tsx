import { Stack } from "expo-router";
import { ThemeProvider, useTheme } from "@/context/ThemeContext";
import { setStyle } from "expo-navigation-bar";
import { useEffect } from "react";

function TabsStack() {
  const { theme } = useTheme();

  useEffect(() => {
    setStyle(theme.name === "dark" ? "dark" : "light");
  }, [theme.name]);

  return (
    <Stack>
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen
        name="create-account"
        options={{ headerShown: false }}
      />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="profile" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <TabsStack />
    </ThemeProvider>
  );
}
