import { describe, expect, it } from "vitest";
import { friendlyStatus, statusTone } from "@/components/data/status-badge";
import { pageShare } from "@/lib/share";

describe("portal phase 3 status badges", () => {
  it("labels a refunded invoice as Refunded with a danger tone", () => {
    expect(friendlyStatus("REFUNDED")).toBe("Refunded");
    expect(statusTone("REFUNDED")).toBe("danger");
    expect(statusTone("PARTIALLY_REFUNDED")).toBe("accent");
  });
});

describe("portal phase 3 invite share metadata", () => {
  it("keeps a generic gallery invite title with no street address", () => {
    const meta = pageShare("Gallery invite", "Open a gallery invite from Amalfi Media.");
    expect(meta.title).toBe("Gallery invite");
    expect(meta.openGraph?.title).toBe("Gallery invite · Amalfi Media");
    expect(String(meta.openGraph?.title)).not.toMatch(/\d+\s+\w+/);
    expect(meta.description).not.toMatch(/Lake Conway|Invite Way|Street/i);
  });
});
