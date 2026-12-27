import { apiFetch } from "../../lib/api";
import { useState } from "react";
import { ArrowLeftIcon } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { DashboardShell } from "@/components/dashboard-shell";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AgentForm, type AgentValues } from "./agent-form";
import { agentResponseError } from "./agent-api";

export default function NewAgentPage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function register(values: AgentValues) {
    setBusy(true);
    setError(null);
    try {
      const response = await apiFetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!response.ok)
        throw await agentResponseError(response, "Registration");
      const data: unknown = await response.json();
      if (
        !data ||
        typeof data !== "object" ||
        !("id" in data) ||
        typeof data.id !== "string" ||
        !data.id
      )
        throw new Error("The server did not return an agent ID.");
      const token =
        "token" in data && typeof data.token === "string" ? data.token : "";
      navigate(`/agents/${encodeURIComponent(data.id)}`, {
        state: { registeredAgentId: data.id, token },
      });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not register agent",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <DashboardShell title="Register agent">
      <div className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6">
        <div>
          <Link
            to="/agents"
            className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <ArrowLeftIcon className="size-4" /> Back to Agents
          </Link>
          <h2 className="text-2xl font-semibold tracking-tight">
            Register agent
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Add an agent to the platform.
          </p>
        </div>
        <Card className="w-full max-w-2xl">
          <CardHeader>
            <CardTitle>Agent details</CardTitle>
            <CardDescription>
              Give the agent a name. Its mode is determined by its
              configuration.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AgentForm
              initial={{ name: "", enabled: true }}
              submitLabel="Register agent"
              busy={busy}
              error={error}
              onSubmit={register}
              onCancel={() => navigate("/agents")}
            />
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
