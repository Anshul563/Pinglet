import { createContext, useContext, type ReactNode } from "react";
import { useAppUpdate, type AppUpdateController } from "@/hooks/useAppUpdate";

/**
 * Shares the single app-update controller with the update modal, the
 * notification bridge, and the notifications screen. The updater owns a
 * native download task, so it must not be instantiated more than once.
 */
const AppUpdateContext = createContext<AppUpdateController | null>(null);

export function AppUpdateProvider({ children }: { children: ReactNode }) {
  const update = useAppUpdate();
  return (
    <AppUpdateContext.Provider value={update ?? null}>
      {children}
    </AppUpdateContext.Provider>
  );
}

export function useAppUpdateController(): AppUpdateController | null {
  return useContext(AppUpdateContext);
}
