/** A readable random password for a new team member, e.g. "hT7k-Xm3p-…" (about 90 bits). Browser or server. */
export function generatePassword() {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/l/I
  const limit = 256 - (256 % alphabet.length); // reject biased bytes
  const chars: string[] = [];
  while (chars.length < 16) {
    for (const b of crypto.getRandomValues(new Uint8Array(32))) {
      if (b < limit && chars.length < 16) chars.push(alphabet[b % alphabet.length]);
    }
  }
  return [0, 4, 8, 12].map((i) => chars.slice(i, i + 4).join("")).join("-");
}
