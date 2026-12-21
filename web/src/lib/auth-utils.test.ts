import { describe, expect, it } from "vitest";
import { isValidEmail, needsTermsAcceptance, normalizeEmail, passwordStrengthScore } from "./auth-utils";

describe("authentication input helpers", () => {
  it("normalizes email addresses consistently", () => {
    expect(normalizeEmail("  USER@Example.COM ")).toBe("user@example.com");
  });

  it("rejects malformed email addresses", () => {
    expect(isValidEmail("not-an-email")).toBe(false);
    expect(isValidEmail("user@")).toBe(false);
    expect(isValidEmail(" user@example.com ")).toBe(true);
  });

  it("requires at least eight characters and rewards stronger passwords", () => {
    expect(passwordStrengthScore("short1")).toBe(1);
    expect(passwordStrengthScore("longpass1")).toBe(2);
    expect(passwordStrengthScore("LongPassword123!")).toBe(5);
  });
});

describe("policy consent versioning", () => {
  it("requires existing users to accept a new policy version", () => {
    expect(needsTermsAcceptance("2026-08-02", "2026-12-21")).toBe(true);
  });

  it("requires consent when the stored version is missing or malformed", () => {
    expect(needsTermsAcceptance(undefined, "2026-12-21")).toBe(true);
    expect(needsTermsAcceptance(null, "2026-12-21")).toBe(true);
    expect(needsTermsAcceptance(20261221, "2026-12-21")).toBe(true);
  });

  it("does not re-prompt users who accepted the current version", () => {
    expect(needsTermsAcceptance("2026-12-21", "2026-12-21")).toBe(false);
  });
});
