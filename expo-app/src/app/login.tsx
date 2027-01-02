import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
  type TextInputInstance,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import EyeIcon from "@hugeicons/core-free-icons/EyeIcon";
import EyeOffIcon from "@hugeicons/core-free-icons/EyeOffIcon";
import LockKeyIcon from "@hugeicons/core-free-icons/LockKeyIcon";
import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { router } from "expo-router";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { AuthApiError } from "@/stores/authStore";
import { postAuthRoute } from "@/lib/shareIntent";
import { withAlpha } from "@/lib/chatThemes";

type FocusedField = "identifier" | "password" | null;

export default function Login() {
  const { theme } = useTheme();
  const { login } = useAuth();
  const { height } = useWindowDimensions();
  const passwordRef = useRef<TextInputInstance>(null);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [focusedField, setFocusedField] = useState<FocusedField>(null);

  const isDark = theme.name === "dark";
  const compact = height < 720;
  const mutedText = isDark ? "#B8B3C5" : theme.muted;
  const placeholderText = isDark ? "rgba(184, 179, 197, 0.58)" : theme.muted;

  const palette = {
    gradient: isDark
      ? (["#07030D", "#150A28", "#09040F"] as const)
      : (["#F7F2FF", "#F6F6FA", "#FFFFFF"] as const),
    card: isDark ? "rgba(24, 19, 35, 0.92)" : "#FFFFFF",
    field: isDark ? "rgba(255, 255, 255, 0.045)" : "#F8F7FC",
    fieldBorder: isDark
      ? "rgba(255, 255, 255, 0.1)"
      : "rgba(27, 16, 48, 0.1)",
    fieldShadow: isDark ? "#000000" : "#1C1230",
  };

  const handleLogin = async () => {
    if (!identifier.trim() || !password) {
      Alert.alert("Missing fields", "Please enter your email and password.");
      return;
    }
    setSubmitting(true);
    try {
      await login(identifier.trim(), password);
      router.replace(postAuthRoute());
    } catch (error) {
      if (error instanceof AuthApiError && error.code === "EMAIL_NOT_VERIFIED") {
        const trimmed = identifier.trim();
        const email = trimmed.includes("@") ? trimmed.toLowerCase() : "";
        router.push({
          pathname: "/verify-email",
          params: email ? { email } : {},
        });
        return;
      }
      Alert.alert("Sign in failed", (error as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = () => {
    router.push("/forgot-password");
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/welcome");
  };

  return (
    <View style={styles.root}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <LinearGradient
        colors={palette.gradient}
        locations={[0, 0.48, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Soft brand glows behind the content. */}
      <View
        pointerEvents="none"
        style={[
          styles.orb,
          styles.orbTop,
          {
            backgroundColor: isDark
              ? "rgba(168, 40, 245, 0.28)"
              : "rgba(168, 40, 245, 0.13)",
          },
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.orb,
          styles.orbBottom,
          {
            backgroundColor: isDark
              ? "rgba(79, 124, 255, 0.18)"
              : "rgba(79, 124, 255, 0.1)",
          },
        ]}
      />

      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View
              style={[
                styles.logoBadge,
                {
                  backgroundColor: isDark
                    ? "rgba(255, 255, 255, 0.08)"
                    : "#FFFFFF",
                  borderColor: theme.border,
                },
              ]}
            >
              <Image
                source={require("@/assets/images/Pinglet.png")}
                style={styles.logo}
                tintColor={theme.accent}
                contentFit="contain"
              />
            </View>
            <Text style={[styles.brandName, { color: theme.text }]}>
              Pinglet
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.backButton,
              {
                backgroundColor: isDark
                  ? "rgba(255, 255, 255, 0.06)"
                  : "rgba(255, 255, 255, 0.78)",
                borderColor: theme.border,
              },
            ]}
            onPress={handleBack}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <HugeiconsIcon
              icon={ArrowLeft01Icon}
              size={14}
              color={mutedText}
              strokeWidth={2.4}
            />
            <Text style={[styles.backText, { color: mutedText }]}>Back</Text>
          </TouchableOpacity>
        </View>

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            contentContainerStyle={[
              styles.content,
              compact && styles.contentCompact,
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <View style={styles.main}>
              <View
                style={[
                  styles.intro,
                  compact && styles.introCompact,
                ]}
              >
                <View style={styles.eyebrowRow}>
                  <View
                    style={[styles.eyebrowDot, { backgroundColor: theme.accent }]}
                  />
                  <Text style={[styles.eyebrow, { color: theme.accent }]}>
                    Welcome back
                  </Text>
                </View>
                <Text
                  style={[
                    styles.heading,
                    compact && styles.headingCompact,
                    { color: theme.text },
                  ]}
                >
                  Sign in to your{"\n"}account
                </Text>
                <Text
                  style={[
                    styles.subtitle,
                    compact && styles.subtitleCompact,
                    { color: mutedText },
                  ]}
                >
                  Pick up right where you left off and jump back into your
                  conversations.
                </Text>
              </View>

              <View
                style={[
                  styles.card,
                  compact && styles.cardCompact,
                  {
                    backgroundColor: palette.card,
                    borderColor: theme.border,
                    shadowColor: palette.fieldShadow,
                    shadowOpacity: isDark ? 0.35 : 0.08,
                  },
                ]}
              >
                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: theme.text }]}>
                    Email or username
                  </Text>
                  <View
                    style={[
                      styles.field,
                      compact && styles.fieldCompact,
                      {
                        backgroundColor: palette.field,
                        borderColor:
                          focusedField === "identifier"
                            ? withAlpha(theme.accent, 0.72)
                            : palette.fieldBorder,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.fieldIcon,
                        {
                          backgroundColor: withAlpha(
                            theme.accent,
                            isDark ? 0.18 : 0.1
                          ),
                        },
                      ]}
                    >
                      <HugeiconsIcon
                        icon={Mail01Icon}
                        size={17}
                        color={theme.accent}
                        strokeWidth={2.2}
                      />
                    </View>
                    <TextInput
                      style={[styles.input, { color: theme.text }]}
                      placeholder="you@example.com"
                      placeholderTextColor={placeholderText}
                      value={identifier}
                      onChangeText={setIdentifier}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="email"
                      returnKeyType="next"
                      onSubmitEditing={() => passwordRef.current?.focus()}
                      onFocus={() => setFocusedField("identifier")}
                      onBlur={() => setFocusedField(null)}
                      accessibilityLabel="Email or username"
                    />
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: theme.text }]}>
                    Password
                  </Text>
                  <View
                    style={[
                      styles.field,
                      compact && styles.fieldCompact,
                      {
                        backgroundColor: palette.field,
                        borderColor:
                          focusedField === "password"
                            ? withAlpha(theme.accent, 0.72)
                            : palette.fieldBorder,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.fieldIcon,
                        {
                          backgroundColor: withAlpha(
                            theme.accent,
                            isDark ? 0.18 : 0.1
                          ),
                        },
                      ]}
                    >
                      <HugeiconsIcon
                        icon={LockKeyIcon}
                        size={17}
                        color={theme.accent}
                        strokeWidth={2.2}
                      />
                    </View>
                    <TextInput
                      ref={passwordRef}
                      style={[styles.input, { color: theme.text }]}
                      placeholder="Enter your password"
                      placeholderTextColor={placeholderText}
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoComplete="password"
                      returnKeyType="go"
                      onSubmitEditing={handleLogin}
                      onFocus={() => setFocusedField("password")}
                      onBlur={() => setFocusedField(null)}
                      accessibilityLabel="Password"
                    />
                    <TouchableOpacity
                      style={styles.eyeButton}
                      onPress={() => setShowPassword((v) => !v)}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel={
                        showPassword ? "Hide password" : "Show password"
                      }
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <HugeiconsIcon
                        icon={showPassword ? EyeIcon : EyeOffIcon}
                        size={19}
                        color={mutedText}
                        strokeWidth={2}
                      />
                    </TouchableOpacity>
                  </View>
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
                          borderColor: rememberMe
                            ? theme.accent
                            : palette.fieldBorder,
                          backgroundColor: rememberMe
                            ? theme.accent
                            : "transparent",
                        },
                      ]}
                    >
                      {rememberMe && (
                        <HugeiconsIcon
                          icon={Tick02Icon}
                          size={12}
                          color="#FFFFFF"
                          strokeWidth={3}
                        />
                      )}
                    </View>
                    <Text
                      style={[
                        styles.rememberText,
                        compact && styles.optionTextCompact,
                        { color: mutedText },
                      ]}
                    >
                      Remember me
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleForgotPassword}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel="Forgot password"
                    hitSlop={8}
                  >
                    <Text
                      style={[
                        styles.link,
                        compact && styles.optionTextCompact,
                        { color: theme.accent },
                      ]}
                    >
                      Forgot password?
                    </Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={[
                    styles.primaryButton,
                    compact && styles.primaryButtonCompact,
                    {
                      backgroundColor: theme.accent,
                      shadowColor: theme.accent,
                      opacity: submitting ? 0.82 : 1,
                    },
                  ]}
                  onPress={handleLogin}
                  disabled={submitting}
                  activeOpacity={0.9}
                  accessibilityRole="button"
                  accessibilityLabel="Log in"
                  accessibilityState={{ disabled: submitting, busy: submitting }}
                >
                  {submitting && (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  )}
                  <Text style={styles.primaryButtonText}>
                    {submitting ? "Logging in…" : "Log In"}
                  </Text>
                  {!submitting && (
                    <View style={styles.primaryIcon}>
                      <HugeiconsIcon
                        icon={ArrowRight01Icon}
                        size={16}
                        color="#FFFFFF"
                        strokeWidth={2.6}
                      />
                    </View>
                  )}
                </TouchableOpacity>
              </View>

              <View style={styles.footer}>
                <Text
                  style={[styles.footerText, { color: mutedText }]}
                >
                  Don&apos;t have an account?
                </Text>
                <TouchableOpacity
                  onPress={() => router.push("/create-account")}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Create an account"
                  hitSlop={8}
                >
                  <Text style={[styles.link, { color: theme.accent }]}>
                    Sign Up
                  </Text>
                </TouchableOpacity>
              </View>

              <Text
                style={[
                  styles.footnote,
                  {
                    color: isDark
                      ? "rgba(184, 179, 197, 0.68)"
                      : mutedText,
                  },
                ]}
              >
                By continuing you agree to Pinglet&apos;s Terms and Privacy
                Policy.
              </Text>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: "hidden",
  },
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  orb: {
    position: "absolute",
    borderRadius: 999,
  },
  orbTop: {
    width: 340,
    height: 340,
    top: -150,
    right: -130,
  },
  orbBottom: {
    width: 300,
    height: 300,
    bottom: -120,
    left: -140,
  },
  header: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 6,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logoBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  logo: {
    width: 42,
    height: 42,
  },
  brandName: {
    fontSize: 20,
    fontFamily: "OutfitBold",
    letterSpacing: -0.3,
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  backText: {
    fontSize: 13,
    fontFamily: "OutfitSemiBold",
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 18,
  },
  contentCompact: {
    justifyContent: "flex-start",
    paddingTop: 8,
    paddingBottom: 14,
  },
  main: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  intro: {
    marginBottom: 22,
  },
  introCompact: {
    marginBottom: 14,
  },
  eyebrowRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 10,
  },
  eyebrowDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  eyebrow: {
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    fontFamily: "OutfitSemiBold",
  },
  heading: {
    fontSize: 32,
    lineHeight: 38,
    fontFamily: "OutfitBold",
    letterSpacing: -0.8,
  },
  headingCompact: {
    fontSize: 28,
    lineHeight: 33,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: "Outfit",
    marginTop: 10,
    maxWidth: 340,
  },
  subtitleCompact: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 16 },
    elevation: 8,
  },
  cardCompact: {
    borderRadius: 20,
    padding: 16,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: "OutfitSemiBold",
    marginBottom: 7,
  },
  field: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    borderWidth: 1.5,
    paddingHorizontal: 10,
  },
  fieldCompact: {
    height: 52,
    borderRadius: 14,
  },
  fieldIcon: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Outfit",
    paddingVertical: 0,
  },
  eyeButton: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  optionsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 2,
    marginBottom: 20,
  },
  rememberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  checkbox: {
    width: 19,
    height: 19,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  rememberText: {
    fontSize: 14,
    fontFamily: "Outfit",
  },
  optionTextCompact: {
    fontSize: 13,
  },
  link: {
    fontSize: 14,
    fontFamily: "OutfitSemiBold",
  },
  primaryButton: {
    height: 56,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    shadowOpacity: 0.32,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  primaryButtonCompact: {
    height: 52,
    borderRadius: 16,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontFamily: "OutfitSemiBold",
    letterSpacing: 0.2,
  },
  primaryIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 22,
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
    marginTop: 12,
    paddingHorizontal: 12,
  },
});
