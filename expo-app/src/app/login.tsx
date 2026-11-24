import {
  Text,
  View,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { useState } from "react";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import EyeIcon from "@hugeicons/core-free-icons/EyeIcon";
import EyeOffIcon from "@hugeicons/core-free-icons/EyeOffIcon";
import GoogleIcon from "@hugeicons/core-free-icons/GoogleIcon";
import Facebook01Icon from "@hugeicons/core-free-icons/Facebook01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { router } from "expo-router";

const GOOGLE_BLUE = "#4285F4";
const FACEBOOK_BLUE = "#1877F2";

export default function Login() {
  const { theme } = useTheme();
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const isDark = theme.name === "dark";

  const palette = {
    gradient: isDark
      ? ([theme.background, theme.background] as const)
      : ([theme.accentLight, theme.background, theme.background] as const),
    heading: theme.text,
    subtitle: theme.muted,
    fieldBg: theme.surface,
    fieldBorder: theme.border,
    fieldText: theme.text,
    placeholder: theme.muted,
    mutedText: theme.muted,
    line: theme.border,
    orText: theme.muted,
    checkboxBorder: theme.border,
    cardShadow: "#0F172A",
    logo: theme.accent,
  };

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

  const comingSoon = (provider: string) =>
    Alert.alert(
      `${provider} sign-in`,
      `${provider} sign-in isn't available yet. Please use your email and password.`
    );

  return (
    <View style={styles.root}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <LinearGradient
        colors={palette.gradient}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
      />

      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.logoWrap}>
              <Image
                source={require("@/assets/images/Pinglet.png")}
                style={[styles.logo, { tintColor: palette.logo }]}
                contentFit="contain"
              />
            </View>

            <Text style={[styles.heading, { color: palette.heading }]}>
              Sign in to your{"\n"}Account
            </Text>
            <Text style={[styles.subtitle, { color: palette.subtitle }]}>
              Enter your email and password to log in
            </Text>

            <View
              style={[
                styles.field,
                { backgroundColor: palette.fieldBg, borderColor: palette.fieldBorder },
              ]}
            >
              <TextInput
                style={[styles.input, { color: palette.fieldText }]}
                placeholder="Email or username"
                placeholderTextColor={palette.placeholder}
                value={identifier}
                onChangeText={setIdentifier}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                returnKeyType="next"
              />
            </View>

            <View
              style={[
                styles.field,
                styles.passwordField,
                { backgroundColor: palette.fieldBg, borderColor: palette.fieldBorder },
              ]}
            >
              <TextInput
                style={[styles.input, styles.passwordInput, { color: palette.fieldText }]}
                placeholder="Password"
                placeholderTextColor={palette.placeholder}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete="password"
                returnKeyType="go"
                onSubmitEditing={handleLogin}
              />
              <TouchableOpacity
                style={styles.eyeButton}
                onPress={() => setShowPassword((v) => !v)}
                accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <HugeiconsIcon
                  icon={showPassword ? EyeIcon : EyeOffIcon}
                  size={20}
                  color={palette.placeholder}
                  strokeWidth={2}
                />
              </TouchableOpacity>
            </View>

            <View style={styles.optionsRow}>
              <TouchableOpacity
                style={styles.rememberRow}
                onPress={() => setRememberMe((v) => !v)}
                activeOpacity={0.7}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: rememberMe }}
              >
                <View
                  style={[
                    styles.checkbox,
                    {
                      borderColor: rememberMe ? theme.accent : palette.checkboxBorder,
                      backgroundColor: rememberMe ? theme.accent : "transparent",
                    },
                  ]}
                >
                  {rememberMe && (
                    <HugeiconsIcon icon={Tick02Icon} size={12} color="#FFFFFF" strokeWidth={3} />
                  )}
                </View>
                <Text style={[styles.rememberText, { color: palette.mutedText }]}>
                  Remember me
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() =>
                  Alert.alert(
                    "Forgot password",
                    "Password reset isn't available yet. Please contact support."
                  )
                }
                accessibilityLabel="Forgot password"
              >
                <Text style={[styles.link, { color: theme.accent }]}>Forgot Password ?</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.primaryButton, { backgroundColor: theme.accent, opacity: submitting ? 0.7 : 1 }]}
              onPress={handleLogin}
              disabled={submitting}
              activeOpacity={0.9}
            >
              <Text style={styles.primaryButtonText}>
                {submitting ? "Logging in…" : "Log In"}
              </Text>
            </TouchableOpacity>

            <View style={styles.divider}>
              <View style={[styles.dividerLine, { backgroundColor: palette.line }]} />
              <Text style={[styles.dividerText, { color: palette.orText }]}>Or</Text>
              <View style={[styles.dividerLine, { backgroundColor: palette.line }]} />
            </View>

            <TouchableOpacity
              style={[
                styles.socialButton,
                {
                  backgroundColor: palette.fieldBg,
                  borderColor: palette.fieldBorder,
                  shadowColor: palette.cardShadow,
                },
              ]}
              onPress={() => comingSoon("Google")}
              activeOpacity={0.85}
            >
              <HugeiconsIcon icon={GoogleIcon} size={20} color={GOOGLE_BLUE} strokeWidth={2} />
              <Text style={[styles.socialText, { color: palette.fieldText }]}>
                Continue with Google
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.socialButton,
                {
                  backgroundColor: palette.fieldBg,
                  borderColor: palette.fieldBorder,
                  shadowColor: palette.cardShadow,
                },
              ]}
              onPress={() => comingSoon("Facebook")}
              activeOpacity={0.85}
            >
              <HugeiconsIcon icon={Facebook01Icon} size={20} color={FACEBOOK_BLUE} strokeWidth={2} />
              <Text style={[styles.socialText, { color: palette.fieldText }]}>
                Continue with Facebook
              </Text>
            </TouchableOpacity>

            <View style={styles.footer}>
              <Text style={[styles.footerText, { color: palette.subtitle }]}>
                Don&apos;t have an account?
              </Text>
              <TouchableOpacity onPress={() => router.push("/create-account")}>
                <Text style={[styles.link, { color: theme.accent }]}>Sign Up</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.footnote, { color: palette.placeholder }]}>
              By continuing you agree to Pinglet&apos;s Terms and Privacy Policy.
            </Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 16,
  },
  logoWrap: {
    alignItems: "center",
    marginTop: 12,
    marginBottom: 34,
  },
  logo: {
    width: 56,
    height: 56,
  },
  heading: {
    fontSize: 32,
    lineHeight: 40,
    fontFamily: "OutfitBold",
    fontWeight: "700",
    letterSpacing: -0.8,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: "Outfit",
    marginTop: 10,
    marginBottom: 24,
  },
  field: {
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    justifyContent: "center",
    marginBottom: 12,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  passwordField: {
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Outfit",
    paddingVertical: 0,
  },
  passwordInput: {
    paddingRight: 8,
  },
  eyeButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  optionsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
    marginBottom: 22,
  },
  rememberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  rememberText: {
    fontSize: 14,
    fontFamily: "Outfit",
  },
  link: {
    fontSize: 14,
    fontFamily: "OutfitSemiBold",
    fontWeight: "600",
  },
  primaryButton: {
    height: 56,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    fontSize: 16,
    fontFamily: "OutfitSemiBold",
    fontWeight: "600",
    color: "#FFFFFF",
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginVertical: 24,
  },
  dividerLine: { flex: 1, height: StyleSheet.hairlineWidth },
  dividerText: {
    fontSize: 13,
    fontFamily: "Outfit",
  },
  socialButton: {
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginBottom: 10,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  socialText: {
    fontSize: 15,
    fontFamily: "OutfitSemiBold",
    fontWeight: "600",
  },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: "auto",
    paddingTop: 32,
  },
  footerText: {
    fontSize: 14,
    fontFamily: "Outfit",
  },
  footnote: {
    fontSize: 11,
    lineHeight: 16,
    fontFamily: "Outfit",
    textAlign: "center",
    marginTop: 10,
    paddingHorizontal: 12,
  },
});
