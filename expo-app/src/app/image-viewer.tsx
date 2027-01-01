import { useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";

/**
 * Full-screen chat image preview. The chat row passes the local file URI that
 * was already downloaded/persisted for the message, so this screen never has
 * to re-fetch the image.
 */
export default function ImageViewerScreen() {
  const params = useLocalSearchParams<{ uri?: string | string[] }>();
  const insets = useSafeAreaInsets();
  const uri = Array.isArray(params.uri) ? params.uri[0] : params.uri;
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {uri && !failed ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          cachePolicy="memory-disk"
          transition={120}
          onLoadEnd={() => setLoading(false)}
          onError={() => {
            setLoading(false);
            setFailed(true);
          }}
          accessibilityLabel="Full screen chat image"
        />
      ) : (
        <View style={styles.centered}>
          <Text style={styles.errorText}>
            {failed ? "This image could not be opened." : "No image to show."}
          </Text>
        </View>
      )}

      {loading && !failed ? (
        <View style={styles.centered} pointerEvents="none">
          <ActivityIndicator color="#ffffff" />
        </View>
      ) : null}

      <TouchableOpacity
        style={[
          styles.closeButton,
          { top: insets.top + 12, left: insets.left + 16 },
        ]}
        onPress={close}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Close image preview"
        hitSlop={10}
      >
        <HugeiconsIcon
          icon={Cancel01Icon}
          size={24}
          color="#ffffff"
          strokeWidth={2.4}
        />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
  },
  centered: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  errorText: {
    color: "#ffffff",
    fontSize: 15,
    fontFamily: "Outfit",
    textAlign: "center",
  },
  closeButton: {
    position: "absolute",
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.45)",
  },
});
