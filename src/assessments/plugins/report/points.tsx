import { AlertTriangle, Check, X } from "lucide-react";
import type { PointTone, ReportPoint } from "@/lib/hiring-manager/report-points";
import { cn } from "@/lib/utils";

const TONES: Record<PointTone, { icon: typeof Check; mark: string; text: string }> = {
  good: { icon: Check, mark: "bg-success/15 text-success", text: "text-success" },
  weaker: { icon: AlertTriangle, mark: "bg-warning/15 text-warning", text: "text-warning" },
  bad: { icon: X, mark: "bg-destructive/15 text-destructive", text: "text-destructive" },
};

/** One thing they did well or need to work on. The symbol and words say what the colour does. */
export function Point({ point, from }: { point: ReportPoint; from?: string }) {
  const { icon: Icon, mark, text } = TONES[point.tone];
  return (
    <li className="grid min-w-0 grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3 break-inside-avoid">
      <span aria-hidden="true" className={cn("mt-px flex h-6 w-6 items-center justify-center rounded-full", mark)}><Icon className="h-3.5 w-3.5" strokeWidth={2.75} /></span>
      <div className="min-w-0 break-words">
        <p className="text-[0.9375rem] font-semibold leading-6 text-foreground">{point.title}</p>
        <p className="text-[0.875rem] leading-snug text-muted-foreground"><span className={cn("font-semibold", text)}>{point.label}</span>{from ? ` in ${from}` : ""}</p>
        {point.evidence ? <p className="mt-1 text-[0.9375rem] leading-normal text-foreground">{point.evidence}</p> : null}
        {point.question ? <p className="mt-1.5 text-[0.9375rem] leading-normal text-muted-foreground"><span className="font-semibold text-foreground">Ask: </span>{point.question}</p> : null}
      </div>
    </li>
  );
}

export function PointList({ points, className }: { points: readonly (ReportPoint & { from?: string })[]; className?: string }) {
  return <ul className={cn("grid gap-5", className)}>{points.map((point, index) => <Point key={`${point.id}-${index}`} point={point} from={point.from} />)}</ul>;
}
