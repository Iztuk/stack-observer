const loginUrl = "/api/auth/login";
let refreshPromise: Promise<boolean> | null = null;
let refreshVersion = 0;
let redirecting = false;
let authenticationEnabled = false;
let renewalFailed = false;

export function setAuthenticationEnabled(enabled: boolean) {
  authenticationEnabled = enabled;
  if (!enabled) renewalFailed = false;
}

export function redirectToLogin() {
  if (redirecting || sessionStorage.getItem("oidc-login-attempted")) return;
  redirecting = true;
  sessionStorage.setItem("oidc-login-attempted", "true");
  window.location.assign(loginUrl);
}

function refreshToken(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
    })
      .then((response) => {
        if (response.status === 401) {
          renewalFailed = true;
          return false;
        }
        if (!response.ok) throw new Error(`Token refresh failed (${response.status})`);
        renewalFailed = false;
        refreshVersion += 1;
        return true;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  if (refreshPromise) await refreshPromise;
  const version = refreshVersion;
  const options = { ...init, credentials: "include" as const };
  let response = await fetch(input, options);

  if (authenticationEnabled && response.status === 401) {
    const renewed = !renewalFailed && (version !== refreshVersion || (await refreshToken()));
    if (!renewed) {
      redirectToLogin();
      return response;
    }
    response = await fetch(input, options);
    if (response.status === 401) redirectToLogin();
  }

  if (response.ok) {
    renewalFailed = false;
    sessionStorage.removeItem("oidc-login-attempted");
  }
  return response;
}
