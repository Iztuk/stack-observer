import { useEffect, type ReactNode } from "react";
import { redirectToLogin } from "../../lib/api";
import { useAuth } from "./auth-context";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { enabled, loading, authenticated, error } = useAuth();

  useEffect(() => {
    if (!loading && enabled && !authenticated && !error) redirectToLogin();
  }, [enabled, loading, authenticated, error]);

  if (
    loading ||
    (enabled && !authenticated && !error && !sessionStorage.getItem("oidc-login-attempted"))
  )
    return (
      <div className="grid min-h-svh place-items-center text-sm text-muted-foreground">
        Loading…
      </div>
    );
  if (error)
    return (
      <div className="grid min-h-svh place-items-center text-sm text-muted-foreground">
        {error}
      </div>
    );
  if (enabled && !authenticated)
    return (
      <div className="grid min-h-svh place-items-center text-sm text-muted-foreground">
        Authentication unavailable
      </div>
    );
  return children;
}
