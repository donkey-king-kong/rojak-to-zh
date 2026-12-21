import { describe, expect, it } from "vitest";
import { ServerMisconfiguredError } from "./translate-handler";
import { createPasswordChecker } from "./password";

describe("createPasswordChecker", () => {
  it("accepts only the exact password", () => {
    const check = createPasswordChecker(() => "s3cret");
    expect(check("s3cret")).toBe(true);
    expect(check("s3cre")).toBe(false);
    expect(check("s3cret!")).toBe(false);
    expect(check("S3CRET")).toBe(false);
    expect(check("")).toBe(false);
  });

  it("handles passwords of different lengths and non-ASCII characters", () => {
    const check = createPasswordChecker(() => "密码-pässwörd");
    expect(check("密码-pässwörd")).toBe(true);
    expect(check("a")).toBe(false);
    expect(check("x".repeat(10_000))).toBe(false);
  });

  it("reads the expected password on every call", () => {
    let current = "one";
    const check = createPasswordChecker(() => current);
    expect(check("one")).toBe(true);
    current = "two";
    expect(check("one")).toBe(false);
    expect(check("two")).toBe(true);
  });

  it.each([[undefined], [""], ["   "]])(
    "fails closed when the password is unset (%j)",
    (value) => {
      const check = createPasswordChecker(() => value);
      expect(() => check("")).toThrow(ServerMisconfiguredError);
      expect(() => check("anything")).toThrow(ServerMisconfiguredError);
    },
  );
});
