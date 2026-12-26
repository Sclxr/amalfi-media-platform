"use client";

export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg space-y-4 py-12">
      <p className="text-sm font-medium text-primary">Error</p>
      <h1 className="text-3xl font-semibold">This page could not be loaded</h1>
      <p className="text-muted-foreground">Try again. If it keeps failing, go back to Today and open the listing from there.</p>
      <button type="button" className="inline-flex min-h-12 items-center rounded-xl border border-border px-4 text-sm font-medium" onClick={() => reset()}>
        Try again
      </button>
    </div>
  );
}
