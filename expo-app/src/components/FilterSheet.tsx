import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/context/ThemeContext";
import type { FilterDraft } from "@/stores/filterStore";

const MAX_NAME_LENGTH = 24;

type SheetChat = { id: string; name: string };

type ExistingFilter = { id: string; name: string; chatIds: string[] };

export function FilterSheet({
  visible,
  chats,
  initialFilter,
  onSave,
  onDelete,
  onClose,
}: {
  visible: boolean;
  chats: SheetChat[];
  initialFilter: ExistingFilter | null;
  onSave: (draft: FilterDraft) => Promise<void>;
  onDelete?: () => Promise<void>;
  onClose: () => void;
}) {
  const { theme } = useTheme();
  const palette = theme.profile;
  const insets = useSafeAreaInsets();

  const [name, setName] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setName(initialFilter?.name ?? "");
    setSelectedIds(initialFilter?.chatIds ?? []);
    setError(null);
  }, [visible, initialFilter]);

  const toggleChat = (id: string) => {
    Haptics.selectionAsync();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id]
    );
  };

  const canSave =
    name.trim().length > 0 && selectedIds.length > 0 && !saving && !deleting;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      await onSave({
        id: initialFilter?.id,
        name: name.trim(),
        chatIds: selectedIds,
      });
      onClose();
    } catch (e) {
      setError((e as Error).message || "Could not save this filter");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!onDelete || deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await onDelete();
      onClose();
    } catch (e) {
      setError((e as Error).message || "Could not delete this filter");
    } finally {
      setDeleting(false);
    }
  };

  const confirmDelete = () => {
    if (!onDelete || !initialFilter) return;
    Alert.alert(
      "Delete filter",
      `“${initialFilter.name}” will be removed from your chat filters.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void handleDelete();
          },
        },
      ]
    );
  };

  const busy = saving || deleting;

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
        accessibilityLabel="Close filter editor"
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "height" : undefined}
        style={styles.keyboardView}
        pointerEvents="box-none"
      >
        <View
          accessibilityViewIsModal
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
          <Text style={[styles.title, { color: theme.text }]}>
            {initialFilter ? "Edit filter" : "New filter"}
          </Text>
          <Text style={[styles.subtitle, { color: palette.muted }]}>
            Pick a name and the chats that belong in it. Long press a pill to
            edit it later.
          </Text>

          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Work, Family"
            placeholderTextColor={palette.muted}
            maxLength={MAX_NAME_LENGTH}
            returnKeyType="done"
            style={[
              styles.input,
              {
                backgroundColor: palette.card,
                borderColor: palette.cardBorder,
                color: theme.text,
              },
            ]}
            accessibilityLabel="Filter name"
          />
          <Text style={[styles.counter, { color: palette.muted }]}>
            {name.length}/{MAX_NAME_LENGTH}
          </Text>

          <View style={styles.sectionRow}>
            <Text style={[styles.sectionLabel, { color: theme.text }]}>
              Chats
            </Text>
            <Text style={[styles.sectionCount, { color: palette.muted }]}>
              {selectedIds.length} selected
            </Text>
          </View>

          <ScrollView
            style={[
              styles.chatList,
              { backgroundColor: palette.card, borderColor: palette.cardBorder },
            ]}
            contentContainerStyle={styles.chatListContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {chats.length === 0 ? (
              <Text style={[styles.emptyChats, { color: palette.muted }]}>
                No conversations yet. Start a chat, then create a filter.
              </Text>
            ) : (
              chats.map((chat, index) => {
                const selected = selectedIds.includes(chat.id);
                const parts = chat.name.trim().split(/\s+/);
                const initials =
                  `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase() ||
                  "?";

                return (
                  <TouchableOpacity
                    key={chat.id}
                    style={[
                      styles.chatRow,
                      index < chats.length - 1 && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: palette.divider,
                      },
                    ]}
                    onPress={() => toggleChat(chat.id)}
                    disabled={busy}
                    activeOpacity={0.75}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={chat.name}
                  >
                    <View
                      style={[
                        styles.chatAvatar,
                        { backgroundColor: theme.accentSoft },
                      ]}
                    >
                      <Text
                        style={[styles.chatInitials, { color: theme.accent }]}
                        maxFontSizeMultiplier={1.2}
                      >
                        {initials}
                      </Text>
                    </View>
                    <Text
                      style={[styles.chatName, { color: theme.text }]}
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.2}
                    >
                      {chat.name}
                    </Text>
                    <View
                      style={[
                        styles.checkbox,
                        {
                          borderColor: selected
                            ? theme.accent
                            : palette.cardBorder,
                          backgroundColor: selected
                            ? theme.accent
                            : "transparent",
                        },
                      ]}
                    >
                      {selected ? (
                        <HugeiconsIcon
                          icon={Tick02Icon}
                          size={13}
                          color={palette.onBrand}
                          strokeWidth={2.8}
                        />
                      ) : null}
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

          {error ? (
            <Text style={[styles.error, { color: palette.danger }]}>
              {error}
            </Text>
          ) : null}

          <TouchableOpacity
            onPress={handleSave}
            disabled={!canSave}
            style={[
              styles.save,
              { backgroundColor: theme.accent, opacity: canSave ? 1 : 0.45 },
            ]}
            accessibilityRole="button"
            accessibilityLabel={
              initialFilter ? "Save filter changes" : "Create filter"
            }
          >
            {saving ? (
              <ActivityIndicator size="small" color={palette.onBrand} />
            ) : (
              <Text style={[styles.saveText, { color: palette.onBrand }]}>
                {initialFilter ? "Save changes" : "Create filter"}
              </Text>
            )}
          </TouchableOpacity>

          {initialFilter && onDelete ? (
            <TouchableOpacity
              onPress={confirmDelete}
              disabled={busy}
              style={styles.delete}
              accessibilityRole="button"
              accessibilityLabel="Delete filter"
            >
              {deleting ? (
                <ActivityIndicator size="small" color={palette.danger} />
              ) : (
                <Text style={[styles.deleteText, { color: palette.danger }]}>
                  Delete filter
                </Text>
              )}
            </TouchableOpacity>
          ) : null}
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
    maxHeight: "88%",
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
    height: 48,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    fontSize: 15,
    fontFamily: "Outfit",
  },
  counter: {
    alignSelf: "flex-end",
    marginTop: 6,
    fontSize: 12,
    fontFamily: "Outfit",
  },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    marginBottom: 6,
  },
  sectionLabel: { fontSize: 14, fontFamily: "OutfitSemiBold" },
  sectionCount: { fontSize: 12, fontFamily: "Outfit" },
  chatList: {
    flexGrow: 0,
    flexShrink: 1,
    maxHeight: 280,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chatListContent: { paddingVertical: 2 },
  emptyChats: {
    paddingHorizontal: 14,
    paddingVertical: 18,
    fontSize: 13,
    fontFamily: "Outfit",
    textAlign: "center",
  },
  chatRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 12,
  },
  chatAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  chatInitials: { fontSize: 13, fontFamily: "OutfitBold" },
  chatName: { flex: 1, fontSize: 15, fontFamily: "OutfitMedium" },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  error: { marginTop: 10, fontSize: 13, fontFamily: "Outfit" },
  save: {
    marginTop: 16,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: { fontSize: 16, fontFamily: "OutfitSemiBold" },
  delete: {
    marginTop: 12,
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  deleteText: { fontSize: 14, fontFamily: "OutfitSemiBold" },
});
