import { View, StyleSheet, Text, TouchableOpacity } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { BackButton } from "@/components/BackButton";

export default function ProfileScreen() {
  const { theme } = useTheme();
  const { user, logout } = useAuth();

  const displayName = user
    ? `${user.firstName} ${user.lastName}`.trim() || user.email
    : "Pinglet User";

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.headerRow}>
        <BackButton onPress={() => router.back()} />
      </View>
      <View style={styles.header}>
        <Image
          source={require("@/assets/images/Pinglet.png")}
          style={styles.avatar}
        />
        <Text style={[styles.name, { color: theme.text }]}>{displayName}</Text>
        {user?.email ? (
          <Text style={[styles.email, { color: theme.muted }]}>{user.email}</Text>
        ) : null}
        {user?.username ? (
          <Text style={[styles.username, { color: theme.accent }]}>
            @{user.username}
          </Text>
        ) : null}
      </View>
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          Account
        </Text>
      </View>
      <View style={styles.content}>
        <TouchableOpacity
          style={[styles.logoutButton, { borderColor: theme.border }]}
          onPress={handleLogout}
        >
          <Text style={[styles.logoutText, { color: theme.accent }]}>Sign out</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    paddingHorizontal: 16,
    paddingTop: 52,
    paddingBottom: 8,
  },
  header: {
    alignItems: "center",
    paddingBottom: 24,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginBottom: 12,
  },
  name: {
    fontSize: 20,
    fontWeight: "700",
  },
  email: {
    fontSize: 14,
    marginTop: 4,
  },
  username: {
    fontSize: 14,
    marginTop: 2,
  },
  section: {
    paddingHorizontal: 24,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
  },
  text: {
    fontSize: 16,
  },
  logoutButton: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  logoutText: {
    fontSize: 16,
    fontWeight: "600",
  },
});
