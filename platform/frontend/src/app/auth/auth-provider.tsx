import { useEffect, useState, type ReactNode } from "react";
import { apiFetch, setAuthenticationEnabled } from "../../lib/api";
import { AuthContext, type AuthState } from "./auth-context";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthState>({
    enabled: null,
    loading: true,
    authenticated: false,
    user: null,
    error: null,
  });

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        const config = await fetch("/api/auth/config", { credentials: "include" });
        // The backend registers this route only when authentication is enabled.
        if (config.status === 404) {
          if (config.headers.get("Content-Type")?.includes("text/html"))
            throw new Error("The API returned HTML. Serve the app and /api from the same origin.");
          setAuthenticationEnabled(false);
          if (active)
            setAuth({ enabled: false, loading: false, authenticated: false, user: null, error: null });
          return;
        }
        if (!config.ok)
          throw new Error(`Authentication configuration failed (${config.status})`);
        if (!config.headers.get("Content-Type")?.includes("application/json"))
          throw new Error("The API returned HTML. Serve the app and /api from the same origin.");
        const { enabled } = (await config.json()) as { enabled: boolean };
        if (!enabled) {
          setAuthenticationEnabled(false);
          if (active)
            setAuth({ enabled: false, loading: false, authenticated: false, user: null, error: null });
          return;
        }

        setAuthenticationEnabled(true);
        const response = await apiFetch("/api/users/me");
        if (response.ok) {
          const user = (await response.json()) as NonNullable<AuthState["user"]>;
          if (active)
            setAuth({ enabled: true, loading: false, authenticated: true, user, error: null });
          return;
        }
        if (response.status !== 401)
          throw new Error(`Authentication check failed (${response.status})`);
        if (active)
          setAuth({ enabled: true, loading: false, authenticated: false, user: null, error: null });
      } catch (cause) {
        if (active)
          setAuth({
            enabled: null,
            loading: false,
            authenticated: false,
            user: null,
            error: cause instanceof Error ? cause.message : "Authentication unavailable",
          });
      }
    }

    void initialize();
    return () => {
      active = false;
    };
  }, []);

  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}
