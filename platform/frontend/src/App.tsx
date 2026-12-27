import { lazy, Suspense, useEffect } from "react";
import { useTheme } from "next-themes";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { AuthProvider } from "./app/auth/auth-provider";
import { ProtectedRoute } from "./app/auth/protected-route";

const DashboardPage = lazy(() => import("./app/dashboard/page"));
const SbomsPage = lazy(() => import("./app/sboms/page"));
const PackagesPage = lazy(() => import("./app/packages/page"));
const PackageDetailPage = lazy(() => import("./app/packages/detail-page"));
const SbomDetailPage = lazy(() => import("./app/sboms/detail-page"));
const ScansPage = lazy(() => import("./app/scans/page"));
const ScanDetailPage = lazy(() => import("./app/scans/detail-page"));
const AgentsPage = lazy(() => import("./app/agents/page"));
const AgentPage = lazy(() => import("./app/agents/agent-page"));
const NewAgentPage = lazy(() => import("./app/agents/new-page"));

function ThemeColorMeta() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (resolvedTheme) {
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute(
          "content",
          resolvedTheme === "dark" ? "#000000" : "#ffffff",
        );
    }
  }, [resolvedTheme]);

  return null;
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ThemeColorMeta />
        <Suspense
          fallback={
            <div className="grid min-h-svh place-items-center text-sm text-muted-foreground">
              Loading…
            </div>
          }
        >
          <ProtectedRoute>
            <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/sboms" element={<SbomsPage />} />
              <Route path="/packages" element={<PackagesPage />} />
              <Route path="/packages/:packageId" element={<PackageDetailPage />} />
              <Route path="/sboms/:sbomId" element={<SbomDetailPage />} />
              <Route path="/scans" element={<ScansPage />} />
              <Route path="/scans/:scanId" element={<ScanDetailPage />} />
              <Route path="/agents" element={<AgentsPage />} />
              <Route path="/agents/new" element={<NewAgentPage />} />
              <Route path="/agents/:agentId" element={<AgentPage />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </ProtectedRoute>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
