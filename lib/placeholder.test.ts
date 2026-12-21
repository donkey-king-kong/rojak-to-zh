import { describe, expect, it } from "vitest";
import { APP_NAME } from "./placeholder";

describe("scaffold", () => {
  it("exposes the app name", () => {
    expect(APP_NAME).toBe("rojak-to-zh");
  });
});
