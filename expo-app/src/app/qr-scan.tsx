import { View, Text, StyleSheet, TouchableOpacity, Alert, ActivityIndicator } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { HugeiconsIcon } from "@hugeicons/react-native";
import QrCode01Icon from "@hugeicons/core-free-icons/QrCode01Icon";
import { useTheme } from "@/context/ThemeContext";
import { BackButton } from "@/components/BackButton";
import { router } from "expo-router";
import { useState, useCallback } from "react";
import { openDirectChat } from "@/lib/chat";

export default function QrScreen() {
  const { theme } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);

  const handleScan = useCallback(
    async ({ data }: { data: string }) => {
      if (scanned) return;
      setScanned(true);
      try {
        const value = data.trim();
        const conv = await openDirectChat(value);
        if (conv) {
          const fullName =
            `${conv.participant.firstName} ${conv.participant.lastName}`.trim() ||
            conv.participant.username;
          router.replace(
            `/chat/${conv.id}?name=${encodeURIComponent(fullName)}&firstName=${encodeURIComponent(conv.participant.firstName)}&lastName=${encodeURIComponent(conv.participant.lastName)}&username=${encodeURIComponent(conv.participant.username ?? value)}&userId=${encodeURIComponent(conv.participant.id)}&avatar=${encodeURIComponent(conv.participant.avatarUrl ?? "")}` as any
          );
        } else {
          Alert.alert("Scanned", value, [
            { text: "OK", onPress: () => setScanned(false) },
          ]);
        }
      } catch {
        Alert.alert("Error", "Could not open chat for this code.", [
          { text: "OK", onPress: () => setScanned(false) },
        ]);
      }
    },
    [scanned]
  );

  if (!permission) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={styles.centered}>
          <HugeiconsIcon icon={QrCode01Icon} size={48} color={theme.muted} strokeWidth={1.5} />
          <Text style={[styles.message, { color: theme.text }]}>
            Camera permission is required to scan QR codes.
          </Text>
          <TouchableOpacity
            style={[styles.button, { backgroundColor: theme.accent }]}
            onPress={requestPermission}
          >
            <Text style={[styles.buttonText, { color: theme.white }]}>Grant permission</Text>
          </TouchableOpacity>
        </View>
        <BackButton onPress={() => router.back()} isBackgroundVisible={false} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        onBarcodeScanned={scanned ? undefined : handleScan}
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
      />
      <View style={styles.overlay}>
        <View style={styles.topBar}>
          <BackButton onPress={() => router.back()} isBackgroundVisible={false} />
          <Text style={[styles.title, { color: "#FFFFFF" }]}>Scan QR code</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={styles.frameWrap}>
          <View style={styles.frame} />
        </View>
        <Text style={styles.hint}>Align the QR code within the frame</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  message: { fontSize: 16, fontFamily: "Outfit", textAlign: "center" },
  button: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12 },
  buttonText: { fontSize: 15, fontWeight: "600", fontFamily: "OutfitSemiBold" },
  overlay: { ...StyleSheet.absoluteFill, justifyContent: "space-between", padding: 16 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 40 },
  title: { fontSize: 18, fontWeight: "700", fontFamily: "OutfitSemiBold" },
  frameWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  frame: {
    width: 240,
    height: 240,
    borderWidth: 3,
    borderColor: "#FFFFFF",
    borderRadius: 20,
    backgroundColor: "transparent",
  },
  hint: { textAlign: "center", color: "#FFFFFF", fontSize: 14, fontFamily: "Outfit", marginBottom: 24 },
});