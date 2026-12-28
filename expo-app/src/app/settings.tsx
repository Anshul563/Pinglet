import { View, StyleSheet, Text, TouchableOpacity, ScrollView, Switch, Alert, Platform } from "react-native";
import React, { useEffect, useState } from "react";
import { router } from "expo-router";
import { useTheme } from "@/context/ThemeContext";
import { BackButton } from "@/components/BackButton";
import { HugeiconsIcon } from "@hugeicons/react-native";
import AccountSetting01Icon from "@hugeicons/core-free-icons/AccountSetting01Icon";
import Moon02Icon from "@hugeicons/core-free-icons/Moon02Icon";
import Notification01Icon from "@hugeicons/core-free-icons/Notification01Icon";
import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
import ColorsIcon from "@hugeicons/core-free-icons/ColorsIcon";
import { useAuth } from "@/context/AuthContext";
import {
  getNotificationPreferences,
  sendTestEmail,
  updateNotificationPreferences,
} from "@/lib/notifications";
import {
  getNotificationPermission,
  isRemotePushAvailable,
  registerForPushNotificationsAsync,
  requestNotificationPermission,
} from "@/lib/push";

function Row({
  icon,
  label,
  subtitle,
  value,
  onPress,
  trailing,
  theme,
}: {
  icon: any;
  label: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  trailing?: React.ReactNode;
  theme: any;
}) {
  return (
    <TouchableOpacity
      style={[styles.row, { borderBottomColor: theme.border }]}
      onPress={onPress}
      activeOpacity={0.7}
      disabled={!onPress && !trailing}
    >
      <View style={[styles.rowIcon, { backgroundColor: theme.accent + "22" }]}>
        <HugeiconsIcon icon={icon} size={20} color={theme.accent} strokeWidth={2} />
      </View>
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, { color: theme.text }]}>{label}</Text>
        {subtitle ? (
          <Text style={[styles.rowSubtitle, { color: theme.muted }]}>{subtitle}</Text>
        ) : null}
      </View>
      <View style={styles.rowRight}>
        {value ? (
          <Text style={[styles.rowValue, { color: theme.muted }]}>{value}</Text>
        ) : null}
        {trailing}
      </View>
    </TouchableOpacity>
  );
}

export default function SettingsScreen() {
  const { theme, toggleTheme } = useTheme();
  const user = useAuth().user;
  const [notifications, setNotifications] = useState(true);
  const [savingPush, setSavingPush] = useState(false);
  const [emailNotifications, setEmailNotifications] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const isDark = theme.name === "dark";

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      // The switch should reflect both the saved preference and the OS
      // permission, otherwise it can look enabled while alerts are blocked.
      const [prefs, granted] = await Promise.all([
        getNotificationPreferences(),
        getNotificationPermission(),
      ]);
      if (cancelled) return;
      setNotifications((prefs?.push ?? true) && granted);
      setEmailNotifications(prefs?.email ?? false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleTogglePush = async (next: boolean) => {
    if (savingPush) return;
    const previous = notifications;
    setNotifications(next);
    setSavingPush(true);
    try {
      if (next) {
        if (Platform.OS === "ios") {
          setNotifications(previous);
          Alert.alert(
            "iOS push not set up",
            "Push notifications currently work on Android. iOS needs an APNs or Expo push service configured on the backend."
          );
          return;
        }
        if (!isRemotePushAvailable) {
          setNotifications(previous);
          Alert.alert(
            "Development build required",
            "Push notifications are not available in Expo Go. Install a development build of Pinglet to receive them."
          );
          return;
        }
        const granted = await requestNotificationPermission();
        if (!granted) {
          setNotifications(previous);
          Alert.alert(
            "Notifications are off",
            "Allow notifications for Pinglet in your device settings to receive push alerts."
          );
          return;
        }
        await registerForPushNotificationsAsync({ requestPermission: true });
      }
      const saved = await updateNotificationPreferences({ push: next });
      if (!saved) throw new Error("Could not save your notification preference");
    } catch (e) {
      setNotifications(previous);
      Alert.alert(
        "Notifications",
        (e as Error).message || "Could not update notification settings"
      );
    } finally {
      setSavingPush(false);
    }
  };

  const handleToggleEmail = async (next: boolean) => {
    if (savingEmail) return;
    const previous = emailNotifications;
    setEmailNotifications(next);
    setSavingEmail(true);
    try {
      const saved = await updateNotificationPreferences({ email: next });
      if (!saved) throw new Error("Could not save your notification preference");
    } catch (e) {
      setEmailNotifications(previous);
      Alert.alert(
        "Email Notifications",
        (e as Error).message || "Could not update notification settings"
      );
    } finally {
      setSavingEmail(false);
    }
  };

  const handleSendTestEmail = async () => {
    if (sendingTestEmail) return;
    setSendingTestEmail(true);
    try {
      const result = await sendTestEmail();
      if (!result.ok) throw new Error(result.message);
      Alert.alert(
        "Test email sent",
        result.to
          ? `We sent a test email to ${result.to}. Check your inbox and spam folder.`
          : "Check your inbox and spam folder."
      );
    } catch (e) {
      Alert.alert(
        "Could not send test email",
        (e as Error).message || "Please try again in a moment."
      );
    } finally {
      setSendingTestEmail(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.headerRow}>
        <BackButton onPress={() => router.back()} isBackgroundVisible={false} />
        <Text style={[styles.headerTitle, { color: theme.text }]}>Settings</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={[styles.sectionTitle, { color: theme.muted }]}>APPEARANCE</Text>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Row
            icon={Moon02Icon}
            label="Dark Mode"
            trailing={
              <Switch
                value={isDark}
                onValueChange={toggleTheme}
                trackColor={{ false: theme.border, true: theme.accent }}
                thumbColor={theme.white}
              />
            }
            theme={theme}
          />
          <Row
            icon={ColorsIcon}
            label="Chat Theme"
            onPress={() => router.push("/chat-theme")}
            theme={theme}
          />
        </View>

        <Text style={[styles.sectionTitle, { color: theme.muted }]}>NOTIFICATIONS</Text>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Row
            icon={Notification01Icon}
            label="Push Notifications"
            trailing={
              <Switch
                value={notifications}
                onValueChange={handleTogglePush}
                disabled={savingPush}
                trackColor={{ false: theme.border, true: theme.accent }}
                thumbColor={theme.white}
              />
            }
            theme={theme}
          />
          <Row
            icon={Mail01Icon}
            label="Email Notifications"
            subtitle={user?.email || "Messages and friend requests by email"}
            trailing={
              <Switch
                value={emailNotifications}
                onValueChange={handleToggleEmail}
                disabled={savingEmail}
                trackColor={{ false: theme.border, true: theme.accent }}
                thumbColor={theme.white}
              />
            }
            theme={theme}
          />
          <Row
            icon={Mail01Icon}
            label="Send test email"
            value={sendingTestEmail ? "Sending..." : "Send"}
            onPress={handleSendTestEmail}
            theme={theme}
          />
        </View>

        <Text style={[styles.sectionTitle, { color: theme.muted }]}>ACCOUNT</Text>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Row
            icon={AccountSetting01Icon}
            label="Account Settings"
            onPress={() => Alert.alert("Account Settings", "Coming soon")}
            theme={theme}
          />
        </View>
      </ScrollView>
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
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 32 },
  sectionTitle: { fontSize: 12, fontWeight: "600", fontFamily: "OutfitSemiBold", marginBottom: 8, marginTop: 12, letterSpacing: 0.5 },
  card: { borderRadius: 14, borderWidth: 1, overflow: "hidden", marginBottom: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  rowText: { flex: 1 },
  rowLabel: { fontSize: 16, fontFamily: "OutfitSemiBold" },
  rowSubtitle: { fontSize: 12, fontFamily: "Outfit", marginTop: 2 },
  rowRight: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowValue: { fontSize: 14, fontFamily: "Outfit" },
});
