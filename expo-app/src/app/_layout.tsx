import { Stack } from "expo-router";
import { ThemeProvider, useTheme } from "@/context/ThemeContext";
import { AuthProvider } from "@/context/AuthContext";
import { setStyle } from "expo-navigation-bar";
import { useFonts } from "expo-font";
import { useEffect } from "react";
import OutfitRegular from "@/assets/fonts/Outfit/static/Outfit-Regular.ttf";
import OutfitMedium from "@/assets/fonts/Outfit/static/Outfit-Medium.ttf";
import OutfitSemiBold from "@/assets/fonts/Outfit/static/Outfit-SemiBold.ttf";
import OutfitBold from "@/assets/fonts/Outfit/static/Outfit-Bold.ttf";
import OutfitExtraBold from "@/assets/fonts/Outfit/static/Outfit-ExtraBold.ttf";
import OutfitBlack from "@/assets/fonts/Outfit/static/Outfit-Black.ttf";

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
      <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="chat/new" options={{ headerShown: false }} />
      <Stack.Screen name="notifications" options={{ headerShown: false }} />
      <Stack.Screen name="qr" options={{ headerShown: false }} />
      <Stack.Screen name="qr-scan" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({
    Outfit: OutfitRegular,
    OutfitMedium: OutfitMedium,
    OutfitSemiBold: OutfitSemiBold,
    OutfitBold: OutfitBold,
    OutfitExtraBold: OutfitExtraBold,
    OutfitBlack: OutfitBlack,
  });

  if (!loaded) return null;

  return (
    <ThemeProvider>
      <AuthProvider>
        <TabsStack />
      </AuthProvider>
    </ThemeProvider>
  );
}
