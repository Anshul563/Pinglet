import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Image } from "expo-image";
import { HugeiconsIcon } from "@hugeicons/react-native";
import QrCodeScanIcon from "@hugeicons/core-free-icons/QrCodeScanIcon";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { BackButton } from "@/components/BackButton";
import { router } from "expo-router";

export default function QrScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const data = user?.username || user?.id || "pinglet";
  const name = `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim() || "Pinglet User";
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(data)}&bgcolor=ffffff&color=000000&margin=10`;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <BackButton onPress={() => router.back()} isBackgroundVisible={false} />
        <Text style={[styles.title, { color: theme.text }]}>My QR Code</Text>
        <TouchableOpacity
          style={[styles.scanButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
          onPress={() => router.push("/qr-scan" as any)}
          accessibilityLabel="Scan QR code"
        >
          <HugeiconsIcon icon={QrCodeScanIcon} size={20} color={theme.text} strokeWidth={2} />
          <Text style={[styles.scanText, { color: theme.text }]}>Scan</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Image source={{ uri: qrUrl }} style={styles.qr} contentFit="contain" />
          <Text style={[styles.name, { color: theme.text }]}>{name}</Text>
          <Text style={[styles.username, { color: theme.muted }]}>@{data}</Text>
        </View>
        <Text style={[styles.hint, { color: theme.muted }]}>
          Share this QR code so others can find and message you.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 52,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  title: { flex: 1, fontSize: 18, fontWeight: "700", fontFamily: "OutfitSemiBold" },
  scanButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  scanText: { fontSize: 13, fontWeight: "600", fontFamily: "OutfitSemiBold" },
  content: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 20 },
  card: {
    alignItems: "center",
    padding: 24,
    borderRadius: 20,
    borderWidth: 1,
    gap: 12,
  },
  qr: { width: 240, height: 240 },
  name: { fontSize: 18, fontWeight: "700", fontFamily: "OutfitBold" },
  username: { fontSize: 14, fontFamily: "Outfit" },
  hint: { fontSize: 13, fontFamily: "Outfit", textAlign: "center", paddingHorizontal: 24 },
});