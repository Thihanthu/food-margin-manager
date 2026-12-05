import { describe, expect, it } from "vitest";
import { isDecimalDraft, normalizeDecimal } from "@/lib/decimal";

describe("Phone decimal quantities", () => {
  it("accepts the requested Burmese ၀.၀၀၀၁ without rounding", () => {
    expect(Number(normalizeDecimal("၀.၀၀၀၁"))).toBe(0.0001);
    expect(isDecimalDraft("၀.၀၀၀၁")).toBe(true);
  });
  it("keeps intermediate decimal typing valid", () => {
    expect(isDecimalDraft("0.")).toBe(true);
    expect(isDecimalDraft("0.0001")).toBe(true);
    expect(isDecimalDraft("0.0.1")).toBe(false);
  });
});
