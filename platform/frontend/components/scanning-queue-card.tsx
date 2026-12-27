import { apiFetch } from "@/src/lib/api";
import { useEffect, useState } from "react";
import { RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const statuses = ["Pending", "Completed", "Failed"] as const;
type Status = (typeof statuses)[number];
type Counts = Record<Status, number>;

const statusColors: Record<Status, string> = {
  Pending: "bg-amber-500",
  Completed: "bg-emerald-500",
  Failed: "bg-red-500",
};

function emptyCounts(): Counts {
  return { Pending: 0, Completed: 0, Failed: 0 };
}

function parseSummary(data: unknown): Counts {
  if (data === null) return emptyCounts();
  if (!Array.isArray(data)) throw new Error("Unexpected API response");

  const counts = emptyCounts();
  for (const row of data) {
    if (!row || typeof row !== "object") throw new Error("Unexpected API response");
    const { status, instance_count: count } = row;
    if (typeof status !== "string" || typeof count !== "number" || !Number.isSafeInteger(count) || count < 0)
      throw new Error("Unexpected API response");
    const label = statuses.find((item) => item.toLowerCase() === status.toLowerCase());
    if (label) counts[label] = count;
  }
  return counts;
}

export function ScanningQueueCard({ days }: { days: 7 | 30 | 90 }) {
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{
    days: number;
    refresh: number;
    counts: Counts;
    error: string | null;
  } | null>(null);
  const loading = result?.days !== days || result?.refresh !== refresh;
  const counts = !loading && !result?.error ? result?.counts : null;

  useEffect(() => {
    const controller = new AbortController();
    apiFetch(`/api/sboms/queue-summary?days=${days}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Request failed (${response.status})`);
        return parseSummary(await response.json());
      })
      .then((counts) => {
        if (!controller.signal.aborted) setResult({ days, refresh, counts, error: null });
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setResult({
            days,
            refresh,
            counts: emptyCounts(),
            error: cause instanceof Error ? cause.message : "Unable to load scanning queue",
          });
        }
      });
    return () => controller.abort();
  }, [days, refresh]);

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <CardTitle>Scanning queue</CardTitle>
          <CardDescription>SBOMs received in the last {days} days.</CardDescription>
        </div>
        <Button variant="outline" size="sm" aria-label="Refresh scanning queue" disabled={loading} onClick={() => setRefresh((value) => value + 1)}>
          <RefreshCwIcon className="size-4" /> Refresh
        </Button>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 xl:grid-cols-1 2xl:grid-cols-3">
            {statuses.map((status) => <Skeleton key={status} className="h-28 rounded-lg" />)}
          </div>
        ) : result?.error ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 p-4 text-sm">
            <span>Could not load scanning queue: {result.error}</span>
            <Button variant="outline" size="sm" onClick={() => setRefresh((value) => value + 1)}>Try again</Button>
          </div>
        ) : counts ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 xl:grid-cols-1 2xl:grid-cols-3" role="list" aria-label="Scanning queue by status">
            {statuses.map((status) => (
              <div key={status} role="listitem" className="rounded-lg border p-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span className={`size-2.5 shrink-0 rounded-full ${statusColors[status]}`} />
                  {status}
                </div>
                <div className="mt-3 text-3xl font-semibold tabular-nums">{counts[status].toLocaleString()}</div>
              </div>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
