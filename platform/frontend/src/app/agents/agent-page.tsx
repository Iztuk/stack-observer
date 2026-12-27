import { apiFetch } from "../../lib/api";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftIcon,
  CheckIcon,
  CopyIcon,
  KeyRoundIcon,
  PencilIcon,
  RefreshCwIcon,
  Trash2Icon,
} from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { DashboardShell } from "@/components/dashboard-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDatabaseTimestamp } from "@/src/lib/format-database-timestamp";
import { AgentForm, type AgentValues } from "./agent-form";
import { agentResponseError } from "./agent-api";
import { AgentSboms } from "./agent-sboms";

type Agent = {
  id: string;
  name: string;
  mode: "persistent" | "oneshot" | null;
  version: string | null;
  enabled: boolean;
  created_at: string;
  last_seen: string | null;
};

type Result = {
  id: string;
  refresh: number;
  agent: Agent | null;
  error: string | null;
};

export default function AgentPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { agentId = "" } = useParams<{ agentId: string }>();
  const registration = location.state as {
    registeredAgentId?: unknown;
    token?: unknown;
  } | null;
  const justRegistered = registration?.registeredAgentId === agentId;
  const registrationToken =
    justRegistered && typeof registration?.token === "string"
      ? registration.token
      : "";
  const [issuedToken, setIssuedToken] = useState<{
    agentId: string;
    token: string;
  } | null>(null);
  const tokenToShow =
    issuedToken?.agentId === agentId ? issuedToken.token : registrationToken;
  const tokenWasRegenerated = issuedToken?.agentId === agentId;
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteBlocked, setDeleteBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [confirmGenerate, setConfirmGenerate] = useState(false);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const tokenCardRef = useRef<HTMLDivElement>(null);
  const loading = result?.id !== agentId || result.refresh !== refresh;
  const agent = loading ? null : result?.agent;

  useEffect(() => {
    if (issuedToken?.agentId === agentId)
      tokenCardRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
  }, [issuedToken, agentId]);

  async function copyToken() {
    try {
      await navigator.clipboard.writeText(tokenToShow);
      setCopied(true);
      setCopyError(null);
    } catch {
      setCopyError("Could not copy the token. Select and copy it manually.");
    }
  }

  async function generateToken() {
    setTokenBusy(true);
    setTokenError(null);
    try {
      const response = await apiFetch(
        `/api/agents/${encodeURIComponent(agentId)}/generate-token`,
        { method: "POST" },
      );
      if (!response.ok)
        throw await agentResponseError(response, "Token generation");
      const data: unknown = await response.json();
      if (
        !data ||
        typeof data !== "object" ||
        !("token" in data) ||
        typeof data.token !== "string" ||
        !data.token
      )
        throw new Error("The server did not return a token.");
      setIssuedToken({ agentId, token: data.token });
      setCopied(false);
      setCopyError(null);
      setConfirmGenerate(false);
    } catch (cause) {
      setTokenError(
        cause instanceof Error ? cause.message : "Could not generate a token",
      );
    } finally {
      setTokenBusy(false);
    }
  }

  async function update(values: AgentValues) {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const response = await apiFetch(
        `/api/agents/${encodeURIComponent(agentId)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(values),
        },
      );
      if (!response.ok) throw await agentResponseError(response, "Update");
      setEditing(false);
      setRefresh((value) => value + 1);
      setNotice("Agent updated.");
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : "Could not update agent",
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setActionError(null);
    setDeleteBlocked(false);
    setNotice(null);
    try {
      const response = await apiFetch(
        `/api/agents/${encodeURIComponent(agentId)}`,
        { method: "DELETE" },
      );
      if (response.status === 409) {
        setDeleteBlocked(true);
        throw new Error(
          "This agent has associated SBOMs and cannot be deleted. Disable it to stop future submissions.",
        );
      }
      if (!response.ok) throw await agentResponseError(response, "Deletion");
      navigate("/agents");
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : "Could not delete agent",
      );
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    apiFetch(`/api/agents/${encodeURIComponent(agentId)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            response.status === 404
              ? "Agent not found."
              : `Request failed (${response.status})`,
          );
        const data: unknown = await response.json();
        if (
          !data ||
          typeof data !== "object" ||
          !("id" in data) ||
          data.id !== agentId
        )
          throw new Error("Unexpected API response");
        return data as Agent;
      })
      .then((agent) => {
        if (!controller.signal.aborted)
          setResult({ id: agentId, refresh, agent, error: null });
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setResult({
            id: agentId,
            refresh,
            agent: null,
            error:
              cause instanceof Error ? cause.message : "Unable to load agent",
          });
      });
    return () => controller.abort();
  }, [agentId, refresh]);

  return (
    <DashboardShell title="Agent details">
      <div className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <Link
              to="/agents"
              className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ArrowLeftIcon className="size-4" /> Back to Agents
            </Link>
            <h2
              className="truncate text-2xl font-semibold tracking-tight"
              title={agent?.name}
            >
              {agent?.name || (loading ? "Loading agent…" : "Agent details")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Registration and activity details for this agent.
            </p>
          </div>
          <Button
            variant="outline"
            disabled={loading || busy || tokenBusy}
            onClick={() => {
              setNotice(null);
              setRefresh((value) => value + 1);
            }}
          >
            <RefreshCwIcon className="size-4" /> Refresh
          </Button>
        </div>
        {(justRegistered || tokenWasRegenerated) && (
          <Card
            ref={tokenCardRef}
            className="min-w-0 scroll-mt-6 border border-amber-500/40 bg-amber-500/5"
          >
            <CardHeader>
              <CardTitle>
                {tokenWasRegenerated ? "New agent token" : "Agent registered"}
              </CardTitle>
              <CardDescription>
                {tokenToShow
                  ? "Save this token now. The agent details API does not return it later."
                  : "The registration response did not include a token."}
              </CardDescription>
            </CardHeader>
            {tokenToShow && (
              <CardContent className="space-y-3">
                <div className="flex min-w-0 flex-wrap items-center gap-3">
                  <code
                    className="min-w-0 flex-1 select-all break-all rounded-lg border bg-background p-3 font-mono text-sm"
                    aria-label="Agent token"
                  >
                    {tokenToShow}
                  </code>
                  <Button variant="outline" onClick={copyToken}>
                    {copied ? (
                      <CheckIcon className="size-4" />
                    ) : (
                      <CopyIcon className="size-4" />
                    )}
                    {copied ? "Copied" : "Copy token"}
                  </Button>
                </div>
                {copyError && (
                  <p role="alert" className="text-sm text-destructive">
                    {copyError}
                  </p>
                )}
              </CardContent>
            )}
          </Card>
        )}
        {notice && (
          <p
            role="status"
            className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm"
          >
            {notice}
          </p>
        )}
        {loading ? (
          <Skeleton className="h-64 w-full rounded-xl" />
        ) : result?.error ? (
          <Card>
            <CardContent className="space-y-3 py-6" role="alert">
              <p className="font-medium text-destructive">
                Could not load this agent
              </p>
              <p className="text-sm text-muted-foreground">{result.error}</p>
              <Button
                variant="outline"
                onClick={() => setRefresh((value) => value + 1)}
              >
                Try again
              </Button>
            </CardContent>
          </Card>
        ) : agent ? (
          <>
            <Card className="min-w-0">
              <CardHeader className="flex flex-row items-center justify-between gap-3">
                <div>
                  <CardTitle>Overview</CardTitle>
                  <CardDescription>
                    Details recorded by the platform.
                  </CardDescription>
                </div>
                <Badge variant={agent.enabled ? "secondary" : "outline"}>
                  {agent.enabled ? "Enabled" : "Disabled"}
                </Badge>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
                  {(
                    [
                      ["Name", agent.name],
                      [
                        "Mode",
                        agent.mode === "oneshot"
                          ? "One-shot"
                          : agent.mode === "persistent"
                            ? "Persistent"
                            : "Not reported yet",
                      ],
                      ["Version", agent.version || "—"],
                      ["Created", formatDatabaseTimestamp(agent.created_at)],
                      ["Last seen", formatDatabaseTimestamp(agent.last_seen)],
                      ["Agent ID", agent.id],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-xs font-medium text-muted-foreground">
                        {label}
                      </dt>
                      <dd className="mt-1 break-all text-sm font-medium">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
            <AgentSboms key={agent.id} agentId={agent.id} />
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle>Agent token</CardTitle>
                <CardDescription>
                  Generate a new token when the current one needs to be
                  replaced.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {confirmGenerate ? (
                  <>
                    <p className="text-sm">
                      Generating a new token replaces the current token. Save
                      the new token before leaving this page.
                    </p>
                    {tokenError && (
                      <p role="alert" className="text-sm text-destructive">
                        {tokenError}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={generateToken} disabled={tokenBusy}>
                        {tokenBusy ? "Generating…" : "Generate new token"}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setConfirmGenerate(false);
                          setTokenError(null);
                        }}
                        disabled={tokenBusy}
                      >
                        Cancel
                      </Button>
                    </div>
                  </>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setTokenError(null);
                      setConfirmGenerate(true);
                    }}
                    disabled={busy || editing || confirmDelete}
                  >
                    <KeyRoundIcon className="size-4" /> Generate new token
                  </Button>
                )}
              </CardContent>
            </Card>
            <Card className="min-w-0">
              <CardHeader className="gap-3 sm:flex sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Manage agent</CardTitle>
                  <CardDescription>
                    Update the agent settings or remove its registration.
                  </CardDescription>
                </div>
                {!editing && !confirmDelete && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      disabled={tokenBusy || confirmGenerate}
                      onClick={() => {
                        setActionError(null);
                        setNotice(null);
                        setEditing(true);
                      }}
                    >
                      <PencilIcon className="size-4" /> Edit
                    </Button>
                    <Button
                      variant="destructive"
                      disabled={tokenBusy || confirmGenerate}
                      onClick={() => {
                        setActionError(null);
                        setDeleteBlocked(false);
                        setNotice(null);
                        setConfirmDelete(true);
                      }}
                    >
                      <Trash2Icon className="size-4" /> Delete
                    </Button>
                  </div>
                )}
              </CardHeader>
              {editing && (
                <CardContent>
                  <AgentForm
                    key={agent.id}
                    initial={{ name: agent.name, enabled: agent.enabled }}
                    submitLabel="Save changes"
                    busy={busy}
                    error={actionError}
                    onSubmit={update}
                    onCancel={() => {
                      setActionError(null);
                      setEditing(false);
                    }}
                  />
                </CardContent>
              )}
              {confirmDelete && (
                <CardContent className="space-y-4">
                  <p className="text-sm">
                    Delete <strong>{agent.name}</strong>? Agents with associated
                    SBOMs cannot be deleted; disable the agent instead.
                  </p>
                  {actionError && (
                    <p role="alert" className="text-sm text-destructive">
                      {actionError}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {deleteBlocked ? (
                      <Button
                        variant="outline"
                        onClick={() => {
                          setActionError(null);
                          setConfirmDelete(false);
                          setEditing(true);
                        }}
                      >
                        Edit agent
                      </Button>
                    ) : (
                      <Button
                        variant="destructive"
                        onClick={remove}
                        disabled={busy}
                      >
                        {busy ? "Deleting…" : "Delete agent"}
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      onClick={() => {
                        setActionError(null);
                        setDeleteBlocked(false);
                        setConfirmDelete(false);
                      }}
                      disabled={busy}
                    >
                      Cancel
                    </Button>
                  </div>
                </CardContent>
              )}
            </Card>
          </>
        ) : null}
      </div>
    </DashboardShell>
  );
}
