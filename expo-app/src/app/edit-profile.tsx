import { View, StyleSheet, Text, TouchableOpacity, ScrollView, TextInput, Alert, ActivityIndicator } from "react-native";
import { router } from "expo-router";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { BackButton } from "@/components/BackButton";
import { HugeiconsIcon } from "@hugeicons/react-native";
import PencilEdit01Icon from "@hugeicons/core-free-icons/PencilEdit01Icon";
import { useState } from "react";

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  theme,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: any;
  theme: any;
}) {
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.muted }]}>{label}</Text>
      <TextInput
        style={[styles.input, { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.muted}
        keyboardType={keyboardType}
        autoCapitalize="none"
      />
    </View>
  );
}

export default function EditProfileScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const [firstName, setFirstName] = useState(user?.firstName ?? "");
  const [lastName, setLastName] = useState(user?.lastName ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [age, setAge] = useState(user?.age ? String(user.age) : "");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      Alert.alert("Saved", "Profile updated (backend wiring pending).");
      router.back();
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.headerRow}>
        <BackButton onPress={() => router.back()} isBackgroundVisible={false} />
        <Text style={[styles.headerTitle, { color: theme.text }]}>Edit Profile</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.avatarRow}>
          <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
            <Text style={[styles.avatarInitials, { color: theme.white }]}>
              {(firstName?.[0] ?? "") + (lastName?.[0] ?? "") || "?"}
            </Text>
          </View>
          <HugeiconsIcon icon={PencilEdit01Icon} size={18} color={theme.accent} strokeWidth={2} />
        </View>

        <Field label="First Name" value={firstName} onChangeText={setFirstName} placeholder="First name" theme={theme} />
        <Field label="Last Name" value={lastName} onChangeText={setLastName} placeholder="Last name" theme={theme} />
        <Field label="Username" value={username} onChangeText={setUsername} placeholder="@username" theme={theme} />
        <Field label="Age" value={age} onChangeText={setAge} placeholder="Age" keyboardType="numeric" theme={theme} />

        <TouchableOpacity
          style={[styles.saveButton, { backgroundColor: theme.accent }]}
          onPress={handleSave}
          disabled={saving}
          activeOpacity={0.85}
        >
          {saving ? (
            <ActivityIndicator color={theme.white} />
          ) : (
            <Text style={[styles.saveText, { color: theme.white }]}>Save Changes</Text>
          )}
        </TouchableOpacity>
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
  avatarRow: { alignItems: "center", marginBottom: 20, gap: 8 },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: { fontSize: 28, fontWeight: "700", fontFamily: "OutfitBold" },
  field: { marginBottom: 14 },
  label: { fontSize: 12, fontWeight: "600", fontFamily: "OutfitSemiBold", marginBottom: 6, letterSpacing: 0.5 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: "Outfit",
  },
  saveButton: {
    marginTop: 8,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: { fontSize: 16, fontWeight: "600", fontFamily: "OutfitSemiBold" },
});
