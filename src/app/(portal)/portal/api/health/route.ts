import { prisma } from "@/server/db/prisma";

/** Public probe. Keep the body to `{ ok: true }` or `{ ok: false }` with no extra data. */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
