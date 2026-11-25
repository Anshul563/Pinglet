import { View, StyleSheet, Text, TouchableOpacity, Alert, ActivityIndicator, ScrollView } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { router } from "expo-router";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { BackButton } from "@/components/BackButton";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Camera01Icon from "@hugeicons/core-free-icons/Camera01Icon";
import PencilEdit01Icon from "@hugeicons/core-free-icons/PencilEdit01Icon";
import AccountSetting01Icon from "@hugeicons/core-free-icons/AccountSetting01Icon";
import UserBlock01Icon from "@hugeicons/core-free-icons/UserBlock01Icon";
import UserLock01Icon from "@hugeicons/core-free-icons/UserLock01Icon";
import MoreHorizontalIcon from "@hugeicons/core-free-icons/MoreHorizontalIcon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import { useState } from "react";
import { uploadAvatar } from "@/lib/avatars";

function OptionRow({
  icon,
  label,
  value,
  onPress,
  theme,
}: {
  icon: any;
  label: string;
  value?: string;
  onPress?: () => void;
  theme: any;
}) {
  return (
    <TouchableOpacity
      style={[styles.optionRow, { borderBottomColor: theme.border }]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={[styles.optionIcon, { backgroundColor: theme.accent + "22" }]}>
        <HugeiconsIcon icon={icon} size={20} color={theme.white} strokeWidth={2} />
      </View>
      <Text style={[styles.optionLabel, { color: theme.text }]}>{label}</Text>
      <View style={styles.optionRight}>
        {value ? (
          <Text style={[styles.optionValue, { color: theme.muted }]}>{value}</Text>
        ) : null}
        <HugeiconsIcon icon={ArrowRight01Icon} size={18} color={theme.muted} strokeWidth={2} />
      </View>
    </TouchableOpacity>
  );
}

export default function ProfileScreen() {
  const { theme } = useTheme();
  const { user, setAvatarUrl } = useAuth();
  const [uploading, setUploading] = useState(false);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [isPrivate, setIsPrivate] = useState(false);
  const avatarUrl = user?.avatarUrl ?? null;
  const showAvatar = !!avatarUrl && avatarUrl !== failedUrl;

  const displayName = user
    ? `${user.firstName} ${user.lastName}`.trim() || user.email
    : "Pinglet User";
  const initials = user
    ? `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase() || (user.email?.[0] ?? "?").toUpperCase()
    : "?";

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
    setUploading(true);
    try {
      let uri = asset.uri;
      let mimeType = asset.mimeType || "image/jpeg";
      try {
        const processed = await manipulateAsync(
          asset.uri,
          [{ resize: { width: 512 } }],
          { compress: 0.85, format: SaveFormat.JPEG }
        );
        uri = processed.uri;
        mimeType = "image/jpeg";
      } catch {
        // keep original
      }
      const url = await uploadAvatar(uri, mimeType);
      setAvatarUrl(url);
    } catch (e) {
      Alert.alert("Upload failed", (e as Error).message || "Could not upload avatar. Try again.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.surface }]}>
      {/* Top 40% */}
      <View style={[styles.topArea, { backgroundColor: theme.surface }]}>
        <View style={styles.headerRow}>
          <BackButton onPress={() => router.back()} isBackgroundVisible={false} />
          <Text style={[styles.headerTitle, { color: theme.text }]}>Profile</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={styles.topContent}>
          <View style={styles.avatarWrap}>
            {showAvatar ? (
              <Image
                source={{ uri: avatarUrl }}
                style={styles.avatar}
                contentFit="cover"
                onError={() => setFailedUrl(avatarUrl)}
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
        </View>
      </View>

      {/* Bottom 60% */}
      <View style={[styles.bottomWrap, { backgroundColor: theme.background }]}>
        <ScrollView
          style={styles.bottomArea}
          contentContainerStyle={styles.optionsContent}
          showsVerticalScrollIndicator={false}
        >
        <OptionRow
          icon={PencilEdit01Icon}
          label="Edit Profile"
          onPress={() => Alert.alert("Edit Profile", "Coming soon")}
          theme={theme}
        />
        <OptionRow
          icon={AccountSetting01Icon}
          label="Settings"
          onPress={() => router.push("/settings")}
          theme={theme}
        />
        <OptionRow
          icon={UserBlock01Icon}
          label="Blocked Users"
          onPress={() => Alert.alert("Blocked Users", "Coming soon")}
          theme={theme}
        />
        <OptionRow
          icon={UserLock01Icon}
          label="Account Privacy"
          value={isPrivate ? "Private" : "Public"}
          onPress={() => setIsPrivate((v) => !v)}
          theme={theme}
        />
        <OptionRow
          icon={MoreHorizontalIcon}
          label="More"
          onPress={() => Alert.alert("More", "Coming soon")}
          theme={theme}
        />
      </ScrollView>
      </View>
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
  },
  headerTitle: { flex: 1, textAlign: "center", fontSize: 18, fontWeight: "700", fontFamily: "OutfitBold" },
  topArea: {
    height: "40%",
    paddingHorizontal: 16,
  },
  topContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarWrap: { position: "relative", marginBottom: 12 },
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
  },
  name: { fontSize: 20, fontWeight: "700", fontFamily: "OutfitBold" },
  username: { fontSize: 15, fontFamily: "Outfit", marginTop: 2 },
  bottomWrap: {
    height: "60%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: "hidden",
  },
  bottomArea: { flex: 1 },
  optionsContent: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 32 },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  optionIcon: {
    width: 36,
    height: 36,
    borderRadius: 50,
    alignItems: "center",
    justifyContent: "center",
  },
  optionLabel: { flex: 1, fontSize: 14, fontFamily: "Outfit" },
  optionRight: { flexDirection: "row", alignItems: "center", gap: 6 },
  optionValue: { fontSize: 14, fontFamily: "Outfit" },
});
