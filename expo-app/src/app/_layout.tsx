import { Stack, usePathname, useRouter, useSegments } from "expo-router";
import { ThemeProvider, useTheme } from "@/context/ThemeContext";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { AppUpdateProvider } from "@/context/AppUpdateContext";
import { NotificationBridge } from "@/components/NotificationBridge";
import { PresenceBridge } from "@/components/PresenceBridge";
import { AppUpdateBridge } from "@/components/AppUpdateBridge";
import { ShareIntentProvider, useShareIntentContext } from "expo-share-intent";
import {
  prepareSharedImages,
  useShareIntentStore,
} from "@/lib/shareIntent";
import { setStyle } from "expo-navigation-bar";
import { useFonts } from "expo-font";
import { useEffect, useRef } from "react";
import { ActivityIndicator, Platform, View } from "react-native";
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

const AUTH_IN_PROGRESS_ROUTES = [
  "login",
  "create-account",
  "verify-email",
  "forgot-password",
];

/**
 * Receives files from the OS share sheet, copies them somewhere stable, then
 * opens the recipient picker. Runs once at the root so cold starts and shares
 * into an already-running app behave the same way.
 */
function ShareIntentBridge() {
  const router = useRouter();
  const pathname = usePathname();
  const processingRef = useRef(false);
  const { isReady, hasShareIntent, shareIntent, resetShareIntent } =
    useShareIntentContext();

  useEffect(() => {
    if (!isReady || !hasShareIntent || processingRef.current) return;
    const files = shareIntent.files ?? [];
    if (files.length === 0) {
      resetShareIntent();
      return;
    }

    processingRef.current = true;
    const store = useShareIntentStore.getState();
    store.setPreparing(true);
    const currentPath = pathname;

    void (async () => {
      try {
        const images = await prepareSharedImages(files);
        if (images.length === 0) {
          resetShareIntent();
          return;
        }
        useShareIntentStore.getState().setImages(images);
        resetShareIntent();

        const first = currentPath.split("/").filter(Boolean)[0] ?? "";
        if (
          currentPath !== "/share" &&
          !AUTH_IN_PROGRESS_ROUTES.includes(first)
        ) {
          router.push("/share");
        }
      } catch (error) {
        console.warn("Could not prepare shared images", error);
        resetShareIntent();
      } finally {
        processingRef.current = false;
        useShareIntentStore.getState().setPreparing(false);
      }
    })();
  }, [isReady, hasShareIntent, shareIntent, resetShareIntent, router, pathname]);

  return null;
}

function TabsStack() {
  const { theme } = useTheme();
  const { isAuthenticated, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const pendingSharedImages = useShareIntentStore((state) => state.images.length);

  useEffect(() => {
    setStyle(theme.name === "dark" ? "dark" : "light");
  }, [theme.name]);

  useEffect(() => {
    if (isLoading) return;
    const first = segments[0] as string | undefined;
    const onAuthRoute = !!first && AUTH_ROUTES.includes(first);
    const onShareRoute = first === "share";

    if (!isAuthenticated && !onAuthRoute && !onShareRoute) {
      router.replace("/welcome");
    } else if (isAuthenticated && onAuthRoute) {
      router.replace(pendingSharedImages > 0 ? "/share" : "/(tabs)");
    }
  }, [isAuthenticated, isLoading, segments, router, pendingSharedImages]);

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
      <Stack.Screen name="user/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="chat/new" options={{ headerShown: false }} />
      <Stack.Screen name="share" options={{ headerShown: false }} />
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
    <ShareIntentProvider
      options={{ resetOnBackground: true, disabled: Platform.OS === "web" }}
    >
      <ThemeProvider>
        <AuthProvider>
          <AppUpdateProvider>
            <ShareIntentBridge />
            <NotificationBridge />
            <PresenceBridge />
            <AppUpdateBridge />
            <TabsStack />
          </AppUpdateProvider>
        </AuthProvider>
      </ThemeProvider>
    </ShareIntentProvider>
  );
}