import * as React from "react";
import { cn } from "@/lib/utils";

// Renders a pulsing placeholder skeleton block during loading states.
export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-xl bg-border/60", className)}
      {...props}
    />
  );
}
