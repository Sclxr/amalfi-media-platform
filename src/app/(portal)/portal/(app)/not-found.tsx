import Link from "next/link";

export default function PortalNotFound() {
  return (
    <main className="mx-auto flex min-h-[50vh] max-w-lg flex-col justify-center px-2" data-testid="portal-not-found">
      <p className="text-sm font-medium text-primary">404</p>
      <h1 className="mt-2 text-3xl font-semibold">That page is not available</h1>
      <p className="mt-3 text-muted-foreground">The address may be wrong, or this record is no longer on file.</p>
      <Link className="mt-6 text-sm font-medium text-primary" href="/portal">
        Back to portal
      </Link>
    </main>
  );
}
