import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";

import { db } from "@/lib/db";

export const auth = betterAuth({
  database: prismaAdapter(db, { provider: "postgresql" }),

  emailAndPassword: {
    enabled: true,
    // No mail transport is wired up yet, so verification would lock people out
    // of a demo they just signed up for. Revisit when email sending exists.
    requireEmailVerification: false,
    minPasswordLength: 8,
  },

  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // refresh the token at most once a day
  },

  user: {
    additionalFields: {},
  },

  // Must stay last — it lets server actions set cookies on sign-in/sign-up.
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
