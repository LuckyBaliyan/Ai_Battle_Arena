import { useState } from "react";
import { DashboardHeader } from "@/components/analytics/DashboardHeader";
import { Button, type ButtonAsyncStatus } from "@/components/ui/button";

const ALL_STATES: ButtonAsyncStatus[] = ["idle", "loading", "success", "error"];

// Demonstrates a real network request against /api/health to drive live Button async states.
function triggerHealthRequest(shouldFail: boolean): Promise<void> {
  const url = shouldFail ? "/api/__nonexistent_button_probe__" : "/api/health";
  return fetch(url).then((res) => {
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
  });
}

// Renders all states of the unified Button component for visual approval before app-wide rollout.
export function ButtonStatesPage() {
  const [syncClicks, setSyncClicks] = useState(0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <DashboardHeader />

      <main className="mx-auto max-w-4xl space-y-10 px-6 py-10">
        <div className="space-y-1.5 border-b border-border pb-5">
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Component Approval · /states/button
          </p>
          <h1 className="font-heading text-2xl font-bold tracking-tight">
            Button States &amp; Interactions
          </h1>
          <p className="text-xs text-muted-foreground">
            Two variants (normal, destructive) using existing theme tokens, top highlight, shading, press scale, and real-request async transitions.
          </p>
        </div>

        {/* Interactive Async & Sync Demos */}
        <section className="space-y-4 rounded-2xl border border-border bg-card p-6">
          <h2 className="font-heading text-sm font-semibold">
            Interactive Transitions (Real Request &amp; Sync)
          </h2>
          <div className="flex flex-wrap items-center gap-4">
            <Button
              variant="normal"
              successText="Saved"
              onClick={() => triggerHealthRequest(false)}
            >
              Save changes
            </Button>

            <Button
              variant="normal"
              errorText="Failed"
              onClick={() => triggerHealthRequest(true)}
            >
              Trigger error
            </Button>

            <Button
              variant="destructive"
              successText="Deleted"
              onClick={() => triggerHealthRequest(false)}
            >
              Delete battle
            </Button>

            <Button
              variant="destructive"
              errorText="Cannot cancel"
              onClick={() => triggerHealthRequest(true)}
            >
              Cancel fail
            </Button>

            <Button
              variant="normal"
              onClick={() => setSyncClicks((n) => n + 1)}
            >
              Close dialog ({syncClicks})
            </Button>
          </div>
        </section>

        {/* Static State Matrix */}
        {(["normal", "destructive"] as const).map((variant) => (
          <section
            key={variant}
            className="space-y-4 rounded-2xl border border-border bg-card p-6"
          >
            <h2 className="font-heading text-sm font-semibold capitalize">
              {variant} Variant — All States
            </h2>
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-5">
              {ALL_STATES.map((st) => (
                <div key={st} className="space-y-2">
                  <span className="block font-mono text-[11px] text-muted-foreground">
                    {st}
                  </span>
                  <Button variant={variant} status={st}>
                    Label
                  </Button>
                </div>
              ))}
              <div className="space-y-2">
                <span className="block font-mono text-[11px] text-muted-foreground">
                  disabled
                </span>
                <Button variant={variant} disabled>
                  Label
                </Button>
              </div>
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
