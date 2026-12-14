export function ExplorationInactiveCard({ title }: { title: string }) {
  return (
    <div aria-hidden="true" className="pointer-events-none select-none rounded-md border border-border bg-muted/20 p-4 opacity-70">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <div className="mt-3 space-y-2 blur-[2px]">
        <div className="h-2.5 w-4/5 rounded-full bg-muted-foreground/20" />
        <div className="h-2.5 w-3/5 rounded-full bg-muted-foreground/20" />
      </div>
    </div>
  );
}
