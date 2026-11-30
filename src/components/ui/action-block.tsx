import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ActionBlockProps {
  title: ReactNode;
  /** The evidence: real figures, never "your portfolio needs attention". */
  detail?: ReactNode;
  action?: ReactNode;
  /** A list under the heading (the dashboard inbox). Not set in mono. */
  children?: ReactNode;
  className?: string;
}

/**
 * The loud half of Callout. At most one per screen — it is the thing the
 * dashboard exists to show, and it sits above the charts, not below them.
 */
export function ActionBlock({
  title,
  detail,
  action,
  children,
  className,
}: ActionBlockProps) {
  return (
    <div className={cn("rounded-lg border border-border bg-bg-card shadow-card", className)}>
      <div className="min-w-0">
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-4">
          <div className="min-w-0 grow">
            <div className="text-heading text-text-primary">{title}</div>
            {detail ? (
              <div className="mt-1 font-mono text-num-sm tabular text-text-secondary">
                {detail}
              </div>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
        {children ? <div className="px-3 pb-3">{children}</div> : null}
      </div>
    </div>
  );
}
