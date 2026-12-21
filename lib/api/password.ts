import { createHash, timingSafeEqual } from "node:crypto";
import { ServerMisconfiguredError } from "./translate-handler";

const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest();

/**
 * Constant-time password comparison: both values are hashed to 32 bytes first,
 * so timingSafeEqual works regardless of length. The expected password is read
 * per call; if it is unset or blank this throws, so the endpoint fails closed.
 */
export function createPasswordChecker(
  getExpected: () => string | undefined,
): (given: string) => boolean {
  return (given) => {
    const expected = getExpected();
    if (!expected || expected.trim() === "") throw new ServerMisconfiguredError();
    return timingSafeEqual(sha256(given), sha256(expected));
  };
}
