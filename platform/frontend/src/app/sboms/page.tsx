import { useState } from "react";
import { ArrowRightIcon, RefreshCwIcon, SearchIcon } from "lucide-react";
import { Link } from "react-router";
import { formatDatabaseTimestamp } from "@/src/lib/format-database-timestamp";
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

type Sbom = {
  id: string;
  agent_id: string;
  agent_name?: string;
  scan_target: string;
  status: string;
  received_at: string;
  processed_at: string | null;
};

function statusVariant(status: string) {
  if (status === "failed") return "destructive" as const;
  if (status === "completed") return "secondary" as const;
  return "outline" as const;
}

export default function SbomsPage() {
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
  } = useInfiniteApiList<Sbom>("/api/sboms", 25, query);

  return (
    <DashboardShell title="SBOMs">
      <div className="flex h-full min-h-0 min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex shrink-0 flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">SBOMs</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Software bills of materials received by the platform.
            </p>
          </div>
          <Button variant="outline" onClick={reload} disabled={loading}>
            <RefreshCwIcon className="size-4" /> Refresh
          </Button>
        </div>

        <Card className="min-h-0 min-w-0 max-w-full flex-1">
          <CardHeader className="gap-4 sm:flex sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>All SBOMs</CardTitle>
            </div>
            <div className="relative w-full sm:max-w-xs">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Filter SBOMs"
                placeholder="Filter SBOMs…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="h-9 pl-9"
              />
            </div>
          </CardHeader>
          <CardContent className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
            <InfiniteTableViewport
              key={activeFilter}
              label="SBOMs"
              itemCount={rows.length}
              hasMore={hasMore && !error}
              loading={loading}
              onLoadMore={loadMore}
            >
              <Table className="min-w-[860px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Agent</TableHead>
                    <TableHead>Scan target</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Received</TableHead>
                    <TableHead>Processed</TableHead>
                    <TableHead className="sticky right-0 z-10 w-24 bg-card text-right">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && rows.length === 0 ? (
                    Array.from({ length: 5 }, (_, index) => (
                      <TableRow key={index}>
                        <TableCell colSpan={6}>
                          <Skeleton className="h-5 w-full" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : rows.length ? (
                    rows.map((row) => (
                      <TableRow key={row.id} className="group">
                        <TableCell className="font-medium">
                          <span
                            className="block max-w-44 truncate"
                            title={row.agent_name || row.agent_id}
                          >
                            <Link
                              to={`/agents/${encodeURIComponent(row.agent_id)}`}
                              className="text-primary hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                            >
                              {row.agent_name || row.agent_id}
                            </Link>
                          </span>
                        </TableCell>
                        <TableCell>
                          <span
                            className="block max-w-48 truncate"
                            title={row.scan_target}
                          >
                            {row.scan_target}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusVariant(row.status)}>
                            {row.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {formatDatabaseTimestamp(row.received_at)}
                        </TableCell>
                        <TableCell>
                          {formatDatabaseTimestamp(row.processed_at)}
                        </TableCell>
                        <TableCell className="sticky right-0 z-10 bg-card text-right group-hover:bg-muted/50">
                          <Link
                            to={`/sboms/${encodeURIComponent(row.id)}`}
                            className={buttonVariants({
                              variant: "outline",
                              size: "sm",
                            })}
                            aria-label={`View SBOM from agent ${row.agent_name || row.agent_id}`}
                          >
                            View <ArrowRightIcon className="size-4" />
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="h-28 text-center text-muted-foreground"
                      >
                        {activeFilter
                          ? "No SBOMs match this filter."
                          : "No SBOMs found."}
                      </TableCell>
                    </TableRow>
                  )}
                  {loading && rows.length > 0 && (
                    <TableRow>
                      <TableCell colSpan={6}>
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
                <span>Could not load SBOMs: {error}</span>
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
