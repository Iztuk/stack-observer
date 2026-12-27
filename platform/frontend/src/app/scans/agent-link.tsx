import { apiFetch } from "../../lib/api";
import { useEffect, useState } from "react";
import { ArrowRightIcon } from "lucide-react";
import { Link } from "react-router";
import { Button, buttonVariants } from "@/components/ui/button";

type AgentResult = { agentId: string | null; error: string | null };

export function ScanAgentLink({ sbomId }: { sbomId: string }) {
  const [result, setResult] = useState<AgentResult | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch(`/api/sboms/${encodeURIComponent(sbomId)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(`Request failed (${response.status})`);
        const data: unknown = await response.json();
        if (
          !data ||
          typeof data !== "object" ||
          !("agent_id" in data) ||
          typeof data.agent_id !== "string" ||
          !data.agent_id
        )
          throw new Error("SBOM response did not include an agent ID");
        return data.agent_id;
      })
      .then((agentId) => {
        if (!controller.signal.aborted) setResult({ agentId, error: null });
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setResult({
            agentId: null,
            error:
              cause instanceof Error ? cause.message : "Could not load agent",
          });
      });
    return () => controller.abort();
  }, [sbomId, retry]);

  if (!result)
    return (
      <p className="text-sm text-muted-foreground">Loading associated agent…</p>
    );
  if (!result.agentId)
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-2 text-sm text-destructive"
      >
        <span>
          Could not load associated agent: {result.error || "Unknown error"}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setResult(null);
            setRetry((value) => value + 1);
          }}
        >
          Try again
        </Button>
      </div>
    );
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      <Link
        to={`/agents/${encodeURIComponent(result.agentId)}`}
        className={buttonVariants({ variant: "outline" })}
      >
        View agent <ArrowRightIcon className="size-4" />
      </Link>
    </div>
  );
}
