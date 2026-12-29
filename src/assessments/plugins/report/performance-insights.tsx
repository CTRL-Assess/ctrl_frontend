import { pointsFrom } from "@/lib/hiring-manager/report-points";
import { PointList } from "./points";

/** What they did well and what to ask about, side by side. */
export function PerformanceInsights({ insights }: { insights: unknown }) {
  const points = pointsFrom(insights);
  if (!points.length) {
    return <p className="text-[0.9375rem] text-muted-foreground">There isn&apos;t enough detail to sum up strengths and areas to explore. You can still see the scores below.</p>;
  }
  const groups = [
    { title: "Strengths", none: "Nothing stood out as a strength.", points: points.filter(({ tone }) => tone === "good") },
    // The serious ones first.
    { title: "Areas to explore", none: "Nothing stood out as an area to explore.", points: [...points.filter(({ tone }) => tone === "bad"), ...points.filter(({ tone }) => tone === "weaker")] },
  ];
  return (
    <section aria-label="Strengths and areas to explore" className="grid items-start gap-x-10 gap-y-7 md:grid-cols-2">
      {groups.map((group) => (
        <div key={group.title} className="min-w-0">
          <h4 className="mb-3.5 text-[1.0625rem] font-semibold text-foreground">{group.title}</h4>
          {group.points.length ? <PointList points={group.points} /> : <p className="text-[0.9375rem] text-muted-foreground">{group.none}</p>}
        </div>
      ))}
    </section>
  );
}
