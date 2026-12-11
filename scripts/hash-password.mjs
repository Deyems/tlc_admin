#!/usr/bin/env node
// Produces a password hash for ADMIN_USERS (owners) or SCANNER_USERS, e.g.
//   ADMIN_USERS=ops@tkp.org:scrypt:Q2x...:a9F...
// Usage: npm run hash-password   (you'll be asked for the password; it is not echoed
// or stored in your shell history)
import { randomBytes, scryptSync } from "node:crypto";
import { stdin, stdout } from "node:process";

const SCRYPT = { N: 16384, r: 8, p: 1 }; // must match src/lib/auth.ts
const KEYLEN = 64;

function ask(prompt) {
  return new Promise((resolve) => {
    stdout.write(prompt);
    let value = "";
    const tty = stdin.isTTY;
    if (tty) stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (ch) => {
      for (const c of ch) {
        if (c === "\r" || c === "\n") {
          if (tty) stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          stdout.write("\n");
          return resolve(value);
        }
        if (c === "\u0003") process.exit(130); // Ctrl+C
        if (c === "\u007f") value = value.slice(0, -1);
        else value += c;
      }
    };
    stdin.on("data", onData);
  });
}

const password = await ask("Password to hash: ");
if (password.length < 12) {
  console.error("Use at least 12 characters (a passphrase of 3–4 random words is ideal).");
  process.exit(1);
}
const confirm = stdin.isTTY ? await ask("Repeat password: ") : password;
if (confirm !== password) {
  console.error("Passwords don't match.");
  process.exit(1);
}
const salt = randomBytes(16);
const hash = scryptSync(password, salt, KEYLEN, SCRYPT);
console.log(`scrypt:${salt.toString("base64url")}:${hash.toString("base64url")}`);
console.log("\nPut it in ADMIN_USERS as   your-email@example.org:<the line above>");
