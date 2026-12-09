import { timingSafeEqual } from "node:crypto";

function getAppPassword(): string {
  const password = process.env.APP_PASSWORD?.trim();
  if (!password) {
    throw new Error("APP_PASSWORD is not set.");
  }
  return password;
}

/** Constant-time compare of the submitted password against APP_PASSWORD. */
export function verifyAppPassword(submitted: string): boolean {
  const expected = getAppPassword();
  const a = Buffer.from(submitted);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    // Still run a compare to keep timing closer on length mismatch.
    timingSafeEqual(b, b);
    return false;
  }
  return timingSafeEqual(a, b);
}
