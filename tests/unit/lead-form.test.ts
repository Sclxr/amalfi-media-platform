import { describe, expect, it } from "vitest";
import { realtorContactLine } from "@/lib/realtor-contact";
import { leadFormSchema, storedLeadEmail } from "@/schemas/lead";

describe("lead form email", () => {
  it("accepts a realtor with no email", () => {
    const parsed = leadFormSchema.safeParse({ firstName: "Marcus", lastName: "Hale", email: "", phone: "" });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.email).toBeNull();
  });

  it("accepts a phone with no name and no email", () => {
    const parsed = leadFormSchema.safeParse({ firstName: "", lastName: "", email: "", phone: "(321) 555-0148" });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.email).toBeNull();
    expect(parsed.data.phone).toBe("(321) 555-0148");
  });

  it("accepts a first name alone", () => {
    const parsed = leadFormSchema.safeParse({ firstName: "Marcus" });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.email).toBeNull();
    expect(parsed.data.lastName).toBe("");
  });

  it("rejects an invalid email and an empty contact", () => {
    const invalid = leadFormSchema.safeParse({ firstName: "Marcus", email: "not-an-email" });
    expect(invalid.success).toBe(false);
    if (!invalid.success) expect(invalid.error.issues.some((issue) => issue.message === "Enter a valid email.")).toBe(true);

    const empty = leadFormSchema.safeParse({ firstName: "", lastName: "", email: "", phone: "" });
    expect(empty.success).toBe(false);
    if (!empty.success) {
      expect(empty.error.issues.some((issue) => issue.message === "Enter a first name, last name, or phone number.")).toBe(true);
    }
  });

  it("stores a blank email as null on both columns", () => {
    expect(storedLeadEmail("")).toEqual({ email: null, emailNormalized: null });
    expect(storedLeadEmail("   ")).toEqual({ email: null, emailNormalized: null });
    expect(storedLeadEmail(null)).toEqual({ email: null, emailNormalized: null });
    const parsed = leadFormSchema.safeParse({ lastName: "Hale", email: "   " });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.email).toBeNull();
    expect(storedLeadEmail(parsed.data.email)).toEqual({ email: null, emailNormalized: null });
    expect(storedLeadEmail("  Maya@Example.com ")).toEqual({
      email: "maya@example.com",
      emailNormalized: "maya@example.com",
    });
  });
});

describe("realtor contact line", () => {
  it("shows the phone when email is empty, and a label when both are empty", () => {
    expect(realtorContactLine({ email: null, phone: "(321) 555-0148" })).toBe("(321) 555-0148");
    expect(realtorContactLine({ email: "", phone: "" })).toBe("No email");
    expect(realtorContactLine({ email: "maya@example.com", phone: "(321) 555-0148" })).toBe("maya@example.com");
  });
});
