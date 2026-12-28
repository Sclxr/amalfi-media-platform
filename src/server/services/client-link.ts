import "server-only";
import { normalizeEmail } from "@/lib/email";
import { prisma } from "@/server/db/prisma";

type ProfileUser = { id: string; email: string; name: string; emailVerified: boolean };

/**
 * Create or attach a Client only after mailbox proof.
 * An unverified email never claims or creates a client by itself.
 */
export async function ensureClientProfile(user: ProfileUser) {
  if (!user.emailVerified) return null;
  const linked = await prisma.client.findUnique({ where: { userId: user.id }, select: { id: true } });
  if (linked) return linked.id;
  const email = normalizeEmail(user.email);
  if (!email) return null;
  const matches = await prisma.client.findMany({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, userId: true },
  });
  if (matches.length === 1 && !matches[0]?.userId) {
    await prisma.client.update({ where: { id: matches[0].id }, data: { userId: user.id } });
    return matches[0].id;
  }
  if (matches.length > 0) return null;
  const [firstName, ...rest] = (user.name || "Client").trim().split(/\s+/);
  const created = await prisma.client.create({
    data: {
      userId: user.id,
      firstName: firstName || "Client",
      lastName: rest.join(" "),
      email,
    },
  });
  return created.id;
}

/** Drop passwords and sessions that existed before the mailbox was proven. */
export async function revokeUnprovenCredentials(userId: string) {
  await prisma.account.deleteMany({ where: { userId, providerId: "credential" } });
  await prisma.session.deleteMany({ where: { userId } });
}
