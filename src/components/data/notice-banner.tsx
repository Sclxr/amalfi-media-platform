export function NoticeBanner({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="rounded-md border border-border px-4 py-3 text-sm">
      {children}
    </p>
  );
}
