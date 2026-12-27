import { useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { ScanningQueueCard } from "@/components/scanning-queue-card";
import { VulnerabilitySeverityCard } from "@/components/vulnerability-severity-card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function Page() {
  const [days, setDays] = useState<7 | 30 | 90>(7);

  return (
    <DashboardShell title="Dashboard">
      <div className="flex min-w-0 flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Overview</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Scanning activity in the past {days} days. Vulnerability counts
              reflect current open findings.
            </p>
          </div>
          <Select
            value={String(days)}
            onValueChange={(value) => {
              const nextDays = Number(value);
              if (nextDays === 7 || nextDays === 30 || nextDays === 90)
                setDays(nextDays);
            }}
          >
            <SelectTrigger
              aria-label="Dashboard date range"
              className="min-w-36"
            >
              <SelectValue>{days} days</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">Last 7 days</SelectItem>
              <SelectItem value="30">Last 30 days</SelectItem>
              <SelectItem value="90">Last 90 days</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(19rem,0.85fr)_minmax(0,1.65fr)]">
          <ScanningQueueCard days={days} />
          <VulnerabilitySeverityCard />
        </div>
      </div>
    </DashboardShell>
  );
}
