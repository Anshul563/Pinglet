import React, { useState, useEffect, useCallback } from "react";
import { View, StyleSheet, Text, TouchableOpacity, ScrollView, Alert, Modal, Share } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import * as Haptics from "expo-haptics";
import { uploadAvatar } from "@/lib/avatars";
import { ProfileHeader } from "@/components/profile/ProfileHeader";
import { HugeiconsIcon } from "@hugeicons/react-native";
import PencilEdit01Icon from "@hugeicons/core-free-icons/PencilEdit01Icon";
import UserBlock01Icon from "@hugeicons/core-free-icons/UserBlock01Icon";
import UserLock01Icon from "@hugeicons/core-free-icons/UserLock01Icon";
import Notification01Icon from "@hugeicons/core-free-icons/Notification01Icon";
import Moon02Icon from "@hugeicons/core-free-icons/Moon02Icon";
import Database01Icon from "@hugeicons/core-free-icons/Database01Icon";
import HelpCircleIcon from "@hugeicons/core-free-icons/HelpCircleIcon";
import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";

const HEADER_COLOR = "#140B22";

function Section({ title, theme, children }: { title: string; theme: any; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionLabel, { color: theme.muted }]}>{title}</Text>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>{children}</View>
    </View>
  );
}

function Row({
  icon,
  label,
  value,
  onPress,
  danger,
  theme,
}: {
  icon: any;
  label: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  theme: any;
}) {
  return (
    <TouchableOpacity
      style={[styles.row, { borderBottomColor: theme.border }]}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={[styles.iconChip, { backgroundColor: (danger ? "#FF4D4D" : theme.accent) + "2E" }]}>
        <HugeiconsIcon icon={icon} size={18} color={danger ? "#FF4D4D" : theme.accentLight} strokeWidth={2} />
      </View>
      <Text style={[styles.rowLabel, { color: danger ? "#FF4D4D" : theme.text }]}>{label}</Text>
      {value ? <Text style={[styles.rowValue, { color: theme.muted }]}>{value}</Text> : null}
      <Text style={[styles.caret, { color: theme.muted }]}>›</Text>
    </TouchableOpacity>
  );
}

export default function ProfileScreen() {
  const { theme, toggleTheme } = useTheme();
  const { user, setAvatarUrl, logout } = useAuth();
  const [uploading, setUploading] = useState(false);
  const [avatarUrl, setLocalAvatar] = useState<string | null>(user?.avatarUrl ?? null);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLocalAvatar(user?.avatarUrl ?? null);
  }, [user?.avatarUrl]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ friends: number; notes: number; memberSince: string | null }>(
        "GET",
        "/api/auth/me/summary",
        undefined,
        { authenticated: true }
      );
      if (res.success && res.data) {
        // stats removed
      }
      else setError(res.message || "Failed to load");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const username = user?.username ?? null;
  const displayName = user ? `${user.firstName} ${user.lastName}`.trim() || user.email : "Pinglet User";
  const bio = (user as any)?.bio ?? null;
  const shareUrl = username ? `https://pinglet.live/@${username}` : "";

  const handleAvatarChange = async () => {
    const ImagePicker = await import("expo-image-picker");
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
      const url = await uploadAvatar(asset.uri, asset.mimeType || "image/jpeg");
      setAvatarUrl(url);
      setLocalAvatar(url);
    } catch (e) {
      Alert.alert("Upload failed", (e as Error).message || "Could not upload avatar.");
    } finally {
      setUploading(false);
    }
  };

  const handleShare = async () => {
    if (!shareUrl) return;
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await Share.share({ message: `Add me on Pinglet: ${shareUrl}` });
  };

  const handleLogout = () => {
    Alert.alert("Log out", "Are you sure you want to log out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Log out",
        style: "destructive",
        onPress: async () => {
          await logout();
          router.replace("/login");
        },
      },
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.name === "dark" ? "#1B1030" : "#FBF5FF" }]}>
      <View style={{ backgroundColor: HEADER_COLOR }}>
        <ProfileHeader
        avatarUrl={avatarUrl}
        displayName={displayName}
        username={username}
        bio={bio}
        onBack={() => router.back()}
        onAvatarPress={() => setViewerOpen(true)}
        onCameraPress={handleAvatarChange}
        uploading={uploading}
      />
      </View>

      <View style={styles.chipRow}>
        <TouchableOpacity
          style={[styles.chip, { backgroundColor: "#2A1B42" }]}
          onPress={() => Alert.alert("Status", "Coming soon")}
          accessibilityRole="button"
          accessibilityLabel="Status"
        >
          <View style={[styles.dot, { backgroundColor: "#22C55E" }]} />
          <Text style={styles.chipText}>Free to chat</Text>
          <Text style={styles.chipCaret}>▾</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.sheet, { backgroundColor: theme.name === "dark" ? "#1B1030" : "#FBF5FF" }]}>
        <ScrollView contentContainerStyle={styles.sheetContent} showsVerticalScrollIndicator={false}>
          {loading ? (
            <Text style={{ color: theme.muted, textAlign: "center", marginTop: 20 }}>Loading…</Text>
          ) : error ? (
            <View style={{ alignItems: "center", marginTop: 20 }}>
              <Text style={{ color: theme.muted }}>{error}</Text>
              <TouchableOpacity onPress={load} style={{ marginTop: 12 }}>
                <Text style={{ color: "#C77DFF" }}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <Section title="Account" theme={theme}>
            <Row icon={PencilEdit01Icon} label="Edit profile" onPress={() => router.push("/edit-profile")} theme={theme} />
            <Row icon={PencilEdit01Icon} label="Invite friends" value={shareUrl || "—"} onPress={handleShare} theme={theme} />
            <Row icon={UserBlock01Icon} label="Blocked users" onPress={() => router.push("/blocked-users")} theme={theme} />
          </Section>

          <Section title="Privacy" theme={theme}>
            <Row icon={UserLock01Icon} label="Who can find me" value="Everyone" onPress={() => Alert.alert("Coming soon")} theme={theme} />
            <Row icon={UserLock01Icon} label="Who can send friend requests" value="Everyone" onPress={() => Alert.alert("Coming soon")} theme={theme} />
          </Section>

          <Section title="Preferences" theme={theme}>
            <Row icon={Notification01Icon} label="Notifications" value="On" onPress={() => router.push("/settings")} theme={theme} />
            <Row icon={Moon02Icon} label="Appearance" value={theme.name === "dark" ? "Dark" : "Light"} onPress={toggleTheme} theme={theme} />
            <Row icon={Notification01Icon} label="Low-data mode" value="Off" onPress={() => Alert.alert("Coming soon")} theme={theme} />
            <Row icon={Database01Icon} label="Storage and data" onPress={() => Alert.alert("Coming soon")} theme={theme} />
          </Section>

          <Section title="Support" theme={theme}>
            <Row icon={HelpCircleIcon} label="Help and feedback" onPress={() => Alert.alert("Coming soon")} theme={theme} />
            <Row icon={InformationCircleIcon} label="About Pinglet" value="1.0.0" onPress={() => Alert.alert("Coming soon")} theme={theme} />
          </Section>

          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border, marginTop: 8 }]}>
            <TouchableOpacity
              style={styles.logoutRow}
              onPress={handleLogout}
              accessibilityRole="button"
              accessibilityLabel="Log out"
            >
              <View style={[styles.iconChip, { backgroundColor: "#FF4D4D2E" }]}>
                <Text style={{ color: "#FF4D4D", fontSize: 16 }}>⎋</Text>
              </View>
              <Text style={[styles.rowLabel, { color: "#FF4D4D" }]}>Log out</Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.version, { color: theme.muted }]}>Pinglet 1.0.0</Text>
        </ScrollView>
      </View>

      <Modal visible={viewerOpen} transparent animationType="fade" onRequestClose={() => setViewerOpen(false)}>
        <View style={styles.modalBg}>
          <TouchableOpacity style={styles.modalClose} onPress={() => setViewerOpen(false)}>
            <Text style={{ color: "#FFFFFF", fontSize: 22 }}>✕</Text>
          </TouchableOpacity>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.modalImg} contentFit="contain" />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  chipRow: { alignItems: "center", marginTop: 0, marginBottom: 16 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    gap: 6,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { color: "#FFFFFF", fontSize: 13, fontFamily: "OutfitMedium" },
  chipCaret: { color: "#FFFFFF", fontSize: 12 },
  qaRow: { flexDirection: "row", gap: 8, paddingHorizontal: 16, marginBottom: 16 },
  qaBtn: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  qaIcon: { color: "#FFFFFF", fontSize: 14 },
  qaLabel: { color: "#FFFFFF", fontSize: 13, fontFamily: "OutfitMedium" },
  sheet: {
    flex: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -4,
    overflow: "hidden",
  },
  sheetContent: { paddingTop: 20, paddingBottom: 40, paddingHorizontal: 0 },
  section: { marginTop: 12, paddingHorizontal: 16 },
  sectionLabel: { fontSize: 13, fontFamily: "OutfitMedium", marginBottom: 6, marginLeft: 4 },
  card: { borderRadius: 20, borderWidth: 1, overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  iconChip: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  rowLabel: { flex: 1, fontSize: 16, fontFamily: "Outfit" },
  rowValue: { fontSize: 14, fontFamily: "Outfit", marginRight: 4 },
  caret: { fontSize: 18 },
  logoutRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 12,
  },
  version: { textAlign: "center", fontSize: 12, fontFamily: "Outfit", marginTop: 16, marginBottom: 8 },
  modalBg: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.85)",
    alignItems: "center",
    justifyContent: "center",
  },
  modalClose: { position: "absolute", top: 60, right: 20, zIndex: 10, padding: 10 },
  modalImg: { width: "80%", height: "60%" },
  qrCard: { padding: 24, borderRadius: 20, alignItems: "center", gap: 12 },
  qrUsername: { fontSize: 18, fontWeight: "600", fontFamily: "OutfitSemiBold", color: "#140B22" },
  qrActions: { flexDirection: "row", gap: 12, marginTop: 8 },
  qrBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: "#A828F5" },
  qrBtnText: { color: "#FFFFFF", fontSize: 14, fontFamily: "OutfitSemiBold" },
});
