import { View, StyleSheet, Text, TouchableOpacity } from "react-native";
import { Image } from "expo-image";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export function ProfileHeader({
  avatarUrl,
  displayName,
  username,
  bio,
  onBack,
  onAvatarPress,
  onCameraPress,
  uploading,
}: {
  avatarUrl: string | null;
  displayName: string;
  username: string | null;
  bio?: string | null;
  onBack: () => void;
  onAvatarPress: () => void;
  onCameraPress: () => void;
  uploading: boolean;
}) {
  const insets = useSafeAreaInsets();
  const initials = (displayName?.[0] ?? "?").toUpperCase();

  const copyUsername = async () => {
    if (!username) return;
    const Clipboard = await import("expo-clipboard");
    await Clipboard.setStringAsync(`@${username}`);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  return (
    <View style={styles.container}>
      <View style={[styles.topRow, { paddingTop: insets.top }]}>
        <TouchableOpacity
          onPress={onBack}
          style={styles.backBtn}
          accessibilityLabel="Back"
          accessibilityRole="button"
        >
          <HugeiconsIcon icon={ArrowLeft01Icon} size={24} color="#FFFFFF" strokeWidth={2.5} />
        </TouchableOpacity>
        <Text style={styles.title}>Profile</Text>
        <View style={{ width: 48 }} />
      </View>

      <TouchableOpacity
        onPress={onAvatarPress}
        style={styles.avatarWrap}
        accessibilityLabel="View avatar"
        accessibilityRole="button"
      >
        <View style={styles.ring}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatar} contentFit="cover" />
          ) : (
            <View style={[styles.avatar, { backgroundColor: "#A828F5" }]}>
              <Text style={styles.initials}>{initials}</Text>
            </View>
          )}
        </View>
        <TouchableOpacity
          onPress={onCameraPress}
          style={styles.cameraBadge}
          accessibilityLabel="Change photo"
          accessibilityRole="button"
          disabled={uploading}
        >
          {uploading ? (
            <Text style={styles.cameraText}>…</Text>
          ) : (
            <Text style={styles.cameraText}>📷</Text>
          )}
        </TouchableOpacity>
      </TouchableOpacity>

      <Text style={styles.name} numberOfLines={1}>
        {displayName}
      </Text>
      {username ? (
        <TouchableOpacity onLongPress={copyUsername} delayLongPress={400}>
          <Text style={styles.username}>@{username}</Text>
        </TouchableOpacity>
      ) : null}
      {bio ? (
        <Text style={styles.bio} numberOfLines={2}>
          {bio}
        </Text>
      ) : (
        <TouchableOpacity onPress={() => router.push("/edit-profile")}>
          <Text style={styles.addBio}>Add a bio</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: "center", paddingHorizontal: 16, paddingBottom: 28 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    height: 56,
  },
  backBtn: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, textAlign: "center", color: "#FFFFFF", fontSize: 17, fontWeight: "600", fontFamily: "OutfitSemiBold" },
  avatarWrap: { marginTop: 12, position: "relative" },
  ring: {
    width: 88 + 6 + 6,
    height: 88 + 6 + 6,
    borderRadius: (88 + 12) / 2,
    borderWidth: 3,
    borderColor: "#A828F5",
    padding: 3,
    backgroundColor: "#140B22",
    alignItems: "center",
    justifyContent: "center",
  },
  avatar: { width: 88, height: 88, borderRadius: 44 },
  initials: { color: "#FFFFFF", fontSize: 32, fontWeight: "700", fontFamily: "OutfitBold" },
  cameraBadge: {
    position: "absolute",
    right: 2,
    bottom: 2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#A828F5",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#140B22",
  },
  cameraText: { color: "#FFFFFF", fontSize: 12 },
  name: { marginTop: 8, color: "#FFFFFF", fontSize: 22, fontWeight: "600", fontFamily: "OutfitSemiBold" },
  username: { marginTop: 2, color: "#C77DFF", fontSize: 15, fontWeight: "500", fontFamily: "OutfitMedium" },
  bio: { marginTop: 6, color: "rgba(255,255,255,0.75)", fontSize: 14, fontFamily: "Outfit", textAlign: "center", maxWidth: "90%" },
  addBio: { marginTop: 6, color: "#C77DFF", fontSize: 13, fontFamily: "OutfitMedium" },
});
