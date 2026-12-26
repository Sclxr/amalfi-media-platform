import Link from "next/link";

export function ForbiddenState() {
  return (
    <main className="mx-auto flex min-h-[50vh] max-w-lg flex-col justify-center px-2">
      <p className="text-sm font-medium text-primary">403</p>
      <h1 className="mt-2 text-3xl font-semibold">You cannot open this page</h1>
      <p className="mt-3 text-muted-foreground">This account is signed in, but it does not have permission for this screen.</p>
      <Link className="mt-6 text-sm font-medium text-primary" href="/admin">
        Back to Today
      </Link>
    </main>
  );
}
