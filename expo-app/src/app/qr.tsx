import { useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import QrCodeScanIcon from "@hugeicons/core-free-icons/QrCodeScanIcon";
import * as Haptics from "expo-haptics";
import QRCode from "react-native-qrcode-svg";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { BackButton } from "@/components/BackButton";
import { Colors } from "@/constants/colors";
import { router } from "expo-router";

export default function QrScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const palette = theme.profile;

  const qrValue = user?.username || user?.id || "pinglet";
  const name =
    `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim() || "Pinglet User";
  const username = user?.username ?? null;
  const initials = (
    (user?.firstName?.[0] ?? "") + (user?.lastName?.[0] ?? "")
  ).toUpperCase() || (username?.[0] ?? "?").toUpperCase();

  const avatarUrl = user?.avatarUrl ?? null;
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showAvatar = !!avatarUrl && avatarUrl !== failedUrl;

  // Keep the code large on phones but inside the card on small screens.
  const qrSize = Math.max(180, Math.min(220, width - 150));
  // The logo art sits in a lot of transparent padding, so a slightly larger
  // box still leaves the ghost mark small and the modules readable.
  const logoSize = Math.round(qrSize * 0.26);

  const openScanner = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push("/qr-scan" as any);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <LinearGradient
        pointerEvents="none"
        colors={[theme.accentSoft, `${theme.background}00`]}
        style={styles.glow}
      />

      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={styles.headerRow}>
          <BackButton onPress={() => router.back()} />
          <TouchableOpacity
            style={[
              styles.scanButton,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
            onPress={openScanner}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Scan a QR code"
            hitSlop={6}
          >
            <HugeiconsIcon
              icon={QrCodeScanIcon}
              size={18}
              color={theme.accent}
              strokeWidth={2.2}
            />
            <Text
              style={[styles.scanText, { color: theme.text }]}
              maxFontSizeMultiplier={1.2}
            >
              Scan
            </Text>
          </TouchableOpacity>
        </View>
        <Text
          style={[styles.title, { color: theme.text }]}
          maxFontSizeMultiplier={1.2}
        >
          My QR Code
        </Text>
        <Text
          style={[styles.subtitle, { color: theme.muted }]}
          maxFontSizeMultiplier={1.2}
        >
          Let others scan to start a chat with you.
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.card,
            {
              backgroundColor: palette.header,
              borderColor: `${theme.accent}33`,
            },
          ]}
        >
          <View style={styles.identity}>
            <View style={[styles.avatarRing, { borderColor: theme.accent }]}>
              <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
                {showAvatar ? (
                  <Image
                    source={{ uri: avatarUrl }}
                    style={styles.avatarImage}
                    contentFit="cover"
                    transition={150}
                    onError={() => setFailedUrl(avatarUrl)}
                  />
                ) : (
                  <Text
                    style={[styles.initials, { color: palette.onBrand }]}
                    maxFontSizeMultiplier={1.2}
                  >
                    {initials}
                  </Text>
                )}
              </View>
            </View>
            <View style={styles.identityText}>
              <Text
                style={[styles.name, { color: palette.onBrand }]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
              >
                {name}
              </Text>
              {username ? (
                <Text
                  style={[styles.handle, { color: palette.onBrandAccent }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                >
                  @{username}
                </Text>
              ) : (
                <Text
                  style={[styles.handle, { color: palette.onBrandMuted }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                >
                  Pinglet member
                </Text>
              )}
            </View>
          </View>

          <View
            style={[
              styles.qrTile,
              { borderColor: `${theme.accent}40` },
            ]}
            accessible
            accessibilityRole="image"
            accessibilityLabel={`QR code for ${name}`}
          >
            <QRCode
              value={qrValue}
              size={qrSize}
              color={Colors.black}
              backgroundColor={Colors.white}
              quietZone={8}
              ecl="H"
              logo={require("@/assets/images/Pinglet.png")}
              logoSize={logoSize}
              logoMargin={5}
              logoBackgroundColor={theme.accent}
              logoBorderRadius={Math.round(logoSize * 0.32)}
            />
          </View>

          <Text
            style={[styles.cardHint, { color: palette.onBrandMuted }]}
            maxFontSizeMultiplier={1.2}
          >
            Scan to chat on Pinglet
          </Text>
        </View>

        <Text
          style={[styles.hint, { color: theme.muted }]}
          maxFontSizeMultiplier={1.2}
        >
          Share this QR code so others can find and message you.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  glow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 280,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  scanButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  scanText: {
    fontSize: 13,
    lineHeight: 17,
    fontFamily: "OutfitSemiBold",
  },
  title: {
    marginTop: 16,
    fontSize: 28,
    lineHeight: 34,
    fontFamily: "OutfitBold",
    letterSpacing: -0.5,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: "Outfit",
  },
  content: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingTop: 12,
    gap: 18,
  },
  card: {
    width: "100%",
    maxWidth: 340,
    alignItems: "center",
    padding: 20,
    borderRadius: 28,
    borderWidth: 1,
    shadowColor: Colors.black,
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    elevation: 12,
  },
  identity: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "stretch",
    gap: 12,
    marginBottom: 18,
  },
  avatarRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  initials: {
    fontSize: 15,
    fontFamily: "OutfitBold",
  },
  identityText: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 17,
    lineHeight: 22,
    fontFamily: "OutfitSemiBold",
  },
  handle: {
    marginTop: 1,
    fontSize: 13,
    lineHeight: 17,
    fontFamily: "OutfitMedium",
  },
  qrTile: {
    padding: 12,
    borderRadius: 22,
    borderWidth: 1,
    backgroundColor: Colors.white,
  },
  cardHint: {
    marginTop: 16,
    fontSize: 12,
    lineHeight: 16,
    fontFamily: "OutfitMedium",
  },
  hint: {
    maxWidth: 300,
    paddingHorizontal: 8,
    fontSize: 13,
    lineHeight: 19,
    fontFamily: "Outfit",
    textAlign: "center",
  },
});
