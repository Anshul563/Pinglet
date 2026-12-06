import { useCallback, useEffect, useRef, useState } from "react";
import * as Application from "expo-application";
import Constants from "expo-constants";
import { Directory, File, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { AppState, Platform } from "react-native";
import { API_BASE_URL } from "@/lib/api";

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const LAST_CHECK_KEY = "app_update_last_check";
const LAST_RELEASE_KEY = "app_update_last_release";
const DISMISSED_VERSION_KEY = "app_update_dismissed_version";
const APK_MIME_TYPE = "application/vnd.android.package-archive";
const INSTALL_PERMISSION_FLAG = 1;

export type AppUpdateStatus =
  | "idle"
  | "available"
  | "downloading"
  | "downloaded"
  | "installing"
  | "error";

export type AppRelease = {
  latestVersionCode: number;
  versionName: string;
  minSupportedVersionCode: number;
  apkUrl: string;
  sha256: string;
  sizeBytes: number;
  notes: string[];
};

type UpdateSnapshot = {
  status: AppUpdateStatus;
  release: AppRelease | null;
  progress: number;
  error: string | null;
  dismissedVersionCode: number | null;
};

export type AppUpdateController = {
  status: AppUpdateStatus;
  release: AppRelease | null;
  progress: number;
  error: string | null;
  forced: boolean;
  checkForUpdate: (force?: boolean) => Promise<void>;
  download: () => Promise<void>;
  install: () => Promise<void>;
  openInstallSettings: () => Promise<void>;
  dismiss: () => void;
};

function isAppRelease(value: unknown): value is AppRelease {
  if (!value || typeof value !== "object") return false;
  const release = value as Record<string, unknown>;
  return Number.isInteger(release.latestVersionCode)
    && Number.isInteger(release.minSupportedVersionCode)
    && Number.isInteger(release.sizeBytes)
    && (release.latestVersionCode as number) > 0
    && (release.minSupportedVersionCode as number) >= 0
    && (release.minSupportedVersionCode as number) <= (release.latestVersionCode as number)
    && (release.sizeBytes as number) > 0
    && typeof release.versionName === "string"
    && typeof release.apkUrl === "string"
    && typeof release.sha256 === "string"
    && /^[a-fA-F0-9]{64}$/.test(release.sha256)
    && Array.isArray(release.notes)
    && release.notes.every((note) => typeof note === "string");
}

function apkFileForRelease(release: AppRelease): File {
  return new File(
    Paths.cache,
    `pinglet-update-${release.latestVersionCode}-${release.sha256.toLowerCase()}.apk`
  );
}

function getErrorMessage(error: unknown): string {
  const detail = error instanceof Error ? error.message : String(error);
  if (/no space|enospc|disk full|not enough storage/i.test(detail)) {
    return "There is not enough free storage to download this update. Free some space, then retry.";
  }
  if (/network|fetch|connection|timed out|timeout|offline|download/i.test(detail)) {
    return "The download was interrupted. Check your internet connection and retry.";
  }
  return detail || "The update could not be completed. Please retry.";
}

function getSideloadPackageName(): string | null {
  if (
    Platform.OS !== "android"
    || Constants.expoConfig?.extra?.sideloadBuild !== true
    || !Application.applicationId
    || Application.applicationId !== Constants.expoConfig.android?.package
  ) {
    return null;
  }
  return Application.applicationId;
}

export function useAppUpdate(): AppUpdateController | undefined {
  const enabled = getSideloadPackageName() !== null;
  const [snapshot, setSnapshot] = useState<UpdateSnapshot>({
    status: "idle",
    release: null,
    progress: 0,
    error: null,
    dismissedVersionCode: null
  });
  const snapshotRef = useRef(snapshot);
  const checkingRef = useRef(false);

  const updateSnapshot = useCallback((patch: Partial<UpdateSnapshot>) => {
    const next = { ...snapshotRef.current, ...patch };
    snapshotRef.current = next;
    setSnapshot(next);
  }, []);

  const checkForUpdate = useCallback(async (force = false) => {
    if (!enabled || checkingRef.current) return;
    checkingRef.current = true;
    try {
      const currentVersionCode = Number(Application.nativeBuildVersion);
      if (!Number.isSafeInteger(currentVersionCode) || currentVersionCode < 0) {
        throw new Error("The installed Android version code is unavailable.");
      }

      if (!force) {
        let lastCheck = 0;
        try {
          lastCheck = Number(await SecureStore.getItemAsync(LAST_CHECK_KEY)) || 0;
        } catch (error) {
          console.warn("Could not read the app-update check timestamp", error);
        }
        if (Date.now() - lastCheck < SIX_HOURS_MS) {
          try {
            const cachedRelease = await SecureStore.getItemAsync(LAST_RELEASE_KEY);
            if (cachedRelease === "none") {
              updateSnapshot({
                status: "idle",
                release: null,
                progress: 0,
                error: null
              });
              return;
            }
            if (cachedRelease) {
              const parsed: unknown = JSON.parse(cachedRelease);
              if (!isAppRelease(parsed) || new URL(parsed.apkUrl).protocol !== "https:") {
                throw new Error("Cached release metadata is invalid.");
              }
              const dismissedVersionCode = Number(
                await SecureStore.getItemAsync(DISMISSED_VERSION_KEY)
              ) || snapshotRef.current.dismissedVersionCode;
              const available = parsed.latestVersionCode > currentVersionCode;
              const forced = currentVersionCode < parsed.minSupportedVersionCode;
              const dismissed = dismissedVersionCode === parsed.latestVersionCode && !forced;
              updateSnapshot({
                status: available && !dismissed ? "available" : "idle",
                release: available ? parsed : null,
                progress: 0,
                error: null,
                dismissedVersionCode
              });
              return;
            }
          } catch (error) {
            console.warn("Could not restore cached app-update metadata", error);
          }
        }
      }

      const versionUrl = new URL("/app/version?channel=sideload", API_BASE_URL);
      if (versionUrl.protocol !== "https:") {
        throw new Error("App updates require an HTTPS version endpoint.");
      }

      const response = await fetch(versionUrl.toString(), {
        headers: { Accept: "application/json" }
      });
      if (response.status === 404) {
        updateSnapshot({
          status: "idle",
          release: null,
          progress: 0,
          error: null
        });
        try {
          await SecureStore.setItemAsync(LAST_RELEASE_KEY, "none");
          await SecureStore.setItemAsync(LAST_CHECK_KEY, String(Date.now()));
        } catch (error) {
          console.warn("Could not save the app-update check timestamp", error);
        }
        return;
      }
      if (!response.ok) {
        throw new Error(`Update check failed with HTTP ${response.status}.`);
      }

      const payload: unknown = await response.json();
      const data = payload && typeof payload === "object"
        ? (payload as { data?: unknown }).data
        : undefined;
      if (!isAppRelease(data)) {
        throw new Error("The update server returned invalid release metadata.");
      }
      if (new URL(data.apkUrl).protocol !== "https:") {
        throw new Error("The update server returned a non-HTTPS APK URL.");
      }

      try {
        await SecureStore.setItemAsync(LAST_RELEASE_KEY, JSON.stringify(data));
        await SecureStore.setItemAsync(LAST_CHECK_KEY, String(Date.now()));
      } catch (error) {
        console.warn("Could not save the app-update check timestamp", error);
      }

      if (data.latestVersionCode <= currentVersionCode) {
        updateSnapshot({
          status: "idle",
          release: null,
          progress: 0,
          error: null
        });
        return;
      }

      let storedDismissedVersionCode = snapshotRef.current.dismissedVersionCode;
      try {
        storedDismissedVersionCode = Number(
          await SecureStore.getItemAsync(DISMISSED_VERSION_KEY)
        ) || storedDismissedVersionCode;
      } catch (error) {
        console.warn("Could not read the dismissed app-update version", error);
      }
      updateSnapshot({
        status: storedDismissedVersionCode === data.latestVersionCode
          && currentVersionCode >= data.minSupportedVersionCode ? "idle" : "available",
        release: data,
        progress: 0,
        error: null,
        dismissedVersionCode: storedDismissedVersionCode
      });
    } catch (error) {
      updateSnapshot({ status: "error", error: getErrorMessage(error) });
    } finally {
      checkingRef.current = false;
    }
  }, [enabled, updateSnapshot]);

  useEffect(() => {
    if (!enabled) return;

    const installedVersionCode = Number(Application.nativeBuildVersion);
    if (Number.isSafeInteger(installedVersionCode)) {
      try {
        const cache = new Directory(Paths.cache);
        for (const entry of cache.list()) {
          const match = entry.name.match(/^pinglet-update-(\d+)-[a-f0-9]{64}\.apk$/i);
          if (
            entry instanceof File
            && match
            && Number(match[1]) <= installedVersionCode
          ) {
            entry.delete();
          }
        }
      } catch (error) {
        console.warn("Could not clean up previously installed APK files", error);
      }
    }

    void checkForUpdate();
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") return;
      if (snapshotRef.current.status === "installing") {
        updateSnapshot({ status: "downloaded", error: null });
      }
      void checkForUpdate();
    });

    return () => subscription.remove();
  }, [enabled, checkForUpdate, updateSnapshot]);

  const download = useCallback(async () => {
    const release = snapshotRef.current.release;
    if (!enabled || !release) return;

    const file = apkFileForRelease(release);
    updateSnapshot({ status: "downloading", progress: 0, error: null });
    try {
      const apkUrl = new URL(release.apkUrl);
      if (apkUrl.protocol !== "https:") {
        throw new Error("APK downloads must use HTTPS.");
      }

      if (file.exists) {
        const cachedHash = file.size === release.sizeBytes
          ? await file.digest("SHA-256")
          : "";
        if (cachedHash.toLowerCase() === release.sha256.toLowerCase()) {
          updateSnapshot({ status: "downloaded", progress: 1, error: null });
          return;
        }
        file.delete();
      }

      const downloaded = await File.downloadFileAsync(apkUrl.toString(), file, {
        idempotent: true,
        onProgress: ({ bytesWritten, totalBytes }) => {
          const progress = totalBytes > 0
            ? Math.min(1, bytesWritten / totalBytes)
            : 0;
          updateSnapshot({ progress });
        }
      });
      if (downloaded.size !== release.sizeBytes) {
        throw new Error("The downloaded APK size does not match the published release.");
      }
      const digest = await downloaded.digest("SHA-256");
      if (digest.toLowerCase() !== release.sha256.toLowerCase()) {
        downloaded.delete();
        throw new Error("The APK failed SHA-256 verification and was deleted.");
      }

      updateSnapshot({ status: "downloaded", progress: 1, error: null });
    } catch (error) {
      let cleanupError: unknown;
      if (file.exists) {
        try {
          file.delete();
        } catch (deleteError) {
          cleanupError = deleteError;
        }
      }
      const message = getErrorMessage(error);
      updateSnapshot({
        status: "error",
        error: cleanupError
          ? `${message} The incomplete APK could not be removed, so it will not be installed.`
          : message
      });
    }
  }, [enabled, updateSnapshot]);

  const install = useCallback(async () => {
    const release = snapshotRef.current.release;
    if (!enabled || !release) return;

    const file = apkFileForRelease(release);
    updateSnapshot({ status: "installing", error: null });
    try {
      if (!file.exists || file.size !== release.sizeBytes) {
        throw new Error("The verified APK is no longer available. Download it again.");
      }
      const digest = await file.digest("SHA-256");
      if (digest.toLowerCase() !== release.sha256.toLowerCase()) {
        file.delete();
        throw new Error("The APK failed SHA-256 verification and was deleted.");
      }
      const contentUri = file.contentUri;
      if (!contentUri.startsWith("content://")) {
        throw new Error("Android did not provide a secure content URI for this APK.");
      }

      const IntentLauncher = await import("expo-intent-launcher");
      await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
        data: contentUri,
        type: APK_MIME_TYPE,
        flags: INSTALL_PERMISSION_FLAG
      });
      updateSnapshot({ status: "downloaded", error: null });
    } catch (error) {
      updateSnapshot({
        status: "error",
        error: getErrorMessage(error)
      });
    }
  }, [enabled, updateSnapshot]);

  const openInstallSettings = useCallback(async () => {
    const packageName = getSideloadPackageName();
    if (!packageName) return;
    try {
      const IntentLauncher = await import("expo-intent-launcher");
      await IntentLauncher.startActivityAsync(
        "android.settings.MANAGE_UNKNOWN_APP_SOURCES",
        { data: `package:${packageName}` }
      );
      if (snapshotRef.current.status === "installing") {
        updateSnapshot({ status: "downloaded" });
      }
    } catch (error) {
      updateSnapshot({ status: "error", error: getErrorMessage(error) });
    }
  }, [updateSnapshot]);

  const dismiss = useCallback(() => {
    const release = snapshotRef.current.release;
    if (
      !release
      || Number(Application.nativeBuildVersion) < release.minSupportedVersionCode
    ) return;
    updateSnapshot({
      status: "idle",
      dismissedVersionCode: release.latestVersionCode,
      error: null
    });
    void SecureStore.setItemAsync(
      DISMISSED_VERSION_KEY,
      String(release.latestVersionCode)
    ).catch((error) => {
      console.warn("Could not save the dismissed app-update version", error);
    });
  }, [updateSnapshot]);

  if (!enabled) return undefined;

  const release = snapshot.release;
  const currentVersionCode = Number(Application.nativeBuildVersion);
  const forced = !!release
    && currentVersionCode < release.minSupportedVersionCode;

  return {
    status: snapshot.status,
    release,
    progress: snapshot.progress,
    error: snapshot.error,
    forced,
    checkForUpdate,
    download,
    install,
    openInstallSettings,
    dismiss
  };
}
