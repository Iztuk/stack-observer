import { apiFetch } from "../../lib/api";
import { useEffect, useState } from "react";
import { ArrowLeftIcon, RefreshCwIcon } from "lucide-react";
import { Link, useParams } from "react-router";
import { DashboardShell } from "@/components/dashboard-shell";
import { useInfiniteApiList } from "@/components/use-infinite-api-list";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  fetchVulnerabilitySeverity,
  totalVulnerabilities,
  type SeverityCounts,
} from "@/src/lib/vulnerability-severity";
import {
  PackageInformationCard,
  PackageSbomsTable,
  PackageSeverityCard,
  PackageSummaryCards,
  PackageVulnerabilitiesTable,
  type PackageRecord,
  type PackageSbomRow,
} from "./detail-sections";
import type { PackageFinding } from "./vulnerability-findings";

type Result = {
  id: string;
  refresh: number;
  record: PackageRecord | null;
  error: string | null;
};

type SeverityResult = {
  refresh: number;
  retry: number;
  counts: SeverityCounts | null;
  error: string | null;
};

function isPackageRecord(
  value: unknown,
  packageId: string,
): value is PackageRecord {
  if (value === null || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    record.id === packageId &&
    typeof record.name === "string" &&
    typeof record.version === "string" &&
    typeof record.type === "string" &&
    typeof record.language === "string" &&
    typeof record.purl === "string" &&
    typeof record.first_seen === "string" &&
    typeof record.last_seen === "string"
  );
}

function PackageDetail({ packageId }: { packageId: string }) {
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [severityRetry, setSeverityRetry] = useState(0);
  const [severityResult, setSeverityResult] = useState<SeverityResult | null>(
    null,
  );
  const [findingQuery, setFindingQuery] = useState("");
  const sboms = useInfiniteApiList<PackageSbomRow>(
    `/api/packages/${encodeURIComponent(packageId)}/sboms`,
    25,
  );
  const findingRows = useInfiniteApiList<PackageFinding>(
    `/api/packages/${encodeURIComponent(packageId)}/vulnerability-findings`,
    25,
    findingQuery,
  );
  const loading = result?.id !== packageId || result.refresh !== refresh;
  const record = loading ? null : result?.record;
  const severityLoading =
    severityResult?.refresh !== refresh ||
    severityResult.retry !== severityRetry;
  const currentSeverity = severityLoading ? null : severityResult?.counts;

  useEffect(() => {
    const controller = new AbortController();
    fetchVulnerabilitySeverity(controller.signal, packageId)
      .then((counts) => {
        if (!controller.signal.aborted)
          setSeverityResult({
            refresh,
            retry: severityRetry,
            counts,
            error: null,
          });
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setSeverityResult({
            refresh,
            retry: severityRetry,
            counts: null,
            error:
              cause instanceof Error
                ? cause.message
                : "Unable to load vulnerability summary",
          });
      });
    return () => controller.abort();
  }, [packageId, refresh, severityRetry]);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch(`/api/packages/${encodeURIComponent(packageId)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(
            response.status === 404
              ? "Package not found."
              : `Request failed (${response.status})`,
          );
        }
        const data: unknown = await response.json();
        if (!isPackageRecord(data, packageId))
          throw new Error("Unexpected API response");
        return data;
      })
      .then((record) => {
        if (!controller.signal.aborted)
          setResult({ id: packageId, refresh, record, error: null });
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setResult({
            id: packageId,
            refresh,
            record: null,
            error:
              cause instanceof Error ? cause.message : "Unable to load package",
          });
        }
      });
    return () => controller.abort();
  }, [packageId, refresh]);

  return (
    <DashboardShell title="Package details">
      <div className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <Link
              to="/packages"
              className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ArrowLeftIcon className="size-4" /> Back to Packages
            </Link>
            <h2 className="break-all text-2xl font-semibold tracking-tight">
              {record?.name ||
                (loading ? "Loading package…" : "Package details")}
            </h2>
          </div>
          <Button
            variant="outline"
            disabled={loading || sboms.loading || findingRows.loading}
            onClick={() => {
              setRefresh((value) => value + 1);
              sboms.reload();
              findingRows.reload();
            }}
          >
            <RefreshCwIcon className="size-4" /> Refresh
          </Button>
        </div>

        {loading ? (
          <div className="space-y-4" aria-label="Loading package details">
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 2 }, (_, index) => (
                <Skeleton key={index} className="h-36 rounded-xl" />
              ))}
            </div>
            <Skeleton className="h-64 w-full rounded-xl" />
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        ) : result?.error ? (
          <Card>
            <CardContent className="py-6">
              <div role="alert" className="space-y-3">
                <p className="font-medium text-destructive">
                  Could not load this package
                </p>
                <p className="text-sm text-muted-foreground">{result.error}</p>
                <Button
                  variant="outline"
                  onClick={() => setRefresh((value) => value + 1)}
                >
                  Try again
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : record ? (
          <>
            <PackageSummaryCards
              counts={{
                associatedSboms: sboms.total,
                vulnerabilities: currentSeverity
                  ? totalVulnerabilities(currentSeverity)
                  : null,
              }}
              vulnerabilitiesLoading={severityLoading}
            />
            {!severityLoading && severityResult?.error && (
              <div
                role="alert"
                className="flex flex-wrap items-center gap-3 text-sm text-destructive"
              >
                <span>
                  Could not load vulnerability summary: {severityResult.error}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSeverityRetry((value) => value + 1)}
                >
                  Try again
                </Button>
              </div>
            )}
            <PackageInformationCard record={record} />
            <PackageSeverityCard
              counts={currentSeverity ?? null}
              loading={severityLoading}
            />
            <PackageVulnerabilitiesTable
              rows={findingRows.rows}
              total={findingRows.total}
              loading={findingRows.loading}
              hasMore={findingRows.hasMore}
              error={findingRows.error}
              query={findingQuery}
              activeFilter={findingRows.activeFilter}
              onQueryChange={setFindingQuery}
              onLoadMore={findingRows.loadMore}
              onRetry={findingRows.retryLoad}
            />
            <PackageSbomsTable
              rows={sboms.rows}
              total={sboms.total}
              loading={sboms.loading}
              hasMore={sboms.hasMore}
              error={sboms.error}
              onLoadMore={sboms.loadMore}
              onRetry={sboms.retryLoad}
            />
          </>
        ) : null}
      </div>
    </DashboardShell>
  );
}

export default function PackageDetailPage() {
  const { packageId = "" } = useParams<{ packageId: string }>();
  return <PackageDetail key={packageId} packageId={packageId} />;
}
