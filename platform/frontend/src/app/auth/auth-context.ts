import { createContext, useContext } from "react";

export type AuthState = {
  enabled: boolean | null;
  loading: boolean;
  authenticated: boolean;
  user: {
    username: string;
    first_name: string;
    last_name: string;
  } | null;
  error: string | null;
};

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used within AuthProvider");
  return auth;
}
