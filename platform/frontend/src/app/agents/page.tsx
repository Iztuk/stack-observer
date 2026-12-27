import { useState } from "react";
import {
  ArrowRightIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
} from "lucide-react";
import { Link } from "react-router";
import { DashboardShell } from "@/components/dashboard-shell";
import { InfiniteTableViewport } from "@/components/infinite-table-viewport";
import { useInfiniteApiList } from "@/components/use-infinite-api-list";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDatabaseTimestamp } from "@/src/lib/format-database-timestamp";

type Agent = {
  id: string;
  name: string;
  mode: "persistent" | "oneshot" | null;
  version: string | null;
  enabled: boolean;
  created_at: string;
  last_seen: string | null;
  total_rows: number;
};

export default function AgentsPage() {
  const [query, setQuery] = useState("");
  const {
    rows,
    total,
    loading,
    hasMore,
    error,
    activeFilter,
    loadMore,
    reload,
    retryLoad,
  } = useInfiniteApiList<Agent>("/api/agents", 25, query);

  return (
    <DashboardShell title="Agents">
      <div className="flex h-full min-h-0 min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex shrink-0 flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Agents</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Manage agents registered with the platform.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={reload} disabled={loading}>
              <RefreshCwIcon className="size-4" /> Refresh
            </Button>
            <Link to="/agents/new" className={buttonVariants()}>
              <PlusIcon className="size-4" /> Register agent
            </Link>
          </div>
        </div>
        <Card className="min-h-0 min-w-0 max-w-full flex-1">
          <CardHeader className="gap-4 sm:flex sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>All agents</CardTitle>
            <div className="relative w-full sm:max-w-xs">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Filter agents"
                placeholder="Filter agents…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="h-9 pl-9"
              />
            </div>
          </CardHeader>
          <CardContent className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
            <InfiniteTableViewport
              key={activeFilter}
              label="Agents"
              itemCount={rows.length}
              hasMore={hasMore && !error}
              loading={loading}
              onLoadMore={loadMore}
            >
              <Table className="min-w-[830px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead>Version</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Last seen</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="sticky right-0 z-10 w-24 bg-card text-right">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && rows.length === 0 ? (
                    Array.from({ length: 5 }, (_, index) => (
                      <TableRow key={index}>
                        <TableCell colSpan={7}>
                          <Skeleton className="h-5 w-full" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : rows.length ? (
                    rows.map((agent) => (
                      <TableRow key={agent.id} className="group">
                        <TableCell className="font-medium">
                          <span
                            className="block max-w-48 truncate"
                            title={agent.name}
                          >
                            {agent.name}
                          </span>
                        </TableCell>
                        <TableCell>
                          {agent.mode === "oneshot"
                            ? "One-shot"
                            : agent.mode === "persistent"
                              ? "Persistent"
                              : "—"}
                        </TableCell>
                        <TableCell>{agent.version || "—"}</TableCell>
                        <TableCell>
                          <Badge
                            variant={agent.enabled ? "secondary" : "outline"}
                          >
                            {agent.enabled ? "Enabled" : "Disabled"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {formatDatabaseTimestamp(agent.last_seen)}
                        </TableCell>
                        <TableCell>
                          {formatDatabaseTimestamp(agent.created_at)}
                        </TableCell>
                        <TableCell className="sticky right-0 z-10 bg-card text-right group-hover:bg-muted/50">
                          <Link
                            to={`/agents/${encodeURIComponent(agent.id)}`}
                            className={buttonVariants({
                              variant: "outline",
                              size: "sm",
                            })}
                            aria-label={`View agent ${agent.name}`}
                          >
                            View <ArrowRightIcon className="size-4" />
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="h-28 text-center text-muted-foreground"
                      >
                        {activeFilter
                          ? "No agents match this filter."
                          : "No agents registered yet."}
                      </TableCell>
                    </TableRow>
                  )}
                  {loading && rows.length > 0 && (
                    <TableRow>
                      <TableCell colSpan={7}>
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </InfiniteTableViewport>
            {error && (
              <div
                role="alert"
                className="flex flex-wrap items-center gap-3 text-sm text-destructive"
              >
                <span>Could not load agents: {error}</span>
                <Button variant="outline" size="sm" onClick={retryLoad}>
                  Try again
                </Button>
              </div>
            )}
            <div className="shrink-0 text-sm text-muted-foreground">
              <span role="status">
                {rows.length.toLocaleString()}
                {total === null
                  ? " loaded"
                  : ` of ${total.toLocaleString()} loaded`}
                {loading
                  ? " · Loading more…"
                  : !hasMore && !error
                    ? " · All records loaded"
                    : ""}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
