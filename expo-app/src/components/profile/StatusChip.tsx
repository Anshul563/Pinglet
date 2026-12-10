import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/context/ThemeContext";
import { STATUS_LABELS, type ProfileStatus } from "@/types/profile";

type Expiry = "hour" | "tomorrow" | "never";

const STATUS_ORDER: ProfileStatus[] = ["free", "busy", "sleeping"];

const EXPIRY_OPTIONS: { value: Expiry; label: string }[] = [
  { value: "hour", label: "1 hour" },
  { value: "tomorrow", label: "Until tomorrow" },
  { value: "never", label: "Don't clear" },
];

function resolveExpiry(statusUntil: number | null): Expiry {
  if (!statusUntil || statusUntil <= Date.now()) return "never";
  const hours = (statusUntil - Date.now()) / 3_600_000;
  return hours > 12 ? "tomorrow" : "hour";
}

function expiryToTimestamp(expiry: Expiry): number | null {
  if (expiry === "never") return null;
  if (expiry === "hour") return Date.now() + 3_600_000;
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  return tomorrow.getTime();
}

export function StatusChip({
  status,
  statusUntil,
  onSave,
}: {
  status: ProfileStatus;
  statusUntil: number | null;
  onSave: (status: ProfileStatus, statusUntil: number | null) => Promise<void>;
}) {
  const { theme } = useTheme();
  const palette = theme.profile;
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [draftStatus, setDraftStatus] = useState<ProfileStatus>(status);
  const [draftExpiry, setDraftExpiry] = useState<Expiry>("never");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [statusUntil]);

  const expired = statusUntil !== null && now > 0 && statusUntil <= now;
  const currentStatus: ProfileStatus = expired ? "free" : status;

  const statusColors: Record<ProfileStatus, string> = {
    free: palette.statusFree,
    busy: palette.statusBusy,
    sleeping: palette.statusSleeping,
  };

  useEffect(() => {
    if (!open) return;
    setDraftStatus(currentStatus);
    setDraftExpiry(resolveExpiry(statusUntil));
    setError(null);
  }, [open, currentStatus, statusUntil]);

  const handleOpen = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setOpen(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(draftStatus, expiryToTimestamp(draftExpiry));
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setOpen(false);
    } catch (e) {
      setError((e as Error).message || "Could not update status");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <TouchableOpacity
        onPress={handleOpen}
        style={[styles.chip, { backgroundColor: palette.chip }]}
        accessibilityRole="button"
        accessibilityLabel={`Status: ${STATUS_LABELS[currentStatus]}. Change status`}
        hitSlop={8}
      >
        <View
          style={[styles.dot, { backgroundColor: statusColors[currentStatus] }]}
        />
        <Text style={[styles.chipText, { color: palette.onBrand }]}>
          {STATUS_LABELS[currentStatus]}
        </Text>
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          size={14}
          color={palette.onBrandMuted}
          strokeWidth={2.4}
        />
      </TouchableOpacity>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: palette.overlay }]}
          onPress={() => setOpen(false)}
          accessibilityLabel="Close status picker"
        />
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
          <Text style={[styles.title, { color: theme.text }]}>Status</Text>

          <View
            style={[
              styles.card,
              {
                backgroundColor: palette.card,
                borderColor: palette.cardBorder,
              },
            ]}
          >
            {STATUS_ORDER.map((value, index) => {
              const selected = draftStatus === value;
              return (
                <TouchableOpacity
                  key={value}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setDraftStatus(value);
                  }}
                  style={[
                    styles.option,
                    index < STATUS_ORDER.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: palette.divider,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={STATUS_LABELS[value]}
                >
                  <View
                    style={[styles.dot, { backgroundColor: statusColors[value] }]}
                  />
                  <Text style={[styles.optionText, { color: theme.text }]}>
                    {STATUS_LABELS[value]}
                  </Text>
                  {selected ? (
                    <HugeiconsIcon
                      icon={Tick02Icon}
                      size={18}
                      color={palette.icon}
                      strokeWidth={2.4}
                    />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={[styles.label, { color: palette.muted }]}>
            Clear after
          </Text>
          <View style={styles.expiryRow}>
            {EXPIRY_OPTIONS.map(({ value, label }) => {
              const selected = draftExpiry === value;
              return (
                <TouchableOpacity
                  key={value}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setDraftExpiry(value);
                  }}
                  style={[
                    styles.expiryPill,
                    {
                      backgroundColor: selected ? palette.accent : palette.card,
                      borderColor: selected ? palette.accent : palette.cardBorder,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Clear status after ${label}`}
                >
                  <Text
                    style={[
                      styles.expiryText,
                      { color: selected ? palette.onBrand : palette.muted },
                    ]}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {error ? (
            <Text style={[styles.error, { color: palette.danger }]}>{error}</Text>
          ) : null}

          <TouchableOpacity
            onPress={handleSave}
            disabled={saving}
            style={[styles.save, { backgroundColor: palette.accent }]}
            accessibilityRole="button"
            accessibilityLabel="Save status"
          >
            {saving ? (
              <ActivityIndicator size="small" color={palette.onBrand} />
            ) : (
              <Text style={[styles.saveText, { color: palette.onBrand }]}>
                Save status
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { fontSize: 13, fontFamily: "OutfitMedium" },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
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
  title: { fontSize: 18, fontFamily: "OutfitSemiBold", marginBottom: 14 },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 54,
    paddingHorizontal: 14,
  },
  optionText: { flex: 1, fontSize: 15, fontFamily: "OutfitMedium" },
  label: {
    marginTop: 18,
    marginBottom: 8,
    fontSize: 13,
    fontFamily: "OutfitMedium",
  },
  expiryRow: { flexDirection: "row", gap: 8 },
  expiryPill: {
    flex: 1,
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  expiryText: { fontSize: 12, fontFamily: "OutfitMedium" },
  error: { marginTop: 12, fontSize: 13, fontFamily: "Outfit" },
  save: {
    marginTop: 20,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: { fontSize: 16, fontFamily: "OutfitSemiBold" },
});
