import { Text, View, StyleSheet, TextInput, TouchableOpacity, Alert, KeyboardAvoidingView, Platform } from "react-native";
import { Image } from "expo-image";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { router } from "expo-router";
import { useState } from "react";

export default function CreateAccount() {
  const { theme } = useTheme();
  const { register } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async () => {
    const parts = fullName.trim().split(/\s+/);
    const firstName = parts[0] || "";
    const lastName = parts.slice(1).join(" ");
    if (!firstName || !email.trim() || !password) {
      Alert.alert("Missing fields", "Please fill in all fields.");
      return;
    }
    if (password.length < 8) {
      Alert.alert("Weak password", "Password must be at least 8 characters.");
      return;
    }
    setSubmitting(true);
    const normalizedEmail = email.trim().toLowerCase();
    try {
      await register(firstName, lastName, 25, normalizedEmail, password);
      router.replace({
        pathname: "/verify-email",
        params: { email: normalizedEmail },
      });
    } catch (error) {
      Alert.alert("Sign up failed", (error as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.top}>
        <TouchableOpacity style={styles.back} onPress={() => router.back()}>
          <Text style={[styles.backText, { color: theme.accent }]}>← Back</Text>
        </TouchableOpacity>
        <Image
          source={require("@/assets/images/Pinglet.png")}
          style={styles.logo}
          contentFit="contain"
        />
        <Text style={[styles.title, { color: theme.text }]}>Create account</Text>
        <Text style={[styles.subtitle, { color: theme.muted }]}>
          Join Pinglet and start chatting
        </Text>
      </View>

      <View style={styles.form}>
        <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <TextInput
            style={[styles.input, { color: theme.text }]}
            placeholder="Full name"
            value={fullName}
            onChangeText={setFullName}
            autoCapitalize="words"
            autoCorrect={false}
            placeholderTextColor={theme.muted}
          />
        </View>
        <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <TextInput
            style={[styles.input, { color: theme.text }]}
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            placeholderTextColor={theme.muted}
          />
        </View>
        <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <TextInput
            style={[styles.input, { color: theme.text }]}
            placeholder="Password (min 8 characters)"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholderTextColor={theme.muted}
          />
        </View>

        <TouchableOpacity
          style={[styles.button, { backgroundColor: theme.accent, opacity: submitting ? 0.6 : 1 }]}
          onPress={handleCreate}
          disabled={submitting}
          activeOpacity={0.85}
        >
          <Text style={[styles.buttonText, { color: theme.white }]}>
            {submitting ? "Sending verification code…" : "Create account"}
          </Text>
        </TouchableOpacity>

        <View style={styles.footer}>
          <Text style={[styles.footerText, { color: theme.muted }]}>
            Already have an account?
          </Text>
          <TouchableOpacity onPress={() => router.push("/login")}>
            <Text style={[styles.linkText, { color: theme.accent }]}>Sign in</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Text style={[styles.footnote, { color: theme.muted }]}>
        By continuing you agree to Pinglet&apos;s Terms and Privacy Policy.
      </Text>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 40,
    justifyContent: "space-between",
  },
  top: {
    alignItems: "center",
    marginTop: 12,
    gap: 8,
  },
  back: {
    alignSelf: "flex-start",
    marginBottom: 8,
  },
  backText: {
    fontSize: 15,
    fontFamily: "OutfitSemiBold",
    fontWeight: "600",
  },
  logo: {
    width: 64,
    height: 64,
    marginBottom: 8,
  },
  title: {
    fontSize: 30,
    fontWeight: "700",
    fontFamily: "OutfitBold",
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 15,
    fontFamily: "Outfit",
  },
  form: {
    gap: 14,
  },
  inputWrap: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  input: {
    fontSize: 16,
    fontFamily: "Outfit",
    paddingVertical: 12,
  },
  button: {
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 4,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "600",
    fontFamily: "OutfitSemiBold",
  },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
  },
  footerText: {
    fontSize: 14,
    fontFamily: "Outfit",
  },
  linkText: {
    fontSize: 14,
    fontWeight: "600",
    fontFamily: "OutfitSemiBold",
  },
  footnote: {
    fontSize: 12,
    fontFamily: "Outfit",
    textAlign: "center",
    marginBottom: 12,
  },
});