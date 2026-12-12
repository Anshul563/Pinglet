import { useCallback, useEffect, useRef, useState } from "react";
import * as Application from "expo-application";
import Constants from "expo-constants";
import {
  Directory,
  DownloadTask,
  File,
  Paths,
  type DownloadPauseState
} from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { AppState, Platform } from "react-native";
import { API_BASE_URL } from "@/lib/api";

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const UPDATE_POLL_INTERVAL_MS = 5 * 60 * 1000;
const LAST_CHECK_KEY = "app_update_last_check";
const LAST_RELEASE_KEY = "app_update_last_release";
const DISMISSED_VERSION_KEY = "app_update_dismissed_version";
const DOWNLOAD_STATE_KEY = "app_update_download_state";
const APK_MIME_TYPE = "application/vnd.android.package-archive";
const INSTALL_PERMISSION_FLAG = 1;
const DISK_SPACE_MARGIN_BYTES = 5 * 1024 * 1024;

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
  /** When the release was published, used to detect rebuilt same-version APKs. */
  createdAt?: number;
  notes: string[];
};

type UpdateSnapshot = {
  status: AppUpdateStatus;
  release: AppRelease | null;
  progress: number;
  error: string | null;
  dismissedVersionCode: number | null;
};

export type CheckForUpdateOptions = {
  /**
   * Allow a release whose version code matches the installed app to be shown.
   * Used when the user explicitly asks to update (for example from an app
   * update notification), so a rebuilt APK with the same version code can
   * still be reinstalled.
   */
  allowSameVersion?: boolean;
  /** Show a release even when the user previously dismissed it. */
  ignoreDismissed?: boolean;
};

export type AppUpdateCheckResult = {
  /** The release the check found, or null when there is nothing to install. */
  release: AppRelease | null;
  /** Set when the check itself failed (network, invalid metadata, ...). */
  error: string | null;
};

export type AppUpdateController = {
  status: AppUpdateStatus;
  release: AppRelease | null;
  progress: number;
  error: string | null;
  forced: boolean;
  checkForUpdate: (
    force?: boolean,
    options?: CheckForUpdateOptions
  ) => Promise<AppUpdateCheckResult>;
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
    && (release.createdAt === undefined
      || (Number.isInteger(release.createdAt) && (release.createdAt as number) > 0))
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

type SavedDownloadState = {
  versionCode: number;
  sha256: string;
  apkUrl: string;
  state: DownloadPauseState;
};

async function readSavedDownload(
  release: AppRelease,
  file: File
): Promise<DownloadPauseState | null> {
  try {
    const raw = await SecureStore.getItemAsync(DOWNLOAD_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedDownloadState>;
    const state = parsed.state;
    if (
      parsed.versionCode !== release.latestVersionCode
      || parsed.sha256?.toLowerCase() !== release.sha256.toLowerCase()
      || parsed.apkUrl !== release.apkUrl
      || !state
      || typeof state !== "object"
      || state.fileUri !== file.uri
      || typeof state.url !== "string"
    ) {
      return null;
    }
    return state;
  } catch (error) {
    console.warn("Could not restore the paused APK download", error);
    return null;
  }
}

async function persistPausedDownload(
  release: AppRelease,
  task: DownloadTask
): Promise<boolean> {
  try {
    if (task.state !== "paused") return false;
    const saved: SavedDownloadState = {
      versionCode: release.latestVersionCode,
      sha256: release.sha256.toLowerCase(),
      apkUrl: release.apkUrl,
      state: task.savable()
    };
    await SecureStore.setItemAsync(DOWNLOAD_STATE_KEY, JSON.stringify(saved));
    return true;
  } catch (error) {
    console.warn("Could not save the paused APK download", error);
    return false;
  }
}

async function clearSavedDownload(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(DOWNLOAD_STATE_KEY);
  } catch (error) {
    console.warn("Could not clear the paused APK download", error);
  }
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
  ) {
    return null;
  }
  return Application.applicationId;
}

// Allow for small clock differences between the device and the release server.
const SAME_VERSION_CLOCK_SKEW_MS = 2 * 60 * 1000;

/**
 * A release may share the installed version code when its APK was rebuilt for
 * the same version. Treat it as an update when it was published after the
 * installed package was last updated.
 */
async function isNewerSameVersionBuild(
  release: AppRelease,
  currentVersionCode: number
): Promise<boolean> {
  if (release.latestVersionCode !== currentVersionCode) return false;
  if (!release.createdAt) return false;
  try {
    const lastUpdate = await Application.getLastUpdateTimeAsync();
    return release.createdAt > lastUpdate.getTime() + SAME_VERSION_CLOCK_SKEW_MS;
  } catch (error) {
    console.warn("Could not read the app's last update time", error);
    return false;
  }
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
  const downloadTaskRef = useRef<DownloadTask | null>(null);

  const updateSnapshot = useCallback((patch: Partial<UpdateSnapshot>) => {
    const next = { ...snapshotRef.current, ...patch };
    snapshotRef.current = next;
    setSnapshot(next);
  }, []);

  const checkForUpdate = useCallback(async (
    force = false,
    options: CheckForUpdateOptions = {}
  ): Promise<AppUpdateCheckResult> => {
    if (!enabled) return { release: null, error: null };
    if (
      snapshotRef.current.status === "downloading"
      || snapshotRef.current.status === "installing"
    ) {
      // Never replace an in-flight download/install state with a fresh
      // background check; the active release is already known.
      return { release: snapshotRef.current.release, error: null };
    }
    if (checkingRef.current) {
      // A check is already running (for example the regular poll). Report the
      // currently known release instead of starting a second request.
      return { release: snapshotRef.current.release, error: null };
    }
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
              return { release: null, error: null };
            }
            if (cachedRelease) {
              const parsed: unknown = JSON.parse(cachedRelease);
              if (!isAppRelease(parsed) || new URL(parsed.apkUrl).protocol !== "https:") {
                throw new Error("Cached release metadata is invalid.");
              }
              const dismissedVersionCode = Number(
                await SecureStore.getItemAsync(DISMISSED_VERSION_KEY)
              ) || snapshotRef.current.dismissedVersionCode;
              const sameVersionNewer = await isNewerSameVersionBuild(
                parsed,
                currentVersionCode
              );
              const available = parsed.latestVersionCode > currentVersionCode
                || sameVersionNewer
                || (options.allowSameVersion
                  && parsed.latestVersionCode === currentVersionCode);
              const forced = currentVersionCode < parsed.minSupportedVersionCode;
              const dismissed = !options.ignoreDismissed
                && dismissedVersionCode === parsed.latestVersionCode
                && !forced;
              updateSnapshot({
                status: available && !dismissed ? "available" : "idle",
                release: available ? parsed : null,
                progress: 0,
                error: null,
                dismissedVersionCode
              });
              return { release: available && !dismissed ? parsed : null, error: null };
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
        void clearSavedDownload();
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
        return { release: null, error: null };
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

      const sameVersionNewer = await isNewerSameVersionBuild(
        data,
        currentVersionCode
      );
      const available = data.latestVersionCode > currentVersionCode
        || sameVersionNewer
        || (options.allowSameVersion
          && data.latestVersionCode === currentVersionCode);
      if (!available) {
        void clearSavedDownload();
        updateSnapshot({
          status: "idle",
          release: null,
          progress: 0,
          error: null
        });
        return { release: null, error: null };
      }

      let storedDismissedVersionCode = snapshotRef.current.dismissedVersionCode;
      try {
        storedDismissedVersionCode = Number(
          await SecureStore.getItemAsync(DISMISSED_VERSION_KEY)
        ) || storedDismissedVersionCode;
      } catch (error) {
        console.warn("Could not read the dismissed app-update version", error);
      }
      const forcedUpdate = currentVersionCode < data.minSupportedVersionCode;
      const dismissed = !options.ignoreDismissed
        && storedDismissedVersionCode === data.latestVersionCode
        && !forcedUpdate;
      updateSnapshot({
        status: dismissed ? "idle" : "available",
        release: data,
        progress: 0,
        error: null,
        dismissedVersionCode: storedDismissedVersionCode
      });
      return { release: dismissed ? null : data, error: null };
    } catch (error) {
      const message = getErrorMessage(error);
      if (!snapshotRef.current.release) {
        updateSnapshot({ status: "error", error: message });
      } else {
        // Keep an already available release visible; a failed background
        // re-check should not turn its Update button into a download retry.
        console.warn("App update check failed", error);
      }
      return { release: null, error: message };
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

    void checkForUpdate(true);
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") {
        const task = downloadTaskRef.current;
        if (
          snapshotRef.current.status === "downloading"
          && task?.state === "active"
        ) {
          // Resolve the pending download promise with null so it can record a
          // resumable pause state before the app is suspended.
          task.pause();
        }
        return;
      }
      if (snapshotRef.current.status === "installing") {
        updateSnapshot({ status: "downloaded", error: null });
      }
      void checkForUpdate(true);
    });
    const interval = setInterval(() => {
      if (AppState.currentState === "active") {
        void checkForUpdate(true);
      }
    }, UPDATE_POLL_INTERVAL_MS);

    return () => {
      const task = downloadTaskRef.current;
      if (task?.state === "active") task.pause();
      subscription.remove();
      clearInterval(interval);
    };
  }, [enabled, checkForUpdate, updateSnapshot]);

  const download = useCallback(async () => {
    const release = snapshotRef.current.release;
    if (
      !enabled
      || !release
      || snapshotRef.current.status === "downloading"
      || snapshotRef.current.status === "installing"
    ) return;

    const file = apkFileForRelease(release);
    updateSnapshot({ status: "downloading", progress: 0, error: null });
    try {
      const apkUrl = new URL(release.apkUrl);
      if (apkUrl.protocol !== "https:") {
        throw new Error("APK downloads must use HTTPS.");
      }

      let savedState: DownloadPauseState | null = null;
      if (file.exists) {
        const cachedHash = file.size === release.sizeBytes
          ? await file.digest("SHA-256")
          : "";
        if (cachedHash.toLowerCase() === release.sha256.toLowerCase()) {
          await clearSavedDownload();
          updateSnapshot({ status: "downloaded", progress: 1, error: null });
          return;
        }
        savedState = await readSavedDownload(release, file);
        if (!savedState) file.delete();
      }

      const remainingBytes = savedState
        ? Math.max(0, release.sizeBytes - file.size)
        : release.sizeBytes;
      const availableBytes = Paths.availableDiskSpace;
      if (
        Number.isFinite(availableBytes)
        && availableBytes > 0
        && availableBytes < remainingBytes + DISK_SPACE_MARGIN_BYTES
      ) {
        throw new Error(
          "There is not enough free storage to download this update. Free some space, then retry."
        );
      }

      const onProgress = ({
        bytesWritten,
        totalBytes
      }: {
        bytesWritten: number;
        totalBytes: number;
      }) => {
        const progress = totalBytes > 0
          ? Math.min(1, bytesWritten / totalBytes)
          : 0;
        updateSnapshot({ progress });
      };

      const task = savedState
        ? DownloadTask.fromSavable(savedState, { onProgress })
        : File.createDownloadTask(apkUrl.toString(), file, { onProgress });
      downloadTaskRef.current = task;

      const downloaded = savedState
        ? await task.resumeAsync()
        : await task.downloadAsync();
      if (!downloaded) {
        // The app backgrounded (or the task paused itself) before finishing.
        // Keep the partial file and its resume state for the next attempt.
        const saved = await persistPausedDownload(release, task);
        updateSnapshot({
          status: "available",
          error: saved
            ? null
            : "The download was paused. Tap Update to try again."
        });
        return;
      }
      if (downloaded.size !== release.sizeBytes) {
        throw new Error("The downloaded APK size does not match the published release.");
      }
      const digest = await downloaded.digest("SHA-256");
      if (digest.toLowerCase() !== release.sha256.toLowerCase()) {
        await clearSavedDownload();
        downloaded.delete();
        throw new Error("The APK failed SHA-256 verification and was deleted.");
      }

      await clearSavedDownload();
      updateSnapshot({ status: "downloaded", progress: 1, error: null });
    } catch (error) {
      await clearSavedDownload();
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
    } finally {
      downloadTaskRef.current = null;
    }
  }, [enabled, updateSnapshot]);

  const install = useCallback(async () => {
    const release = snapshotRef.current.release;
    if (
      !enabled
      || !release
      || snapshotRef.current.status === "installing"
    ) return;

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
