import "server-only";
import { prisma } from "@/server/db/prisma";
import type { RateLimitRule } from "@/lib/rate-limit";

/** Shared Postgres limiter. Keys are prefixed so they do not collide with Better Auth rows. */
export async function consumeRateLimit(key: string, rule: RateLimitRule, now = Date.now()) {
  const namespaced = `amalfi:${key}`;
  return prisma.$transaction(async (tx) => {
    const current = await tx.rateLimit.findUnique({ where: { key: namespaced } });
    if (!current || now - Number(current.lastRequest) >= rule.windowMs) {
      await tx.rateLimit.upsert({
        where: { key: namespaced },
        create: { key: namespaced, count: 1, lastRequest: BigInt(now) },
        update: { count: 1, lastRequest: BigInt(now) },
      });
      return { allowed: true, remaining: rule.max - 1 };
    }
    if (current.count >= rule.max) {
      return { allowed: false, remaining: 0 };
    }
    const next = current.count + 1;
    await tx.rateLimit.update({
      where: { key: namespaced },
      data: { count: next },
    });
    return { allowed: true, remaining: rule.max - next };
  });
}
