import { ArrowRightIcon, RefreshCwIcon } from "lucide-react";
import { Link } from "react-router";
import { InfiniteTableViewport } from "@/components/infinite-table-viewport";
import { useInfiniteApiList } from "@/components/use-infinite-api-list";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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

type Sbom = {
  id: string;
  agent_id: string;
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

export function AgentSboms({ agentId }: { agentId: string }) {
  const {
    rows: matchingRows,
    loading,
    hasMore,
    error,
    loadMore,
    reload,
    retryLoad,
  } = useInfiniteApiList<Sbom>("/api/sboms", 25, agentId);
  // The API filter searches several fields, so keep only SBOMs owned by this agent.
  const rows = matchingRows.filter((row) => row.agent_id === agentId);

  return (
    <Card className="flex h-[30rem] min-h-0 min-w-0 max-w-full flex-col">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Associated SBOMs</CardTitle>
          <CardDescription>
            Software bills of materials submitted by this agent.
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={reload} disabled={loading}>
          <RefreshCwIcon className="size-4" /> Refresh
        </Button>
      </CardHeader>
      <CardContent className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        <InfiniteTableViewport
          label="Associated SBOMs"
          itemCount={matchingRows.length}
          hasMore={hasMore && !error}
          loading={loading}
          onLoadMore={loadMore}
        >
          <Table className="min-w-[680px]">
            <TableHeader>
              <TableRow>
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
              {loading && matchingRows.length === 0 ? (
                Array.from({ length: 5 }, (_, index) => (
                  <TableRow key={index}>
                    <TableCell colSpan={5}>
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : rows.length ? (
                rows.map((row) => (
                  <TableRow key={row.id} className="group">
                    <TableCell className="font-medium">
                      <span
                        className="block max-w-56 truncate"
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
                        aria-label={`View SBOM ${row.id}`}
                      >
                        View <ArrowRightIcon className="size-4" />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="h-28 text-center text-muted-foreground"
                  >
                    {hasMore
                      ? "Checking for associated SBOMs…"
                      : "No SBOMs associated with this agent."}
                  </TableCell>
                </TableRow>
              )}
              {loading && matchingRows.length > 0 && (
                <TableRow>
                  <TableCell colSpan={5}>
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
            <span>Could not load associated SBOMs: {error}</span>
            <Button variant="outline" size="sm" onClick={retryLoad}>
              Try again
            </Button>
          </div>
        )}
        <span role="status" className="text-sm text-muted-foreground">
          {rows.length.toLocaleString()} associated SBOM
          {rows.length === 1 ? "" : "s"}
          {loading
            ? " · Loading more…"
            : hasMore && !error
              ? " · More available"
              : ""}
        </span>
      </CardContent>
    </Card>
  );
}
