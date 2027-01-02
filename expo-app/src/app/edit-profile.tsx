import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
  type AlertButton,
  type TextInputProps,
} from "react-native";
import { router, useNavigation } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import Camera01Icon from "@hugeicons/core-free-icons/Camera01Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import * as Haptics from "expo-haptics";
import { Avatar } from "@/components/Avatar";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { removeAvatar, uploadAvatar } from "@/lib/avatars";
import {
  USERNAME_HINT,
  checkUsernameAvailability,
  normalizeUsername,
  validateUsername,
} from "@/lib/username";

type FieldErrors = Partial<
  Record<"firstName" | "lastName" | "age" | "username" | "bio", string>
>;

type UsernameStatus =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "available" }
  | { state: "invalid" | "taken" | "error"; message: string };

type HelperTone = "muted" | "success" | "danger";

function FormSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const { theme } = useTheme();
  const palette = theme.profile;
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: palette.muted }]}>
        {title}
      </Text>
      <View
        style={[
          styles.card,
          { backgroundColor: palette.card, borderColor: palette.cardBorder },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  helper,
  helperTone = "muted",
  prefix,
  right,
  multiline = false,
  maxLength,
  keyboardType,
  autoCapitalize = "sentences",
  autoCorrect = true,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  error?: string | null;
  helper?: string | null;
  helperTone?: HelperTone;
  prefix?: string;
  right?: ReactNode;
  multiline?: boolean;
  maxLength?: number;
  keyboardType?: TextInputProps["keyboardType"];
  autoCapitalize?: TextInputProps["autoCapitalize"];
  autoCorrect?: boolean;
}) {
  const { theme } = useTheme();
  const palette = theme.profile;
  const [focused, setFocused] = useState(false);

  const message = error || helper;
  const messageColor =
    error || helperTone === "danger"
      ? palette.danger
      : helperTone === "success"
        ? palette.statusFree
        : palette.muted;

  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: palette.muted }]}>
        {label}
      </Text>
      <View
        style={[
          styles.inputWrap,
          multiline && styles.inputWrapMultiline,
          {
            backgroundColor: palette.sheet,
            borderColor: focused ? palette.accent : "transparent",
          },
        ]}
      >
        {prefix ? (
          <Text style={[styles.prefix, { color: palette.muted }]}>
            {prefix}
          </Text>
        ) : null}
        <TextInput
          style={[
            styles.input,
            multiline && styles.inputMultiline,
            { color: theme.text },
          ]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={palette.muted}
          selectionColor={palette.accent}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          multiline={multiline}
          maxLength={maxLength}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          underlineColorAndroid="transparent"
        />
        {right ? <View style={styles.inputRight}>{right}</View> : null}
      </View>
      {message ? (
        <Text
          style={[styles.helperText, { color: messageColor }]}
          maxFontSizeMultiplier={1.2}
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}

export default function EditProfileScreen() {
  const { theme } = useTheme();
  const { user, setAvatarUrl, updateAccount } = useAuth();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const palette = theme.profile;

  const [initial] = useState(() => ({
    firstName: user?.firstName ?? "",
    lastName: user?.lastName ?? "",
    username: user?.username ?? null,
    age: user?.age != null ? String(user.age) : "",
    bio: user?.bio ?? "",
  }));

  const [firstName, setFirstName] = useState(initial.firstName);
  const [lastName, setLastName] = useState(initial.lastName);
  const [username, setUsername] = useState(initial.username ?? "");
  const [age, setAge] = useState(initial.age);
  const [bio, setBio] = useState(initial.bio);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>({
    state: "idle",
  });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const allowLeaveRef = useRef(false);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);

  const avatarUrl = user?.avatarUrl ?? null;
  const trimmedFirst = firstName.trim();
  const trimmedLast = lastName.trim();
  const trimmedAge = age.trim();
  const trimmedBio = bio.trim();
  const normalizedUsername = useMemo(
    () => normalizeUsername(username),
    [username]
  );

  const displayName =
    `${trimmedFirst} ${trimmedLast}`.trim() || "Your name";
  const initials = useMemo(
    () =>
      (
        (trimmedFirst[0] ?? "") +
        (trimmedLast[0] ?? "") ||
        user?.email?.[0] ||
        "?"
      ).toUpperCase(),
    [trimmedFirst, trimmedLast, user?.email]
  );

  const usernameChanged = normalizedUsername !== (initial.username ?? "");
  const dirty =
    trimmedFirst !== initial.firstName.trim() ||
    trimmedLast !== initial.lastName.trim() ||
    trimmedAge !== initial.age.trim() ||
    trimmedBio !== initial.bio.trim() ||
    usernameChanged;

  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  useEffect(() => {
    savingRef.current = saving;
  }, [saving]);

  useEffect(() => {
    // Expo Router's root navigation type does not expose the stack's
    // beforeRemove event, so narrow it for the unsaved-changes guard.
    const nav = navigation as unknown as {
      addListener: (
        event: "beforeRemove",
        callback: (event: {
          preventDefault: () => void;
          data: { action: Parameters<typeof navigation.dispatch>[0] };
        }) => void
      ) => () => void;
    };
    const unsubscribe = nav.addListener("beforeRemove", (event) => {
      if (
        !dirtyRef.current ||
        savingRef.current ||
        allowLeaveRef.current
      ) {
        return;
      }
      event.preventDefault();
      Alert.alert(
        "Discard changes?",
        "Your profile changes haven't been saved yet.",
        [
          { text: "Keep editing", style: "cancel" },
          {
            text: "Discard",
            style: "destructive",
            onPress: () => {
              allowLeaveRef.current = true;
              navigation.dispatch(event.data.action);
            },
          },
        ]
      );
    });
    return unsubscribe;
  }, [navigation]);

  // Live username availability, debounced while the user types.
  useEffect(() => {
    if (!normalizedUsername || normalizedUsername === initial.username) {
      setUsernameStatus({ state: "idle" });
      return;
    }

    const validationError = validateUsername(normalizedUsername);
    if (validationError) {
      setUsernameStatus({ state: "invalid", message: validationError });
      return;
    }

    let cancelled = false;
    setUsernameStatus({ state: "checking" });
    const timer = setTimeout(() => {
      void checkUsernameAvailability(normalizedUsername)
        .then((result) => {
          if (cancelled) return;
          if (!result.valid) {
            setUsernameStatus({
              state: "error",
              message:
                result.message || "Could not check username availability.",
            });
            return;
          }
          if (result.available) {
            setUsernameStatus({ state: "available" });
          } else {
            setUsernameStatus({
              state: "taken",
              message: "That username is already taken.",
            });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setUsernameStatus({
              state: "error",
              message: "Could not check username availability.",
            });
          }
        });
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [initial.username, normalizedUsername]);

  const clearFieldError = useCallback((field: keyof FieldErrors) => {
    setFieldErrors((previous) => {
      if (!previous[field]) return previous;
      return { ...previous, [field]: undefined };
    });
    setSaveError(null);
  }, []);

  const usernameFeedback = useMemo((): {
    text: string;
    tone: HelperTone;
  } => {
    if (fieldErrors.username) {
      return { text: fieldErrors.username, tone: "danger" };
    }
    if (
      usernameStatus.state === "invalid" ||
      usernameStatus.state === "taken" ||
      usernameStatus.state === "error"
    ) {
      return { text: usernameStatus.message, tone: "danger" };
    }
    if (usernameStatus.state === "checking") {
      return { text: "Checking availability...", tone: "muted" };
    }
    if (usernameStatus.state === "available") {
      return { text: "Username is available.", tone: "success" };
    }
    return { text: USERNAME_HINT, tone: "muted" };
  }, [fieldErrors.username, usernameStatus]);

  const usernameRight = useMemo(() => {
    if (usernameStatus.state === "checking") {
      return <ActivityIndicator size="small" color={palette.icon} />;
    }
    if (usernameStatus.state === "available") {
      return (
        <HugeiconsIcon
          icon={CheckmarkCircle02Icon}
          size={20}
          color={palette.statusFree}
          strokeWidth={2}
        />
      );
    }
    if (
      usernameStatus.state === "invalid" ||
      usernameStatus.state === "taken" ||
      usernameStatus.state === "error"
    ) {
      return (
        <HugeiconsIcon
          icon={Cancel01Icon}
          size={18}
          color={palette.danger}
          strokeWidth={2.2}
        />
      );
    }
    return null;
  }, [palette.danger, palette.icon, palette.statusFree, usernameStatus.state]);

  const showPhotoOptions = useCallback(() => {
    if (uploading) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const buttons: AlertButton[] = [
      {
        text: "Choose from library",
        onPress: () => void handlePickPhoto("library"),
      },
    ];
    if (Platform.OS !== "web") {
      buttons.push({
        text: "Take photo",
        onPress: () => void handlePickPhoto("camera"),
      });
    }
    if (avatarUrl) {
      buttons.push({
        text: "Remove photo",
        style: "destructive",
        onPress: confirmRemovePhoto,
      });
    }
    buttons.push({ text: "Cancel", style: "cancel" });
    Alert.alert("Profile photo", undefined, buttons);

    async function handlePickPhoto(source: "library" | "camera") {
      const ImagePicker = await import("expo-image-picker");
      const permission =
        source === "camera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          source === "camera" ? "Camera access needed" : "Photo access needed",
          source === "camera"
            ? "Allow camera access to take a new profile photo."
            : "Allow photo library access to change your profile photo."
        );
        return;
      }

      const options = {
        mediaTypes: "images" as const,
        allowsEditing: true,
        aspect: [1, 1] as [number, number],
        quality: 0.8,
      };
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];
      setUploading(true);
      try {
        const url = await uploadAvatar(
          asset.uri,
          asset.mimeType || "image/jpeg"
        );
        setAvatarUrl(url);
        await Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success
        );
      } catch (error) {
        Alert.alert(
          "Upload failed",
          (error as Error).message || "Could not upload your photo."
        );
      } finally {
        setUploading(false);
      }
    }

    function confirmRemovePhoto() {
      Alert.alert(
        "Remove profile photo?",
        "Your profile will show your initials instead.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Remove",
            style: "destructive",
            onPress: async () => {
              setUploading(true);
              try {
                const removed = await removeAvatar();
                if (!removed) {
                  throw new Error("Could not remove your photo.");
                }
                setAvatarUrl(null);
                await Haptics.notificationAsync(
                  Haptics.NotificationFeedbackType.Success
                );
              } catch (error) {
                Alert.alert(
                  "Could not remove photo",
                  (error as Error).message || "Please try again."
                );
              } finally {
                setUploading(false);
              }
            },
          },
        ]
      );
    }
  }, [avatarUrl, setAvatarUrl, uploading]);

  const handleSave = useCallback(async () => {
    if (saving) return;

    const errors: FieldErrors = {};
    if (!trimmedFirst) {
      errors.firstName = "Enter your first name.";
    } else if (trimmedFirst.length > 80) {
      errors.firstName = "First name must be 80 characters or fewer.";
    }
    if (!trimmedLast) {
      errors.lastName = "Enter your last name.";
    } else if (trimmedLast.length > 80) {
      errors.lastName = "Last name must be 80 characters or fewer.";
    }

    let ageNumber = Number(trimmedAge);
    if (!trimmedAge) {
      errors.age = "Enter your age.";
    } else if (
      !/^\d+$/.test(trimmedAge) ||
      !Number.isInteger(ageNumber) ||
      ageNumber < 13 ||
      ageNumber > 120
    ) {
      errors.age = "Enter an age between 13 and 120.";
    }

    if (!normalizedUsername) {
      if (initial.username) {
        errors.username = "Username can't be empty.";
      }
    } else {
      const usernameError = validateUsername(normalizedUsername);
      if (usernameError) errors.username = usernameError;
    }

    if (trimmedBio.length > 160) {
      errors.bio = "Bio must be 160 characters or fewer.";
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    setSaveError(null);
    setSaving(true);
    try {
      const patch: Parameters<typeof updateAccount>[0] = {};

      if (trimmedFirst !== initial.firstName.trim()) {
        patch.firstName = trimmedFirst;
      }
      if (trimmedLast !== initial.lastName.trim()) {
        patch.lastName = trimmedLast;
      }
      if (trimmedAge !== initial.age.trim()) {
        patch.age = ageNumber;
      }
      if (trimmedBio !== initial.bio.trim()) {
        patch.bio = trimmedBio || null;
      }

      if (usernameChanged) {
        setUsernameStatus({ state: "checking" });
        const availability = await checkUsernameAvailability(
          normalizedUsername
        );
        if (!availability.valid) {
          setUsernameStatus({
            state: "error",
            message:
              availability.message || "Could not check username availability.",
          });
          setFieldErrors((previous) => ({
            ...previous,
            username:
              availability.message || "Could not check username availability.",
          }));
          void Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Error
          );
          return;
        }
        if (!availability.available) {
          setUsernameStatus({
            state: "taken",
            message: "That username is already taken.",
          });
          setFieldErrors((previous) => ({
            ...previous,
            username: "That username is already taken.",
          }));
          void Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Error
          );
          return;
        }
        patch.username = normalizedUsername;
      }

      if (Object.keys(patch).length === 0) {
        allowLeaveRef.current = true;
        router.back();
        return;
      }

      await updateAccount(patch);
      await Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success
      );
      allowLeaveRef.current = true;
      router.back();
    } catch (error) {
      const message =
        (error as Error).message ||
        "Could not save your changes. Check your connection and try again.";
      if (/username/i.test(message)) {
        setFieldErrors((previous) => ({
          ...previous,
          username: message,
        }));
        setUsernameStatus({ state: "taken", message });
      } else {
        setSaveError(message);
      }
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setSaving(false);
    }
  }, [
    initial,
    normalizedUsername,
    saving,
    trimmedAge,
    trimmedBio,
    trimmedFirst,
    trimmedLast,
    updateAccount,
    usernameChanged,
  ]);

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.header }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
      >
        <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
          <View style={styles.topRow}>
            <TouchableOpacity
              onPress={() => router.back()}
              style={styles.backButton}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={8}
            >
              <HugeiconsIcon
                icon={ArrowLeft01Icon}
                size={22}
                color={palette.onBrand}
                strokeWidth={2.2}
              />
            </TouchableOpacity>
            <Text
              style={[styles.topTitle, { color: palette.onBrand }]}
              maxFontSizeMultiplier={1.3}
            >
              Edit profile
            </Text>
            <View style={styles.backButton} />
          </View>

          <View style={styles.hero}>
            <TouchableOpacity
              onPress={showPhotoOptions}
              activeOpacity={0.85}
              disabled={uploading}
              style={styles.avatarWrap}
              accessibilityRole="button"
              accessibilityLabel="Change profile photo"
            >
              <View
                style={[
                  styles.avatarRing,
                  {
                    borderColor: palette.accent,
                    backgroundColor: palette.header,
                  },
                ]}
              >
                <View style={styles.avatarInner}>
                  <Avatar
                    uri={avatarUrl}
                    initials={initials}
                    size={AVATAR_SIZE}
                    backgroundColor={palette.accent}
                    textColor={palette.onBrand}
                    recyclingKey={user?.id}
                    textStyle={styles.avatarInitials}
                  />
                  {uploading ? (
                    <View
                      style={[
                        styles.uploadOverlay,
                        {
                          backgroundColor: palette.overlay,
                          borderRadius: AVATAR_SIZE / 2,
                        },
                      ]}
                    >
                      <ActivityIndicator size="small" color={palette.onBrand} />
                    </View>
                  ) : null}
                </View>
              </View>
              <View
                style={[
                  styles.cameraBadge,
                  {
                    backgroundColor: palette.accent,
                    borderColor: palette.header,
                  },
                ]}
              >
                <HugeiconsIcon
                  icon={Camera01Icon}
                  size={14}
                  color={palette.onBrand}
                  strokeWidth={2.2}
                />
              </View>
            </TouchableOpacity>

            <Text
              style={[styles.heroName, { color: palette.onBrand }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
            >
              {displayName}
            </Text>
            <Text
              style={[styles.heroUsername, { color: palette.onBrandAccent }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
            >
              {normalizedUsername ? `@${normalizedUsername}` : "No username yet"}
            </Text>

            <TouchableOpacity
              onPress={showPhotoOptions}
              disabled={uploading}
              activeOpacity={0.85}
              style={[styles.photoButton, { backgroundColor: palette.chip }]}
              accessibilityRole="button"
              accessibilityLabel="Change profile photo"
            >
              <HugeiconsIcon
                icon={Camera01Icon}
                size={14}
                color={palette.onBrand}
                strokeWidth={2.2}
              />
              <Text style={[styles.photoButtonText, { color: palette.onBrand }]}>
                {uploading ? "Uploading..." : "Change photo"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={[styles.sheet, { backgroundColor: palette.sheet }]}>
          <View
            style={[styles.handle, { backgroundColor: palette.divider }]}
          />

          <View style={styles.form}>
            {saveError ? (
              <View
                style={[
                  styles.errorBanner,
                  {
                    backgroundColor: palette.dangerBackground,
                    borderColor: palette.danger,
                  },
                ]}
              >
                <HugeiconsIcon
                  icon={InformationCircleIcon}
                  size={18}
                  color={palette.danger}
                  strokeWidth={2.2}
                />
                <Text style={[styles.errorBannerText, { color: palette.danger }]}>
                  {saveError}
                </Text>
              </View>
            ) : null}

            <FormSection title="Personal info">
              <View style={styles.nameRow}>
                <View style={styles.nameField}>
                  <TextField
                    label="First name"
                    value={firstName}
                    onChangeText={(value) => {
                      setFirstName(value);
                      clearFieldError("firstName");
                    }}
                    placeholder="First name"
                    error={fieldErrors.firstName}
                    autoCapitalize="words"
                    autoCorrect={false}
                    maxLength={80}
                  />
                </View>
                <View style={styles.nameField}>
                  <TextField
                    label="Last name"
                    value={lastName}
                    onChangeText={(value) => {
                      setLastName(value);
                      clearFieldError("lastName");
                    }}
                    placeholder="Last name"
                    error={fieldErrors.lastName}
                    autoCapitalize="words"
                    autoCorrect={false}
                    maxLength={80}
                  />
                </View>
              </View>
              <TextField
                label="Age"
                value={age}
                onChangeText={(value) => {
                  setAge(value.replace(/[^0-9]/g, ""));
                  clearFieldError("age");
                }}
                placeholder="13-120"
                keyboardType="number-pad"
                maxLength={3}
                error={fieldErrors.age}
              />
            </FormSection>

            <FormSection title="Username">
              <TextField
                label="Username"
                value={username}
                onChangeText={(value) => {
                  setUsername(value.replace(/^@+/, "").toLowerCase());
                  clearFieldError("username");
                }}
                placeholder="username"
                prefix="@"
                right={usernameRight}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={30}
                helper={usernameFeedback.text}
                helperTone={usernameFeedback.tone}
              />
            </FormSection>

            <FormSection title="About you">
              <TextField
                label="Bio"
                value={bio}
                onChangeText={(value) => {
                  setBio(value);
                  clearFieldError("bio");
                }}
                placeholder="A few words about you..."
                multiline
                maxLength={160}
                autoCapitalize="sentences"
                error={fieldErrors.bio}
              />
              <View style={styles.bioMeta}>
                <Text
                  style={[styles.bioHint, { color: palette.muted }]}
                  maxFontSizeMultiplier={1.2}
                >
                  Tell people a little about yourself.
                </Text>
                <Text
                  style={[styles.bioCount, { color: palette.muted }]}
                  maxFontSizeMultiplier={1.2}
                >
                  {bio.length}/160
                </Text>
              </View>
            </FormSection>
          </View>
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            backgroundColor: palette.sheet,
            borderTopColor: palette.divider,
            paddingBottom: insets.bottom + 12,
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => void handleSave()}
          disabled={saving || !dirty}
          activeOpacity={0.85}
          style={[
            styles.saveButton,
            {
              backgroundColor: palette.accent,
              opacity: saving || !dirty ? 0.45 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Save changes"
          accessibilityState={{ disabled: saving || !dirty }}
        >
          {saving ? (
            <ActivityIndicator size="small" color={palette.onBrand} />
          ) : (
            <>
              <HugeiconsIcon
                icon={Tick02Icon}
                size={19}
                color={palette.onBrand}
                strokeWidth={2.4}
              />
              <Text style={[styles.saveText, { color: palette.onBrand }]}>
                Save changes
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const AVATAR_SIZE = 76;

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 30,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    height: 48,
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -10,
  },
  topTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontFamily: "OutfitSemiBold",
  },
  hero: {
    alignItems: "center",
    paddingTop: 10,
  },
  avatarWrap: { position: "relative" },
  avatarRing: {
    width: AVATAR_SIZE + 12,
    height: AVATAR_SIZE + 12,
    borderRadius: (AVATAR_SIZE + 12) / 2,
    borderWidth: 3,
    padding: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInner: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
  },
  avatarInitials: { fontSize: 26, fontFamily: "OutfitBold" },
  uploadOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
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
  heroName: {
    marginTop: 12,
    fontSize: 21,
    lineHeight: 26,
    fontFamily: "OutfitSemiBold",
    textAlign: "center",
  },
  heroUsername: {
    marginTop: 2,
    fontSize: 14,
    lineHeight: 19,
    fontFamily: "OutfitMedium",
    textAlign: "center",
  },
  photoButton: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 34,
    paddingHorizontal: 13,
    borderRadius: 999,
  },
  photoButtonText: {
    fontSize: 13,
    fontFamily: "OutfitMedium",
  },
  sheet: {
    flex: 1,
    marginTop: -18,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: "hidden",
  },
  handle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    marginTop: 10,
  },
  form: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 28,
  },
  section: { marginTop: 16 },
  sectionTitle: {
    fontSize: 13,
    fontFamily: "OutfitMedium",
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 14,
  },
  nameRow: { flexDirection: "row", gap: 12 },
  nameField: { flex: 1 },
  field: { gap: 6 },
  fieldLabel: {
    fontSize: 12,
    fontFamily: "OutfitMedium",
    letterSpacing: 0.2,
    marginLeft: 2,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 14,
  },
  inputWrapMultiline: {
    alignItems: "flex-start",
    paddingHorizontal: 0,
  },
  prefix: {
    fontSize: 16,
    fontFamily: "OutfitMedium",
    marginRight: 2,
  },
  input: {
    flex: 1,
    minHeight: 46,
    paddingVertical: 11,
    fontSize: 15,
    lineHeight: 20,
    fontFamily: "Outfit",
  },
  inputMultiline: {
    minHeight: 112,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    textAlignVertical: "top",
  },
  inputRight: {
    marginLeft: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  helperText: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: "Outfit",
    marginLeft: 2,
  },
  bioMeta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: -6,
  },
  bioHint: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontFamily: "Outfit",
    marginLeft: 2,
  },
  bioCount: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: "OutfitMedium",
  },
  errorBanner: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: "Outfit",
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  saveButton: {
    minHeight: 52,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  saveText: {
    fontSize: 16,
    fontFamily: "OutfitSemiBold",
  },
});
