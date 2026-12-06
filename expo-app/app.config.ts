import type { ExpoConfig } from "expo/config";
import appJson from "./app.json";

const sideloadBuild = process.env.SIDELOAD_BUILD === "true";

export default (): ExpoConfig => {
  const { expo } = appJson;
  const { permissions = [], ...android } = expo.android;

  return {
    ...expo,
    android: {
      ...android,
      permissions: sideloadBuild
        ? [...new Set([...permissions, "android.permission.REQUEST_INSTALL_PACKAGES"])]
        : permissions.filter((permission) => permission !== "android.permission.REQUEST_INSTALL_PACKAGES")
    },
    extra: {
      ...expo.extra,
      sideloadBuild
    }
  };
};
