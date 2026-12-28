export default function PortalLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="h-10 w-48 animate-pulse rounded-xl bg-accent" />
      <div className="h-4 w-72 animate-pulse rounded-lg bg-accent" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-40 animate-pulse rounded-2xl bg-accent" />
        <div className="h-40 animate-pulse rounded-2xl bg-accent" />
      </div>
      <p className="text-sm text-muted-foreground">Loading…</p>
    </div>
  );
}
