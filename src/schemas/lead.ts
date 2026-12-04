import { z } from "zod";
import { normalizeEmail } from "@/lib/email";

export const LEAD_STATUSES = [
  "NEW",
  "CONTACTED",
  "ENGAGED",
  "QUALIFIED",
  "NURTURE",
  "CONVERTED",
  "LOST",
  "DO_NOT_CONTACT",
] as const;

const optionalText = (max: number) => z.string().trim().max(max).optional().default("");

export const leadFormSchema = z
  .object({
    firstName: optionalText(80),
    lastName: optionalText(80),
    email: optionalText(200),
    phone: optionalText(40),
    brokerageId: optionalText(80),
    sourceId: optionalText(80),
    status: z.enum(LEAD_STATUSES).default("NEW"),
    city: optionalText(80),
    nextFollowUpAt: optionalText(40),
    tags: z.string().trim().max(200).optional().default(""),
  })
  .superRefine((value, ctx) => {
    const rawEmail = value.email.trim();
    if (rawEmail && !z.string().email().safeParse(rawEmail).success) {
      ctx.addIssue({ code: "custom", path: ["email"], message: "Enter a valid email." });
    }
    if (!value.firstName && !value.lastName && !value.phone) {
      ctx.addIssue({
        code: "custom",
        path: ["firstName"],
        message: "Enter a first name, last name, or phone number.",
      });
    }
  })
  .transform((value) => {
    const email = normalizeEmail(value.email);
    const valid = email !== null && z.string().email().safeParse(email).success;
    return { ...value, email: valid ? email : null };
  });

/** Blank and whitespace emails are stored as null, never as an empty string. */
export function storedLeadEmail(email: string | null | undefined) {
  const normalized = normalizeEmail(email);
  const valid = normalized !== null && z.string().email().safeParse(normalized).success;
  const stored = valid ? normalized : null;
  return { email: stored, emailNormalized: stored };
}

export const leadNoteSchema = z.object({
  summary: z.string().trim().min(1, "Write a note before saving").max(2000),
});

export type LeadFormValues = z.infer<typeof leadFormSchema>;
