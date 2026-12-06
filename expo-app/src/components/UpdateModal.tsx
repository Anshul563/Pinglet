import { useEffect } from "react";
import {
  BackHandler,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useTheme } from "@/context/ThemeContext";
import type { AppUpdateController } from "@/hooks/useAppUpdate";

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UpdateModal({ update }: { update: AppUpdateController }) {
  const { theme } = useTheme();
  const release = update.release;
  const visible = !!release && update.status !== "idle";

  useEffect(() => {
    if (!visible || !update.forced) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => true
    );
    return () => subscription.remove();
  }, [visible, update.forced]);

  if (!release) return null;

  const actionLabel = update.status === "available"
    ? "Update"
    : update.status === "downloading"
      ? "Downloading..."
      : update.status === "installing"
        ? "Opening installer..."
        : update.status === "error"
          ? "Retry"
          : "Install";
  const action = update.status === "downloaded" || update.status === "installing"
    ? update.install
    : update.download;
  const actionDisabled = update.status === "downloading"
    || update.status === "installing";
  const canDismiss = !update.forced && !actionDisabled;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!update.forced) update.dismiss();
      }}
    >
      <View style={[styles.backdrop, { backgroundColor: theme.profile.overlay }]}>
        <View
          accessibilityViewIsModal
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border }
          ]}
        >
          <Text style={[styles.title, { color: theme.text }]}>
            Update available
          </Text>
          <Text style={[styles.version, { color: theme.accent }]}>
            Version {release.versionName}
          </Text>
          <Text style={[styles.size, { color: theme.muted }]}>
            {formatSize(release.sizeBytes)}
          </Text>

          {release.notes.length > 0 ? (
            <ScrollView
              style={styles.notesScroller}
              contentContainerStyle={styles.notes}
              showsVerticalScrollIndicator={false}
            >
              {release.notes.map((note, index) => (
                <View key={`${index}-${note}`} style={styles.noteRow}>
                  <Text style={[styles.bullet, { color: theme.accent }]}>•</Text>
                  <Text style={[styles.note, { color: theme.text }]}>{note}</Text>
                </View>
              ))}
            </ScrollView>
          ) : null}

          {update.status === "downloading" ? (
            <View style={styles.progressSection}>
              <View
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: 100, now: Math.round(update.progress * 100) }}
                style={[styles.progressTrack, { backgroundColor: theme.border }]}
              >
                <View
                  style={[
                    styles.progressFill,
                    { backgroundColor: theme.accent, width: `${update.progress * 100}%` }
                  ]}
                />
              </View>
              <Text style={[styles.progressText, { color: theme.muted }]}>
                {Math.round(update.progress * 100)}%
              </Text>
            </View>
          ) : null}

          {update.error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {update.error}
            </Text>
          ) : null}

          <Pressable
            accessibilityRole="button"
            disabled={actionDisabled}
            onPress={action}
            style={[
              styles.primaryButton,
              { backgroundColor: theme.accent, opacity: actionDisabled ? 0.65 : 1 }
            ]}
          >
            <Text style={[styles.primaryText, { color: theme.white }]}>
              {actionLabel}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="link"
            onPress={() => void update.openInstallSettings()}
            style={styles.helpButton}
          >
            <Text style={[styles.helpText, { color: theme.accent }]}>
              Allow installs from this source
            </Text>
          </Pressable>

          {canDismiss ? (
            <Pressable
              accessibilityRole="button"
              onPress={update.dismiss}
              style={styles.laterButton}
            >
              <Text style={[styles.laterText, { color: theme.muted }]}>Later</Text>
            </Pressable>
          ) : (
            <Text style={[styles.requiredText, { color: theme.muted }]}>
              This update is required to continue.
            </Text>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    padding: 24
  },
  card: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 24,
    maxHeight: "85%"
  },
  title: {
    fontFamily: "OutfitBold",
    fontSize: 24,
    lineHeight: 30
  },
  version: {
    fontFamily: "OutfitSemiBold",
    fontSize: 16,
    marginTop: 6
  },
  size: {
    fontFamily: "OutfitRegular",
    fontSize: 13,
    marginTop: 4
  },
  notes: {
    gap: 8,
    marginTop: 20,
    marginBottom: 8
  },
  notesScroller: {
    maxHeight: 220
  },
  noteRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8
  },
  bullet: {
    fontFamily: "OutfitBold",
    fontSize: 16,
    lineHeight: 22
  },
  note: {
    flex: 1,
    fontFamily: "OutfitRegular",
    fontSize: 14,
    lineHeight: 21
  },
  progressSection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 16
  },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    overflow: "hidden"
  },
  progressFill: {
    height: "100%"
  },
  progressText: {
    minWidth: 38,
    textAlign: "right",
    fontFamily: "OutfitMedium",
    fontSize: 12
  },
  error: {
    color: "#C62E2E",
    fontFamily: "OutfitMedium",
    fontSize: 13,
    lineHeight: 19,
    marginTop: 14
  },
  primaryButton: {
    minHeight: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 22
  },
  primaryText: {
    fontFamily: "OutfitSemiBold",
    fontSize: 16
  },
  helpButton: {
    alignItems: "center",
    paddingVertical: 14
  },
  helpText: {
    fontFamily: "OutfitMedium",
    fontSize: 13
  },
  laterButton: {
    alignItems: "center",
    paddingTop: 4,
    paddingBottom: 2
  },
  laterText: {
    fontFamily: "OutfitMedium",
    fontSize: 14
  },
  requiredText: {
    textAlign: "center",
    fontFamily: "OutfitRegular",
    fontSize: 12,
    marginTop: 4
  }
});
