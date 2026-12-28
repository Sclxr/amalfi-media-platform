/** Prefer the trusted proxy address. Never take the client-controlled leftmost X-Forwarded-For hop. */
export function trustedClientIp(headers: { get(name: string): string | null } | undefined): string {
  const realIp = headers?.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = headers?.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    const trustedHop = hops[hops.length - 1];
    if (trustedHop) return trustedHop;
  }
  return "unknown";
}
