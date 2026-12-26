import "server-only";
import type { LeadStatus, Prisma } from "@prisma/client";
import { normalizeEmail } from "@/lib/email";

export class IdentityConflictError extends Error {
  readonly otherLeadId: string;
  readonly clientId: string;

  constructor(message: string, input: { otherLeadId: string; clientId: string }) {
    super(message);
    this.name = "IdentityConflictError";
    this.otherLeadId = input.otherLeadId;
    this.clientId = input.clientId;
  }
}

export type RealtorLinkInput = {
  id: string;
  clientId: string | null;
  email: string | null;
  emailNormalized: string | null;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  brokerageId: string | null;
  convertedAt: Date | null;
  status: LeadStatus;
};

function realtorLabel(lead: { firstName: string | null; lastName: string | null; email: string | null }) {
  const name = `${lead.firstName ?? ""} ${lead.lastName ?? ""}`.trim();
  return name || lead.email || "another realtor";
}

async function markConverted(tx: Prisma.TransactionClient, lead: RealtorLinkInput, clientId: string, email: string | null) {
  const keepClosed = lead.status === "LOST" || lead.status === "DO_NOT_CONTACT";
  await tx.lead.update({
    where: { id: lead.id },
    data: {
      clientId,
      email: lead.email ?? email,
      emailNormalized: lead.emailNormalized ?? email,
      convertedAt: lead.convertedAt ?? new Date(),
      status: keepClosed ? lead.status : "CONVERTED",
    },
  });
}

/**
 * Links one realtor to one portal client.
 * Never reassigns a client that already belongs to a different realtor.
 */
export async function linkRealtorToClient(
  tx: Prisma.TransactionClient,
  lead: RealtorLinkInput,
  fallbackEmail: string | null,
): Promise<string | null> {
  if (lead.clientId) {
    await markConverted(tx, lead, lead.clientId, normalizeEmail(lead.email) ?? fallbackEmail);
    return lead.clientId;
  }
  const email = normalizeEmail(lead.email) ?? fallbackEmail;
  if (!email) return null;

  const existing = await tx.client.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });
  const clientId = existing
    ? existing.id
    : (
        await tx.client.create({
          data: {
            firstName: lead.firstName?.trim() || "Realtor",
            lastName: lead.lastName?.trim() || "Contact",
            email,
            phone: lead.phone,
            brokerageId: lead.brokerageId,
          },
        })
      ).id;

  const owner = await tx.lead.findFirst({
    where: { clientId, id: { not: lead.id } },
    select: { id: true, firstName: true, lastName: true, email: true },
  });
  if (owner) {
    throw new IdentityConflictError(
      `That email already belongs to ${realtorLabel(owner)}. Open that realtor to continue, or change this realtor's email. Nothing was reassigned.`,
      { otherLeadId: owner.id, clientId },
    );
  }

  await markConverted(tx, lead, clientId, email);
  return clientId;
}

export async function leadIdForClient(tx: Prisma.TransactionClient, clientId: string) {
  const lead = await tx.lead.findFirst({
    where: { clientId, deletedAt: null },
    select: { id: true },
  });
  return lead?.id ?? null;
}

export function identityErrorMessage(error: unknown) {
  if (error instanceof IdentityConflictError) return error.message;
  return null;
}
