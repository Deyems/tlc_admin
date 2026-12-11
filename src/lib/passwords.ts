import "server-only";
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type BinaryLike, type ScryptOptions } from "node:crypto";

const scrypt = (password: BinaryLike, salt: BinaryLike, keylen: number, opts: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) =>
    scryptCb(password, salt, keylen, opts, (err, key) => (err ? reject(err) : resolve(key))),
  );

/** Must match scripts/hash-password.mjs */
const SCRYPT = { N: 16384, r: 8, p: 1 } as const;
const KEYLEN = 64;

export const MIN_PASSWORD_LENGTH = 12;

export function safeEqual(a: Buffer, b: Buffer) {
  // Compare against itself when lengths differ so timing doesn't leak the length.
  return a.length === b.length ? timingSafeEqual(a, b) : (timingSafeEqual(a, a), false);
}

/** scrypt:<salt>:<hash>, the same format `npm run hash-password` prints. */
export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, KEYLEN, SCRYPT);
  return `scrypt:${salt.toString("base64url")}:${hash.toString("base64url")}`;
}

/**
 * True when the password matches. `secret` is an scrypt hash, or (local
 * development only) a plain password from ADMIN_USERS / SCANNER_USERS.
 */
export async function verifyPassword(secret: string, password: string): Promise<boolean> {
  if (secret.startsWith("scrypt:")) {
    const [, salt, hash] = secret.split(":");
    if (!salt || !hash) return false;
    const expected = Buffer.from(hash, "base64url");
    const actual = await scrypt(password, Buffer.from(salt, "base64url"), expected.length, SCRYPT);
    return safeEqual(actual, expected);
  }
  if (process.env.VERCEL === "1") {
    console.error("ADMIN_USERS/SCANNER_USERS contain a plain-text password; only scrypt hashes are accepted on Vercel.");
    return false;
  }
  return safeEqual(Buffer.from(secret), Buffer.from(password));
}

let dummy: Promise<string> | undefined;
/** Spends the same time as a real check, so an unknown email can't be told apart by timing. */
export async function burnPasswordCheck(password: string) {
  dummy ??= hashPassword(randomBytes(16).toString("hex"));
  await verifyPassword(await dummy, password);
}

