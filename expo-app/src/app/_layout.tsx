import { Stack, useRouter, useSegments } from "expo-router";
import { ThemeProvider, useTheme } from "@/context/ThemeContext";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { AppUpdateProvider } from "@/context/AppUpdateContext";
import { NotificationBridge } from "@/components/NotificationBridge";
import { PresenceBridge } from "@/components/PresenceBridge";
import { AppUpdateBridge } from "@/components/AppUpdateBridge";
import { setStyle } from "expo-navigation-bar";
import { useFonts } from "expo-font";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import OutfitRegular from "@/assets/fonts/Outfit/static/Outfit-Regular.ttf";
import OutfitMedium from "@/assets/fonts/Outfit/static/Outfit-Medium.ttf";
import OutfitSemiBold from "@/assets/fonts/Outfit/static/Outfit-SemiBold.ttf";
import OutfitBold from "@/assets/fonts/Outfit/static/Outfit-Bold.ttf";
import OutfitExtraBold from "@/assets/fonts/Outfit/static/Outfit-ExtraBold.ttf";
import OutfitBlack from "@/assets/fonts/Outfit/static/Outfit-Black.ttf";

const AUTH_ROUTES = [
  "welcome",
  "login",
  "create-account",
  "verify-email",
  "forgot-password",
];

function TabsStack() {
  const { theme } = useTheme();
  const { isAuthenticated, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    setStyle(theme.name === "dark" ? "dark" : "light");
  }, [theme.name]);

  useEffect(() => {
    if (isLoading) return;
    const first = segments[0] as string | undefined;
    const onAuthRoute = !!first && AUTH_ROUTES.includes(first);

    if (!isAuthenticated && !onAuthRoute) {
      router.replace("/welcome");
    } else if (isAuthenticated && onAuthRoute) {
      router.replace("/(tabs)");
    }
  }, [isAuthenticated, isLoading, segments, router]);

  if (isLoading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.background }}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }

  return (
    <Stack>
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen
        name="create-account"
        options={{ headerShown: false }}
      />
      <Stack.Screen name="verify-email" options={{ headerShown: false }} />
      <Stack.Screen name="forgot-password" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="edit-profile" options={{ headerShown: false }} />
      <Stack.Screen name="blocked-users" options={{ headerShown: false }} />
      <Stack.Screen name="settings" options={{ headerShown: false }} />
      <Stack.Screen name="profile" options={{ headerShown: false }} />
      <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="chat/new" options={{ headerShown: false }} />
      <Stack.Screen name="image-viewer" options={{ headerShown: false, presentation: "fullScreenModal", animation: "fade" }} />
      <Stack.Screen name="chat-theme" options={{ headerShown: false }} />
      <Stack.Screen name="ping/create" options={{ headerShown: false, presentation: "modal" }} />
      <Stack.Screen name="ping/viewer" options={{ headerShown: false, presentation: "fullScreenModal", animation: "fade" }} />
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
        <AppUpdateProvider>
          <NotificationBridge />
          <PresenceBridge />
          <AppUpdateBridge />
          <TabsStack />
        </AppUpdateProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}