import { Text, View, StyleSheet, TextInput, TouchableOpacity, Alert, KeyboardAvoidingView, Platform } from "react-native";
import { Image } from "expo-image";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { router } from "expo-router";
import { useState } from "react";

export default function Login() {
  const { theme } = useTheme();
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    if (!identifier.trim() || !password) {
      Alert.alert("Missing fields", "Please enter your email and password.");
      return;
    }
    setSubmitting(true);
    try {
      await login(identifier.trim(), password);
      router.replace("/(tabs)");
    } catch (error) {
      Alert.alert("Sign in failed", (error as Error).message);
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
        <Image
          source={require("@/assets/images/Pinglet.png")}
          style={styles.logo}
          contentFit="contain"
        />
        <Text style={[styles.title, { color: theme.text }]}>Welcome back</Text>
        <Text style={[styles.subtitle, { color: theme.muted }]}>
          Sign in to continue to Pinglet
        </Text>
      </View>

      <View style={styles.form}>
        <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <TextInput
            style={[styles.input, { color: theme.text }]}
            placeholder="Email or username"
            value={identifier}
            onChangeText={setIdentifier}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            placeholderTextColor={theme.muted}
          />
        </View>
        <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <TextInput
            style={[styles.input, { color: theme.text }]}
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholderTextColor={theme.muted}
          />
        </View>

        <TouchableOpacity
          style={[styles.button, { backgroundColor: theme.accent, opacity: submitting ? 0.6 : 1 }]}
          onPress={handleLogin}
          disabled={submitting}
          activeOpacity={0.85}
        >
          <Text style={[styles.buttonText, { color: theme.white }]}>
            {submitting ? "Signing in…" : "Sign in"}
          </Text>
        </TouchableOpacity>

        <View style={styles.footerRow}>
          <Text style={[styles.footerText, { color: theme.muted }]}>
            I don&apos;t have an account
          </Text>
          <TouchableOpacity onPress={() => router.push("/create-account")}>
            <Text style={[styles.linkText, { color: theme.accent }]}>Sign up</Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.footnote, { color: theme.muted }]}>
          By continuing you agree to Pinglet&apos;s Terms and Privacy Policy.
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 40,
  },
  top: {
    alignItems: "center",
    marginTop: 24,
    gap: 8,
  },
  logo: {
    width: 72,
    height: 72,
    marginBottom: 12,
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
    borderRadius: 50,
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
    borderRadius: 50,
    alignItems: "center",
    marginTop: 4,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "600",
    fontFamily: "OutfitSemiBold",
  },
  footerRow: {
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