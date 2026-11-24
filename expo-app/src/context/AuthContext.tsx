import React, { useEffect } from "react";
import { useAuthStore } from "@/stores/authStore";

export type { AuthUser, AuthTokens } from "@/stores/authStore";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const hydrate = useAuthStore((s) => s.hydrate);
  useEffect(() => {
    hydrate();
  }, [hydrate]);
  return <>{children}</>;
}

export { useAuth } from "@/stores/authStore";