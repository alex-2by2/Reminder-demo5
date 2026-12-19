import { describe, expect, it } from "vitest";
import { isValidEmail, normalizeEmail, passwordStrengthScore } from "./auth-utils";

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
