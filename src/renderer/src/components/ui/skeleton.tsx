import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// Plain CSS shimmer so the route fallback does not pull framer-motion into
// the entry chunk.
function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("relative overflow-hidden rounded-md bg-muted", className)}
      {...props}
    >
      <span
        aria-hidden="true"
        className="skeleton-shimmer pointer-events-none absolute inset-0"
      />
    </div>
  );
}

export { Skeleton };
