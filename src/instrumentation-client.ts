import { initBotId } from "botid/client/core";

// Vercel BotID on the sign-in server action (a POST to /login).
// Verified server-side by isBot() in lib/protection.ts. Does nothing in development.
initBotId({
  protect: [{ path: "/login", method: "POST" }],
});
