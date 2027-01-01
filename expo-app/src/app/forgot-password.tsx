import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type TextInputInstance,
} from "react-native";
import { router } from "expo-router";
import { HugeiconsIcon } from "@hugeicons/react-native";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import EyeIcon from "@hugeicons/core-free-icons/EyeIcon";
import EyeOffIcon from "@hugeicons/core-free-icons/EyeOffIcon";
import Key01Icon from "@hugeicons/core-free-icons/Key01Icon";
import LockKeyIcon from "@hugeicons/core-free-icons/LockKeyIcon";
import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
import { requestPasswordReset, resetPassword } from "@/lib/auth";
import { withAlpha } from "@/lib/chatThemes";
import {
  AuthScreen,
  authFieldIconBackground,
  useAuthAppearance,
} from "@/components/auth/AuthScreen";

type Step = "request" | "reset";
type FocusedField =
  | "email"
  | "code"
  | "newPassword"
  | "confirmPassword"
  | null;

export default function ForgotPassword() {
  const { theme, isDark, mutedText, placeholderText, palette } =
    useAuthAppearance();
  const newPasswordRef = useRef<TextInputInstance>(null);
  const confirmPasswordRef = useRef<TextInputInstance>(null);

  const [step, setStep] = useState<Step>("request");
  const [email, setEmail] = useState("");
  const [requestedEmail, setRequestedEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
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

  const resetMessages = () => {
    setErrorMessage(null);
    setNotice(null);
  };

  const goToRequestStep = () => {
    setStep("request");
    setCode("");
    setNewPassword("");
    setConfirmPassword("");
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    resetMessages();
  };

  const handleBack = () => {
    if (step === "reset") {
      goToRequestStep();
      return;
    }
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/login");
  };

  const handleRequestReset = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      resetMessages();
      setErrorMessage("Enter a valid email address.");
      return;
    }

    setSubmitting(true);
    resetMessages();
    try {
      const result = await requestPasswordReset(normalizedEmail);
      if (!result.ok) {
        if (result.statusCode === 429) {
          setCooldown(60);
        }
        setErrorMessage(result.message);
        return;
      }
      setRequestedEmail(normalizedEmail);
      setEmail(normalizedEmail);
      setCode("");
      setNewPassword("");
      setConfirmPassword("");
      setStep("reset");
      setCooldown(60);
      setNotice(
        "If an account exists for this email, we've sent a 6-digit reset code."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (resending || cooldown > 0 || !requestedEmail) return;
    setResending(true);
    resetMessages();
    try {
      const result = await requestPasswordReset(requestedEmail);
      if (result.ok) {
        setNotice(
          "If an account exists for this email, we've sent a new reset code."
        );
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

  const handleResetPassword = async () => {
    if (!/^\d{6}$/.test(code)) {
      resetMessages();
      setErrorMessage("Enter the 6-digit code from your email.");
      return;
    }
    if (newPassword.length < 8) {
      resetMessages();
      setErrorMessage("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      resetMessages();
      setErrorMessage("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    resetMessages();
    try {
      const result = await resetPassword(
        requestedEmail,
        code,
        newPassword
      );
      if (!result.ok) {
        if (
          result.code === "INVALID" ||
          result.code === "EXPIRED" ||
          result.code === "TOO_MANY_ATTEMPTS"
        ) {
          setCode("");
        }
        setErrorMessage(result.message);
        return;
      }
      Alert.alert(
        "Password updated",
        "You can now sign in with your new password.",
        [
          {
            text: "Sign in",
            onPress: () => router.replace("/login"),
          },
        ]
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isResetStep = step === "reset";
  const bannerColor = theme.accent;

  return (
    <AuthScreen
      eyebrow={isResetStep ? "Reset code" : "Reset password"}
      heading={
        isResetStep ? "Choose a\nnew password" : "Forgot your\npassword?"
      }
      subtitle={
        isResetStep
          ? `Enter the 6-digit code sent to ${requestedEmail} and choose a new password.`
          : "Enter your email and we'll send you a 6-digit code to choose a new password."
      }
      onBack={handleBack}
      footer={
        <View style={styles.footer}>
          <Text style={[styles.footerText, { color: mutedText }]}>
            {isResetStep ? "Remembered it?" : "Remember your password?"}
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
      footnote="Codes expire after 10 minutes and can only be used once."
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
              backgroundColor: withAlpha(
                bannerColor,
                isDark ? 0.16 : 0.08
              ),
              borderColor: withAlpha(bannerColor, 0.3),
            },
          ]}
        >
          <Text style={[styles.bannerText, { color: theme.text }]}>
            {notice}
          </Text>
        </View>
      ) : null}

      {!isResetStep ? (
        <>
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
                returnKeyType="send"
                onSubmitEditing={handleRequestReset}
                onFocus={() => setFocusedField("email")}
                onBlur={() => setFocusedField(null)}
                accessibilityLabel="Email address"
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
            onPress={handleRequestReset}
            disabled={submitting}
            activeOpacity={0.9}
            accessibilityRole="button"
            accessibilityLabel="Send reset code"
            accessibilityState={{ disabled: submitting, busy: submitting }}
          >
            {submitting && (
              <ActivityIndicator size="small" color="#FFFFFF" />
            )}
            <Text style={styles.primaryButtonText}>
              {submitting ? "Sending code…" : "Send Reset Code"}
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
        </>
      ) : (
        <>
          <View style={styles.sentToRow}>
            <Text style={[styles.sentToText, { color: mutedText }]}>
              Code sent to{" "}
              <Text style={[styles.sentToEmail, { color: theme.text }]}>
                {requestedEmail}
              </Text>
            </Text>
            <TouchableOpacity
              onPress={goToRequestStep}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Use a different email address"
              hitSlop={8}
            >
              <Text style={[styles.changeLink, { color: theme.accent }]}>
                Change
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: theme.text }]}>
              Reset code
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
                returnKeyType="next"
                onSubmitEditing={() => newPasswordRef.current?.focus()}
                onFocus={() => setFocusedField("code")}
                onBlur={() => setFocusedField(null)}
                accessibilityLabel="6-digit reset code"
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: theme.text }]}>
              New password
            </Text>
            <View
              style={[
                styles.field,
                {
                  backgroundColor: palette.field,
                  borderColor:
                    focusedField === "newPassword"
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
                  icon={LockKeyIcon}
                  size={17}
                  color={theme.accent}
                  strokeWidth={2.2}
                />
              </View>
              <TextInput
                ref={newPasswordRef}
                style={[styles.input, { color: theme.text }]}
                placeholder="At least 8 characters"
                placeholderTextColor={placeholderText}
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry={!showNewPassword}
                autoCapitalize="none"
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="next"
                onSubmitEditing={() => confirmPasswordRef.current?.focus()}
                onFocus={() => setFocusedField("newPassword")}
                onBlur={() => setFocusedField(null)}
                accessibilityLabel="New password"
              />
              <TouchableOpacity
                style={styles.eyeButton}
                onPress={() => setShowNewPassword((value) => !value)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={
                  showNewPassword ? "Hide new password" : "Show new password"
                }
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <HugeiconsIcon
                  icon={showNewPassword ? EyeIcon : EyeOffIcon}
                  size={19}
                  color={mutedText}
                  strokeWidth={2}
                />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: theme.text }]}>
              Confirm new password
            </Text>
            <View
              style={[
                styles.field,
                {
                  backgroundColor: palette.field,
                  borderColor:
                    focusedField === "confirmPassword"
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
                  icon={LockKeyIcon}
                  size={17}
                  color={theme.accent}
                  strokeWidth={2.2}
                />
              </View>
              <TextInput
                ref={confirmPasswordRef}
                style={[styles.input, { color: theme.text }]}
                placeholder="Re-enter your password"
                placeholderTextColor={placeholderText}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showConfirmPassword}
                autoCapitalize="none"
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="done"
                onSubmitEditing={handleResetPassword}
                onFocus={() => setFocusedField("confirmPassword")}
                onBlur={() => setFocusedField(null)}
                accessibilityLabel="Confirm new password"
              />
              <TouchableOpacity
                style={styles.eyeButton}
                onPress={() =>
                  setShowConfirmPassword((value) => !value)
                }
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={
                  showConfirmPassword
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <HugeiconsIcon
                  icon={showConfirmPassword ? EyeIcon : EyeOffIcon}
                  size={19}
                  color={mutedText}
                  strokeWidth={2}
                />
              </TouchableOpacity>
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
            onPress={handleResetPassword}
            disabled={submitting}
            activeOpacity={0.9}
            accessibilityRole="button"
            accessibilityLabel="Reset password"
            accessibilityState={{ disabled: submitting, busy: submitting }}
          >
            {submitting && (
              <ActivityIndicator size="small" color="#FFFFFF" />
            )}
            <Text style={styles.primaryButtonText}>
              {submitting ? "Updating password…" : "Reset Password"}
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
              accessibilityLabel="Resend reset code"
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
        </>
      )}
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
  eyeButton: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  sentToRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 14,
  },
  sentToText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: "Outfit",
  },
  sentToEmail: {
    fontFamily: "OutfitSemiBold",
  },
  changeLink: {
    fontSize: 13,
    fontFamily: "OutfitSemiBold",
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
