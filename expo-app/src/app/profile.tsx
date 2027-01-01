import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import Constants from "expo-constants";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import Database01Icon from "@hugeicons/core-free-icons/Database01Icon";
import HelpCircleIcon from "@hugeicons/core-free-icons/HelpCircleIcon";
import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
import Leaf01Icon from "@hugeicons/core-free-icons/Leaf01Icon";
import Logout01Icon from "@hugeicons/core-free-icons/Logout01Icon";
import Moon02Icon from "@hugeicons/core-free-icons/Moon02Icon";
import Notification01Icon from "@hugeicons/core-free-icons/Notification01Icon";
import PencilEdit01Icon from "@hugeicons/core-free-icons/PencilEdit01Icon";
import Share01Icon from "@hugeicons/core-free-icons/Share01Icon";
import UserBlock01Icon from "@hugeicons/core-free-icons/UserBlock01Icon";
import UserLock01Icon from "@hugeicons/core-free-icons/UserLock01Icon";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { useThemeStore } from "@/stores/themeStore";
import { useAppSettingsStore } from "@/stores/appSettingsStore";
import { uploadAvatar } from "@/lib/avatars";
import { ProfileHeader } from "@/components/profile/ProfileHeader";
import { StatusChip } from "@/components/profile/StatusChip";
import { BioSheet } from "@/components/profile/BioSheet";
import { SettingsSection } from "@/components/profile/SettingsSection";
import { SettingsRow } from "@/components/profile/SettingsRow";
import { OptionSheet } from "@/components/profile/OptionSheet";
import {
  PRIVACY_LABELS,
  PRIVACY_OPTIONS,
  type PrivacyChoice,
  type ProfileStatus,
} from "@/types/profile";

type PrivacyField = "findMe" | "friendRequests";
type AppearanceChoice = "system" | "light" | "dark";

const APPEARANCE_OPTIONS: { value: AppearanceChoice; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export default function ProfileScreen() {
  const { theme, setTheme } = useTheme();
  const userTheme = useThemeStore((state) => state.userTheme);
  const { user, setAvatarUrl, logout, updateProfile } = useAuth();
  const lowDataMode = useAppSettingsStore((state) => state.lowDataMode);
  const hydrateAppSettings = useAppSettingsStore((state) => state.hydrate);
  const setLowDataMode = useAppSettingsStore((state) => state.setLowDataMode);
  const insets = useSafeAreaInsets();
  const palette = theme.profile;

  const [uploading, setUploading] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [privacyField, setPrivacyField] = useState<PrivacyField | null>(null);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [bioOpen, setBioOpen] = useState(false);

  const username = user?.username ?? null;
  const displayName = user
    ? `${user.firstName} ${user.lastName}`.trim() || user.email || "Pinglet user"
    : "Pinglet user";
  const shareUrl = username ? `https://pinglet.live/@${username}` : "";
  const inviteValue = username ? `pinglet.live/@${username}` : undefined;
  const appVersion = Constants.expoConfig?.version ?? "1.0.0";

  useEffect(() => {
    if (user?.id) void hydrateAppSettings(user.id);
  }, [hydrateAppSettings, user?.id]);

  const handleAvatarChange = async () => {
    const ImagePicker = await import("expo-image-picker");
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Photo access needed",
        "Allow photo library access to change your profile photo."
      );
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
    } catch (e) {
      Alert.alert(
        "Upload failed",
        (e as Error).message || "Could not upload your photo."
      );
    } finally {
      setUploading(false);
    }
  };

  const handleShare = async () => {
    if (!shareUrl) {
      Alert.alert("No username yet", "Add a username before sharing your profile.");
      return;
    }
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await Share.share({ message: `Add me on Pinglet: ${shareUrl}` });
  };

  const handleStatusSave = useCallback(
    async (status: ProfileStatus, statusUntil: number | null) => {
      await updateProfile({ status, statusUntil });
    },
    [updateProfile]
  );

  const handleBioSave = useCallback(
    async (bio: string | null) => {
      await updateProfile({ bio });
    },
    [updateProfile]
  );

  const handlePrivacySelect = useCallback(
    async (value: PrivacyChoice) => {
      if (!privacyField) return;
      await updateProfile(
        privacyField === "findMe"
          ? { findMe: value }
          : { friendRequests: value }
      );
    },
    [privacyField, updateProfile]
  );

  const openComingSoon = () => router.push("/coming-soon");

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
    <View style={[styles.container, { backgroundColor: palette.sheet }]}>
      <View style={{ backgroundColor: palette.header }}>
        <ProfileHeader
          avatarUrl={user?.avatarUrl ?? null}
          displayName={displayName}
          username={username}
          bio={user?.bio ?? null}
          onBack={() => router.back()}
          onAvatarPress={() => setViewerOpen(true)}
          onCameraPress={handleAvatarChange}
          onAddBio={() => setBioOpen(true)}
          uploading={uploading}
        />
        <View style={styles.chipRow}>
          <StatusChip
            status={user?.status ?? "free"}
            statusUntil={user?.statusUntil ?? null}
            onSave={handleStatusSave}
          />
        </View>
      </View>

      <View style={[styles.sheet, { backgroundColor: palette.sheet }]}>
        <View style={[styles.handle, { backgroundColor: palette.divider }]} />
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 28 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <SettingsSection title="Account">
            <SettingsRow
              icon={PencilEdit01Icon}
              label="Edit profile"
              onPress={() => router.push("/edit-profile")}
            />
            <SettingsRow
              icon={Share01Icon}
              label="Invite friends"
              value={inviteValue}
              onPress={handleShare}
              accessibilityHint="Opens the share sheet"
            />
            <SettingsRow
              icon={UserBlock01Icon}
              label="Blocked users"
              onPress={() => router.push("/blocked-users")}
              showDivider={false}
            />
          </SettingsSection>

          <SettingsSection title="Privacy">
            <SettingsRow
              icon={UserLock01Icon}
              label="Who can find me"
              value={PRIVACY_LABELS[user?.findMe ?? "everyone"]}
              onPress={() => setPrivacyField("findMe")}
            />
            <SettingsRow
              icon={UserLock01Icon}
              label="Who can send friend requests"
              value={PRIVACY_LABELS[user?.friendRequests ?? "everyone"]}
              onPress={() => setPrivacyField("friendRequests")}
              showDivider={false}
            />
          </SettingsSection>

          <SettingsSection title="Preferences">
            <SettingsRow
              icon={Notification01Icon}
              label="Notifications"
              value="On"
              onPress={() => router.push("/settings")}
            />
            <SettingsRow
              icon={Moon02Icon}
              label="Appearance"
              value={
                userTheme
                  ? userTheme === "dark"
                    ? "Dark"
                    : "Light"
                  : "System"
              }
              onPress={() => setAppearanceOpen(true)}
              accessibilityHint="Choose System, Light or Dark"
            />
            <SettingsRow
              icon={Leaf01Icon}
              label="Low-data mode"
              value={lowDataMode ? "On" : "Off"}
              onPress={() => {
                if (user?.id) void setLowDataMode(user.id, !lowDataMode);
              }}
              accessibilityHint="Reduce automatic media downloads in Pings"
            />
            <SettingsRow
              icon={Database01Icon}
              label="Storage and data"
              onPress={openComingSoon}
              showDivider={false}
            />
          </SettingsSection>

          <SettingsSection title="Support">
            <SettingsRow
              icon={HelpCircleIcon}
              label="Help and feedback"
              onPress={openComingSoon}
            />
            <SettingsRow
              icon={InformationCircleIcon}
              label="About Pinglet"
              value={appVersion}
              onPress={() =>
                Alert.alert(
                  "About Pinglet",
                  `Version ${appVersion}\n\nA calm place to chat with your people.`
                )
              }
              showDivider={false}
            />
          </SettingsSection>

          <View
            style={[
              styles.logoutCard,
              {
                backgroundColor: palette.card,
                borderColor: palette.cardBorder,
              },
            ]}
          >
            <SettingsRow
              icon={Logout01Icon}
              label="Log out"
              danger
              showChevron={false}
              showDivider={false}
              onPress={handleLogout}
              accessibilityHint="Signs you out of this device"
            />
          </View>

          <Text style={[styles.version, { color: palette.muted }]}>
            Pinglet {appVersion}
          </Text>
        </ScrollView>
      </View>

      <Modal
        visible={viewerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setViewerOpen(false)}
      >
        <View style={[styles.viewer, { backgroundColor: palette.header }]}>
          <TouchableOpacity
            onPress={() => setViewerOpen(false)}
            style={[
              styles.viewerClose,
              { top: insets.top + 8, backgroundColor: palette.chip },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Close photo"
          >
            <HugeiconsIcon
              icon={Cancel01Icon}
              size={22}
              color={palette.onBrand}
              strokeWidth={2.2}
            />
          </TouchableOpacity>
          {user?.avatarUrl ? (
            <Image
              source={{ uri: user.avatarUrl }}
              style={styles.viewerImage}
              contentFit="contain"
              cachePolicy="memory-disk"
              transition={120}
            />
          ) : (
            <Text style={[styles.viewerEmpty, { color: palette.onBrandMuted }]}>
              No profile photo yet
            </Text>
          )}
        </View>
      </Modal>

      <BioSheet
        visible={bioOpen}
        initialBio={user?.bio ?? null}
        onSave={handleBioSave}
        onClose={() => setBioOpen(false)}
      />

      <OptionSheet
        visible={appearanceOpen}
        title="Appearance"
        options={APPEARANCE_OPTIONS}
        value={userTheme ?? "system"}
        onSelect={async (value) => {
          setTheme(value === "system" ? null : value);
        }}
        onClose={() => setAppearanceOpen(false)}
      />

      <OptionSheet
        visible={privacyField !== null}
        title={
          privacyField === "friendRequests"
            ? "Who can send friend requests"
            : "Who can find me"
        }
        options={PRIVACY_OPTIONS}
        value={
          privacyField === "friendRequests"
            ? user?.friendRequests ?? "everyone"
            : user?.findMe ?? "everyone"
        }
        onSelect={handlePrivacySelect}
        onClose={() => setPrivacyField(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  chipRow: { alignItems: "center", paddingBottom: 18 },
  sheet: {
    flex: 1,
    marginTop: -14,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: "hidden",
  },
  handle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    marginTop: 10,
  },
  content: { paddingHorizontal: 16, paddingTop: 8 },
  logoutCard: {
    marginTop: 24,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  version: {
    textAlign: "center",
    fontSize: 12,
    fontFamily: "Outfit",
    marginTop: 16,
  },
  viewer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  viewerClose: {
    position: "absolute",
    right: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  viewerImage: { width: "86%", height: "62%" },
  viewerEmpty: { fontSize: 15, fontFamily: "Outfit" },
});
