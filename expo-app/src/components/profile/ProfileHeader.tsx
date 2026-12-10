import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Image } from "expo-image";
import { HugeiconsIcon } from "@hugeicons/react-native";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import Camera01Icon from "@hugeicons/core-free-icons/Camera01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import * as Haptics from "expo-haptics";
import * as Clipboard from "expo-clipboard";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/context/ThemeContext";

export function ProfileHeader({
  avatarUrl,
  displayName,
  username,
  bio,
  onBack,
  onAvatarPress,
  onCameraPress,
  onAddBio,
  uploading,
}: {
  avatarUrl: string | null;
  displayName: string;
  username: string | null;
  bio?: string | null;
  onBack: () => void;
  onAvatarPress: () => void;
  onCameraPress: () => void;
  onAddBio: () => void;
  uploading: boolean;
}) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const palette = theme.profile;
  const initials = (displayName?.[0] ?? "?").toUpperCase();
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    []
  );

  const copyUsername = useCallback(async () => {
    if (!username) return;
    await Clipboard.setStringAsync(`@${username}`);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setToastVisible(true);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastVisible(false), 1600);
  }, [username]);

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.topRow,
          { paddingTop: insets.top, height: 56 + insets.top },
        ]}
      >
        <TouchableOpacity
          onPress={onBack}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <HugeiconsIcon
            icon={ArrowLeft01Icon}
            size={24}
            color={palette.onBrand}
            strokeWidth={2.2}
          />
        </TouchableOpacity>
        <Text
          style={[styles.title, { color: palette.onBrand }]}
          maxFontSizeMultiplier={1.3}
        >
          Profile
        </Text>
        <View style={styles.titleSpacer} />
      </View>

      <View style={styles.body}>
        <TouchableOpacity
          onPress={onAvatarPress}
          style={styles.avatarWrap}
          accessibilityRole="button"
          accessibilityLabel="View profile photo"
        >
          <View
            style={[
              styles.ring,
              { borderColor: theme.accent, backgroundColor: palette.header },
            ]}
          >
            {avatarUrl ? (
              <Image
                source={{ uri: avatarUrl }}
                style={styles.avatar}
                contentFit="cover"
                transition={150}
              />
            ) : (
              <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
                <Text style={[styles.initials, { color: palette.onBrand }]}>
                  {initials}
                </Text>
              </View>
            )}
          </View>
          <TouchableOpacity
            onPress={onCameraPress}
            style={[
              styles.cameraBadge,
              { backgroundColor: theme.accent, borderColor: palette.header },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Change profile photo"
            disabled={uploading}
            hitSlop={8}
          >
            {uploading ? (
              <ActivityIndicator size="small" color={palette.onBrand} />
            ) : (
              <HugeiconsIcon
                icon={Camera01Icon}
                size={14}
                color={palette.onBrand}
                strokeWidth={2.2}
              />
            )}
          </TouchableOpacity>
        </TouchableOpacity>

        <View style={styles.details}>
          <Text
            style={[styles.name, { color: palette.onBrand }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
          >
            {displayName}
          </Text>
          {username ? (
            <TouchableOpacity
              onLongPress={copyUsername}
              delayLongPress={400}
              accessibilityRole="button"
              accessibilityLabel={`Username @${username}`}
              accessibilityHint="Long press to copy your username"
              hitSlop={6}
            >
              <Text
                style={[styles.username, { color: palette.onBrandAccent }]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
              >
                @{username}
              </Text>
            </TouchableOpacity>
          ) : null}
          {bio ? (
            <TouchableOpacity
              onPress={onAddBio}
              accessibilityRole="button"
              accessibilityLabel="Edit bio"
              hitSlop={4}
            >
              <Text
                style={[styles.bio, { color: palette.onBrandMuted }]}
                numberOfLines={2}
                ellipsizeMode="tail"
                maxFontSizeMultiplier={1.3}
              >
                {bio}
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={onAddBio}
              style={styles.addBioButton}
              accessibilityRole="button"
              accessibilityLabel="Add a bio"
              hitSlop={8}
            >
              <Text
                style={[styles.addBio, { color: palette.onBrandAccent }]}
                maxFontSizeMultiplier={1.3}
              >
                Add a bio
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <View style={styles.toastWrap} pointerEvents="none">
        {toastVisible ? (
          <View style={[styles.toast, { backgroundColor: palette.chip }]}>
            <HugeiconsIcon
              icon={Tick02Icon}
              size={14}
              color={palette.onBrandAccent}
              strokeWidth={2.4}
            />
            <Text style={[styles.toastText, { color: palette.onBrand }]}>
              Username copied
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const AVATAR_SIZE = 88;
const RING_SIZE = AVATAR_SIZE + 12;

const styles = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingBottom: 16 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
  },
  backButton: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -12,
  },
  title: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontFamily: "OutfitSemiBold",
  },
  titleSpacer: { width: 36 },
  body: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    gap: 16,
  },
  avatarWrap: { position: "relative" },
  ring: {
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: 3,
    padding: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: { fontSize: 32, fontFamily: "OutfitBold" },
  cameraBadge: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
  },
  details: { flex: 1, minWidth: 0, justifyContent: "center" },
  name: { fontSize: 22, lineHeight: 28, fontFamily: "OutfitSemiBold" },
  username: {
    marginTop: 1,
    fontSize: 15,
    lineHeight: 20,
    fontFamily: "OutfitMedium",
  },
  bio: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 19,
    fontFamily: "Outfit",
  },
  addBioButton: {
    marginTop: 4,
    minHeight: 28,
    justifyContent: "center",
    alignSelf: "flex-start",
  },
  addBio: { fontSize: 13, fontFamily: "OutfitMedium" },
  toastWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 4,
    alignItems: "center",
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  toastText: { fontSize: 13, fontFamily: "OutfitMedium" },
});
