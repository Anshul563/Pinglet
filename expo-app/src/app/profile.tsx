import { View, StyleSheet, Text, TouchableOpacity, Alert, ActivityIndicator } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useFocusEffect } from "expo-router";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { BackButton } from "@/components/BackButton";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Camera01Icon from "@hugeicons/core-free-icons/Camera01Icon";
import Logout01Icon from "@hugeicons/core-free-icons/Logout01Icon";
import { useState, useEffect, useCallback } from "react";
import { getMyAvatarUrl, uploadAvatar, removeAvatar } from "@/lib/avatars";

export default function ProfileScreen() {
  const { theme } = useTheme();
  const { user, logout } = useAuth();
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [loadingAvatar, setLoadingAvatar] = useState(true);
  const [uploading, setUploading] = useState(false);

  const displayName = user
    ? `${user.firstName} ${user.lastName}`.trim() || user.email
    : "Pinglet User";
  const initials = user
    ? `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase() || (user.email?.[0] ?? "?").toUpperCase()
    : "?";

  const loadAvatar = useCallback(async () => {
    setLoadingAvatar(true);
    try {
      const url = await getMyAvatarUrl();
      setAvatarUrl(url);
    } finally {
      setLoadingAvatar(false);
    }
  }, []);

  useEffect(() => {
    loadAvatar();
  }, [loadAvatar]);

  useFocusEffect(
    useCallback(() => {
      loadAvatar();
    }, [loadAvatar])
  );

  const handleChangePhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permission needed", "Please allow photo library access.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: "images",
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    const ext = asset.fileName?.split(".").pop()?.toLowerCase();
    const mimeFromExt: Record<string, string> = {
      jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
      gif: "image/gif", bmp: "image/bmp", tiff: "image/tiff", heic: "image/heic",
      heif: "image/heif", avif: "image/avif",
    };
    const mimeType = asset.mimeType || (ext ? mimeFromExt[ext] : undefined) || "image/jpeg";
    setUploading(true);
    try {
      const url = await uploadAvatar(asset.uri, mimeType);
      setAvatarUrl(url);
    } catch (e) {
      Alert.alert("Upload failed", (e as Error).message || "Could not upload avatar. Try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleRemovePhoto = async () => {
    Alert.alert("Remove photo", "Remove your profile photo?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          const ok = await removeAvatar();
          if (ok) setAvatarUrl(null);
        },
      },
    ]);
  };

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.headerRow, { borderBottomColor: theme.border }]}>
        <BackButton onPress={() => router.back()} isBackgroundVisible={false} />
        <Text style={[styles.headerTitle, { color: theme.text }]}>Profile</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.profileBlock}>
        <View style={styles.avatarWrap}>
          {loadingAvatar ? (
            <View style={[styles.avatar, { backgroundColor: theme.surface }]}>
              <ActivityIndicator color={theme.accent} />
            </View>
          ) : avatarUrl ? (
            <Image
              source={{ uri: avatarUrl }}
              style={styles.avatar}
              contentFit="cover"
              onError={() => setAvatarUrl(null)}
            />
          ) : (
            <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
              <Text style={[styles.avatarInitials, { color: theme.white }]}>{initials}</Text>
            </View>
          )}
          <TouchableOpacity
            style={[styles.cameraButton, { backgroundColor: theme.accent }]}
            onPress={handleChangePhoto}
            disabled={uploading}
            accessibilityLabel="Change photo"
          >
            {uploading ? (
              <ActivityIndicator size="small" color={theme.white} />
            ) : (
              <HugeiconsIcon icon={Camera01Icon} size={16} color={theme.white} strokeWidth={2} />
            )}
          </TouchableOpacity>
        </View>

        <Text style={[styles.name, { color: theme.text }]}>{displayName}</Text>
        {user?.username ? (
          <Text style={[styles.username, { color: theme.accent }]}>@{user.username}</Text>
        ) : null}
        {user?.email ? (
          <Text style={[styles.email, { color: theme.muted }]}>{user.email}</Text>
        ) : null}
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.muted }]}>ACCOUNT</Text>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <InfoRow label="First name" value={user?.firstName || "—"} theme={theme} />
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <InfoRow label="Last name" value={user?.lastName || "—"} theme={theme} />
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <InfoRow label="Email" value={user?.email || "—"} theme={theme} />
          {user?.username ? (
            <>
              <View style={[styles.divider, { backgroundColor: theme.border }]} />
              <InfoRow label="Username" value={`@${user.username}`} theme={theme} />
            </>
          ) : null}
        </View>
      </View>

      <View style={styles.actions}>
        {avatarUrl ? (
          <TouchableOpacity
            style={[styles.secondaryButton, { borderColor: theme.border }]}
            onPress={handleRemovePhoto}
          >
            <Text style={[styles.secondaryText, { color: theme.text }]}>Remove photo</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          style={[styles.logoutButton, { borderColor: theme.border }]}
          onPress={handleLogout}
        >
          <HugeiconsIcon icon={Logout01Icon} size={18} color={theme.accent} strokeWidth={2} />
          <Text style={[styles.logoutText, { color: theme.accent }]}>Sign out</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function InfoRow({ label, value, theme }: { label: string; value: string; theme: any }) {
  return (
    <View style={styles.infoRow}>
      <Text style={[styles.infoLabel, { color: theme.muted }]}>{label}</Text>
      <Text style={[styles.infoValue, { color: theme.text }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 52,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: "700", fontFamily: "OutfitSemiBold" },
  profileBlock: { alignItems: "center", paddingVertical: 24, gap: 6 },
  avatarWrap: { position: "relative", marginBottom: 8 },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: { fontSize: 32, fontWeight: "700", fontFamily: "OutfitBold" },
  cameraButton: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  name: { fontSize: 20, fontWeight: "700", fontFamily: "OutfitBold" },
  username: { fontSize: 15, fontFamily: "OutfitSemiBold" },
  email: { fontSize: 14, fontFamily: "Outfit" },
  section: { paddingHorizontal: 16, marginTop: 8 },
  sectionTitle: { fontSize: 12, fontWeight: "600", fontFamily: "OutfitSemiBold", marginBottom: 8, letterSpacing: 0.5 },
  card: { borderRadius: 14, borderWidth: 1, overflow: "hidden" },
  infoRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14 },
  infoLabel: { fontSize: 14, fontFamily: "Outfit" },
  infoValue: { fontSize: 14, fontFamily: "OutfitSemiBold", maxWidth: "60%" },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  actions: { paddingHorizontal: 16, marginTop: 24, gap: 12 },
  secondaryButton: { borderWidth: 1, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  secondaryText: { fontSize: 15, fontWeight: "600", fontFamily: "OutfitSemiBold" },
  logoutButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderRadius: 12, paddingVertical: 14 },
  logoutText: { fontSize: 15, fontWeight: "600", fontFamily: "OutfitSemiBold" },
});