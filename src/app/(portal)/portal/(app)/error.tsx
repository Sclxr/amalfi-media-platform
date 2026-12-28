"use client";

import Link from "next/link";

export default function PortalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg space-y-4 py-12">
      <p className="text-sm font-medium text-primary">Error</p>
      <h1 className="text-3xl font-semibold">This page could not be loaded</h1>
      <p className="text-muted-foreground">Try again. If it keeps failing, go back to the portal home.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="inline-flex min-h-12 items-center rounded-xl border border-border px-4 text-sm font-medium" onClick={() => reset()}>
          Try again
        </button>
        <Link className="inline-flex min-h-12 items-center text-sm font-medium text-primary" href="/portal">
          Back to portal
        </Link>
      </div>
    </div>
  );
}
