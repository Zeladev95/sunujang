import { describe, expect, it } from "vitest";
import { contactPhoneLink, schoolFounders, type SchoolContactProfile } from "./school-contacts";

const profile = (
  id: string,
  school_id: string | null,
  created_at: string,
): SchoolContactProfile => ({
  id,
  school_id,
  created_at,
  full_name: id,
  email: `${id}@example.test`,
  phone: null,
});

describe("SaaS owner contacts", () => {
  it("keeps the original registrant instead of later members", () => {
    const founders = schoolFounders([
      profile("member", "school-a", "2026-11-21T09:00:00Z"),
      profile("founder", "school-a", "2026-11-21T08:00:00Z"),
    ]);
    expect(founders.get("school-a")?.id).toBe("founder");
  });
  it("never mixes contacts between establishments or unassigned profiles", () => {
    const founders = schoolFounders([
      profile("a", "school-a", "2026-11-21"),
      profile("b", "school-b", "2026-11-21"),
      profile("unassigned", null, "2026-11-20"),
    ]);
    expect(founders.get("school-a")?.email).toBe("a@example.test");
    expect(founders.get("school-b")?.email).toBe("b@example.test");
    expect(founders.size).toBe(2);
  });
  it("builds a dial link from a formatted Senegalese phone number", () => {
    expect(contactPhoneLink("+221 77 123 45 67")).toBe("tel:+221771234567");
    expect(contactPhoneLink(null)).toBeNull();
    expect(contactPhoneLink("invalid")).toBeNull();
  });
});
