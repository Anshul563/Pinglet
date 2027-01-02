import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { HugeiconsIcon } from "@hugeicons/react-native";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import Key01Icon from "@hugeicons/core-free-icons/Key01Icon";
import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
import { useAuth } from "@/context/AuthContext";
import { AuthApiError } from "@/stores/authStore";
import { postAuthRoute } from "@/lib/shareIntent";
import { resendVerificationEmail } from "@/lib/auth";
import { withAlpha } from "@/lib/chatThemes";
import {
  AuthScreen,
  authFieldIconBackground,
  useAuthAppearance,
} from "@/components/auth/AuthScreen";

type FocusedField = "email" | "code" | null;

export default function VerifyEmail() {
  const { theme, isDark, mutedText, placeholderText, palette } =
    useAuthAppearance();
  const { verifyEmail } = useAuth();
  const params = useLocalSearchParams<{ email?: string | string[] }>();
  const paramEmail = Array.isArray(params.email) ? params.email[0] : params.email;

  const [email, setEmail] = useState(paramEmail ?? "");
  const [code, setCode] = useState("");
  const [focusedField, setFocusedField] = useState<FocusedField>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => {
      setCooldown((value) => Math.max(0, value - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/login");
  };

  const handleVerify = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      setNotice(null);
      setErrorMessage("Enter the email address you signed up with.");
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setNotice(null);
      setErrorMessage("Enter the 6-digit code from your email.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      await verifyEmail(normalizedEmail, code);
      setNotice("Email verified. Welcome to Pinglet!");
      router.replace(postAuthRoute());
    } catch (error) {
      if (error instanceof AuthApiError) {
        if (error.statusCode === 409) {
          setErrorMessage("This email is already verified. You can sign in.");
        } else {
          setErrorMessage(error.message);
        }
        if (
          error.code === "EXPIRED" ||
          error.code === "TOO_MANY_ATTEMPTS" ||
          error.code === "INVALID"
        ) {
          setCode("");
        }
      } else {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Could not verify your email. Please try again."
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      setNotice(null);
      setErrorMessage("Enter the email address you signed up with.");
      return;
    }
    if (resending || cooldown > 0) return;

    setResending(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const result = await resendVerificationEmail(normalizedEmail);
      if (result.ok) {
        setNotice("A new verification code has been sent to your email.");
        setCooldown(60);
      } else {
        if (result.statusCode === 429) {
          setCooldown(60);
        }
        setErrorMessage(result.message);
      }
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthScreen
      eyebrow="Verify email"
      heading={"Check your\ninbox"}
      subtitle="We sent a 6-digit verification code to your email. Enter it below to finish creating your account."
      onBack={handleBack}
      footer={
        <View style={styles.footer}>
          <Text style={[styles.footerText, { color: mutedText }]}>
            Already verified?
          </Text>
          <TouchableOpacity
            onPress={() => router.replace("/login")}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Go to sign in"
            hitSlop={8}
          >
            <Text style={[styles.link, { color: theme.accent }]}>
              Sign in
            </Text>
          </TouchableOpacity>
        </View>
      }
      footnote="If you don't see the email, check your spam or junk folder."
    >
      {errorMessage ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.banner,
            {
              backgroundColor: withAlpha(theme.profile.danger, 0.12),
              borderColor: withAlpha(theme.profile.danger, 0.3),
            },
          ]}
        >
          <Text style={[styles.bannerText, { color: theme.profile.danger }]}>
            {errorMessage}
          </Text>
        </View>
      ) : null}

      {notice ? (
        <View
          style={[
            styles.banner,
            {
              backgroundColor: withAlpha("#16A34A", isDark ? 0.18 : 0.1),
              borderColor: withAlpha("#16A34A", 0.35),
            },
          ]}
        >
          <Text
            style={[
              styles.bannerText,
              { color: isDark ? "#4ADE80" : "#15803D" },
            ]}
          >
            {notice}
          </Text>
        </View>
      ) : null}

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: theme.text }]}>
          Email address
        </Text>
        <View
          style={[
            styles.field,
            {
              backgroundColor: palette.field,
              borderColor:
                focusedField === "email"
                  ? withAlpha(theme.accent, 0.72)
                  : palette.fieldBorder,
            },
          ]}
        >
          <View
            style={[
              styles.fieldIcon,
              {
                backgroundColor: authFieldIconBackground(
                  theme.accent,
                  isDark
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
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            returnKeyType="next"
            onFocus={() => setFocusedField("email")}
            onBlur={() => setFocusedField(null)}
            accessibilityLabel="Email address"
          />
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: theme.text }]}>
          Verification code
        </Text>
        <View
          style={[
            styles.field,
            styles.codeField,
            {
              backgroundColor: palette.field,
              borderColor:
                focusedField === "code"
                  ? withAlpha(theme.accent, 0.72)
                  : palette.fieldBorder,
            },
          ]}
        >
          <View
            style={[
              styles.fieldIcon,
              styles.codeIcon,
              {
                backgroundColor: authFieldIconBackground(
                  theme.accent,
                  isDark
                ),
              },
            ]}
          >
            <HugeiconsIcon
              icon={Key01Icon}
              size={17}
              color={theme.accent}
              strokeWidth={2.2}
            />
          </View>
          <TextInput
            style={[styles.codeInput, { color: theme.text }]}
            placeholder="000000"
            placeholderTextColor={withAlpha(placeholderText, 0.55)}
            value={code}
            onChangeText={(value) =>
              setCode(value.replace(/\D/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={6}
            returnKeyType="done"
            onSubmitEditing={handleVerify}
            onFocus={() => setFocusedField("code")}
            onBlur={() => setFocusedField(null)}
            accessibilityLabel="6-digit verification code"
          />
        </View>
      </View>

      <TouchableOpacity
        style={[
          styles.primaryButton,
          {
            backgroundColor: theme.accent,
            shadowColor: theme.accent,
            opacity: submitting ? 0.82 : 1,
          },
        ]}
        onPress={handleVerify}
        disabled={submitting}
        activeOpacity={0.9}
        accessibilityRole="button"
        accessibilityLabel="Verify email"
        accessibilityState={{ disabled: submitting, busy: submitting }}
      >
        {submitting && <ActivityIndicator size="small" color="#FFFFFF" />}
        <Text style={styles.primaryButtonText}>
          {submitting ? "Verifying…" : "Verify Email"}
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

      <View style={styles.resendRow}>
        <Text style={[styles.resendText, { color: mutedText }]}>
          Didn&apos;t get the code?
        </Text>
        <TouchableOpacity
          onPress={handleResend}
          disabled={resending || cooldown > 0}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Resend verification code"
          hitSlop={8}
        >
          <Text
            style={[
              styles.resendLink,
              {
                color:
                  cooldown > 0 || resending
                    ? withAlpha(theme.accent, 0.5)
                    : theme.accent,
              },
            ]}
          >
            {resending
              ? "Sending…"
              : cooldown > 0
                ? `Resend in ${cooldown}s`
                : "Resend code"}
          </Text>
        </TouchableOpacity>
      </View>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  bannerText: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: "OutfitMedium",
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
  codeField: {
    paddingHorizontal: 4,
  },
  fieldIcon: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  codeIcon: {
    marginLeft: 6,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Outfit",
    paddingVertical: 0,
  },
  codeInput: {
    flex: 1,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: 8,
    fontFamily: "OutfitSemiBold",
    textAlign: "center",
    paddingVertical: 0,
  },
  primaryButton: {
    height: 56,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: 2,
    shadowOpacity: 0.32,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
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
  resendRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 16,
  },
  resendText: {
    fontSize: 13,
    fontFamily: "Outfit",
  },
  resendLink: {
    fontSize: 13,
    fontFamily: "OutfitSemiBold",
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
  link: {
    fontSize: 14,
    fontFamily: "OutfitSemiBold",
  },
});
