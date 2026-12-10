import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/context/ThemeContext";

const MAX_BIO_LENGTH = 80;

export function BioSheet({
  visible,
  initialBio,
  onSave,
  onClose,
}: {
  visible: boolean;
  initialBio: string | null;
  onSave: (bio: string | null) => Promise<void>;
  onClose: () => void;
}) {
  const { theme } = useTheme();
  const palette = theme.profile;
  const insets = useSafeAreaInsets();
  const [bio, setBio] = useState(initialBio ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setBio(initialBio ?? "");
    setError(null);
  }, [visible, initialBio]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(bio.trim() || null);
      onClose();
    } catch (e) {
      setError((e as Error).message || "Could not save your bio");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: palette.overlay }]}
        onPress={onClose}
        accessibilityLabel="Close bio editor"
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.keyboardView}
        pointerEvents="box-none"
      >
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.sheet,
              borderColor: palette.cardBorder,
              paddingBottom: insets.bottom + 20,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: palette.divider }]} />
          <Text style={[styles.title, { color: theme.text }]}>Your bio</Text>
          <Text style={[styles.subtitle, { color: palette.muted }]}>
            A short line about you. Up to {MAX_BIO_LENGTH} characters.
          </Text>

          <TextInput
            value={bio}
            onChangeText={setBio}
            placeholder="Say something about yourself"
            placeholderTextColor={palette.muted}
            multiline
            maxLength={MAX_BIO_LENGTH}
            textAlignVertical="top"
            style={[
              styles.input,
              {
                backgroundColor: palette.card,
                borderColor: palette.cardBorder,
                color: theme.text,
              },
            ]}
            accessibilityLabel="Bio"
          />
          <Text style={[styles.counter, { color: palette.muted }]}>
            {bio.length}/{MAX_BIO_LENGTH}
          </Text>

          {error ? (
            <Text style={[styles.error, { color: palette.danger }]}>
              {error}
            </Text>
          ) : null}

          <TouchableOpacity
            onPress={handleSave}
            disabled={saving}
            style={[styles.save, { backgroundColor: palette.accent }]}
            accessibilityRole="button"
            accessibilityLabel="Save bio"
          >
            {saving ? (
              <ActivityIndicator size="small" color={palette.onBrand} />
            ) : (
              <Text style={[styles.saveText, { color: palette.onBrand }]}>
                Save bio
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  keyboardView: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  handle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 14,
  },
  title: { fontSize: 18, fontFamily: "OutfitSemiBold" },
  subtitle: {
    marginTop: 4,
    marginBottom: 14,
    fontSize: 13,
    fontFamily: "Outfit",
  },
  input: {
    minHeight: 96,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: "Outfit",
  },
  counter: {
    alignSelf: "flex-end",
    marginTop: 6,
    fontSize: 12,
    fontFamily: "Outfit",
  },
  error: { marginTop: 8, fontSize: 13, fontFamily: "Outfit" },
  save: {
    marginTop: 16,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: { fontSize: 16, fontFamily: "OutfitSemiBold" },
});
