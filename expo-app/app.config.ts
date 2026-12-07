import type { ConfigContext, ExpoConfig } from "expo/config";

const sideloadBuild = process.env.SIDELOAD_BUILD === "true";

export default ({ config }: ConfigContext): ExpoConfig => {
  const { permissions = [], ...android } = config.android ?? {};

  return {
    ...config,
    android: {
      ...android,
      permissions: sideloadBuild
        ? [...new Set([...permissions, "android.permission.REQUEST_INSTALL_PACKAGES"])]
        : permissions.filter(
            (permission) => permission !== "android.permission.REQUEST_INSTALL_PACKAGES"
          ),
    },
    extra: {
      ...config.extra,
      sideloadBuild,
    },
  } as ExpoConfig;
};
