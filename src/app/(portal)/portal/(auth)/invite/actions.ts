"use server";

import { headers } from "next/headers";
import { trustedClientIp } from "@/lib/client-ip";
import { normalizeEmail } from "@/lib/email";
import { consumeRateLimit } from "@/server/rate-limit";
import { getActor } from "@/server/auth/guards";
import { getEnv } from "@/server/env";
import { claimListingInvite, prepareInviteSignIn } from "@/server/services/invites";
import { prisma } from "@/server/db/prisma";

export async function preparePortalSignInCode(input: { email: string; invite?: string }) {
  const headerList = await headers();
  const ip = trustedClientIp(headerList);
  const email = normalizeEmail(input.email) ?? "";
  const env = getEnv();
  const max = env.APP_ENV === "production" || env.APP_ENV === "staging" ? 5 : 30;
  const decision = await consumeRateLimit(`otp-send:${email}:${ip}`, { windowMs: 15 * 60 * 1000, max });
  if (!decision.allowed) return { error: "Too many codes. Try again in a few minutes." as const };
  if (!email) return { error: "Enter a valid email." as const };
  if (input.invite) {
    const prepared = await prepareInviteSignIn(input.invite, email);
    if ("error" in prepared && prepared.error) return { error: prepared.error };
  }
  return { ok: true as const };
}

export async function claimListingInviteAction(input: { token: string; email?: string; password?: string }) {
  const headerList = await headers();
  const ip = trustedClientIp(headerList);
  const email = input.email?.trim().toLowerCase() ?? "";
  const env = getEnv();
  const max = env.APP_ENV === "production" || env.APP_ENV === "staging" ? 5 : 40;
  const decision = await consumeRateLimit(`invite:${email || "session"}:${ip}`, { windowMs: 15 * 60 * 1000, max });
  if (!decision.allowed) return { error: "Too many attempts. Try again in a few minutes." as const };

  if (input.password) {
    return { error: "Confirm your email with the sign-in code before claiming this invite." as const };
  }

  const actor = await getActor();
  if (!actor) return { error: "Sign in to claim this listing." as const };
  const account = await prisma.user.findUnique({
    where: { id: actor.id },
    select: { emailVerified: true },
  });
  if (!account?.emailVerified) {
    return { error: "Confirm your email before claiming this invite." as const };
  }
  const result = await claimListingInvite({
    token: input.token,
    user: { id: actor.id, email: actor.email, clientId: actor.clientId },
  });
  if ("error" in result) return { error: result.error };
  return { ok: true as const, already: result.already, next: result.next };
}
