import type { StageNode } from "../types";

type Props = {
  nodes: readonly StageNode[];
  currentIndex: number;
  scope?: "assessment" | "preparation";
  appearance?: "standard" | "soft";
};

/** Read-only navigation context. Stage changes remain owned by the runtime. */
export function AssessmentPositionStrip({ nodes, currentIndex, scope = "assessment", appearance = "standard" }: Props) {
  const current = nodes[currentIndex];
  if (!current || nodes.length === 0) return null;
  const preparation = scope === "preparation";
  const soft = preparation || appearance === "soft";

  const positions = [
    { label: "Previous", node: nodes[currentIndex - 1] },
    { label: "You are here", node: current, current: true },
    { label: "Next", node: nodes[currentIndex + 1] },
  ];

  return (
    <nav aria-label={preparation ? "Where you are in the preparation" : "Where you are in the assessment"} className={soft ? "bg-background px-5 py-5 sm:px-8 sm:py-6" : "border-b border-border bg-card"}>
      <div className={soft ? "mx-auto max-w-7xl rounded-xl border border-primary/20 bg-primary/5 px-4 py-4 sm:px-6 sm:py-5" : "mx-auto max-w-6xl px-4 py-3 sm:px-6"}>
        <p className={`${soft ? "mb-3" : "mb-2"} text-xs font-medium tabular-nums text-muted-foreground`}>
          {preparation ? "Preparation" : "Page"} {currentIndex + 1} of {nodes.length}
        </p>
        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {positions.map(({ label, node, current: isCurrent }) => (
            <li
              key={label}
              aria-current={isCurrent ? "step" : undefined}
              className={`min-w-0 rounded-md border px-3 py-3 sm:px-4 ${isCurrent ? `order-first border-primary sm:order-none ${soft ? "bg-primary text-primary-foreground" : "bg-primary/10"}` : `border-border ${soft ? "bg-card" : "bg-background"}`}`}
            >
              <span className={`block text-[11px] font-medium ${isCurrent && soft ? "text-primary-foreground/85" : "text-muted-foreground"}`}>{label}</span>
              <span className={`mt-0.5 block break-words text-xs font-semibold leading-5 sm:text-sm ${isCurrent && soft ? "text-primary-foreground" : isCurrent ? "text-foreground" : "text-muted-foreground"}`}>
                {node?.title ?? (label === "Previous" ? (preparation ? "Start of preparation" : "Start of assessment") : (preparation ? "Assessed section" : "Assessment complete"))}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  );
}
