import { createNeonAuth } from "@neondatabase/auth/next/server";

if (
  process.env.NODE_ENV === "production" &&
  (!process.env.NEON_AUTH_COOKIE_SECRET || process.env.NEON_AUTH_COOKIE_SECRET.length < 32)
) {
  console.warn(
    "[WasteVisor Auth] WARNING: NEON_AUTH_COOKIE_SECRET is missing or under 32 characters in production. " +
      "Set a dedicated 32+ character secret in your production hosting environment (e.g. Vercel) " +
      "to prevent cookie validation errors across serverless instances.",
  );
}

const secret =
  process.env.NEON_AUTH_COOKIE_SECRET && process.env.NEON_AUTH_COOKIE_SECRET.length >= 32
    ? process.env.NEON_AUTH_COOKIE_SECRET
    : "default-secret-wastevisor-neon-auth-32chars";

export const auth = createNeonAuth({
  baseUrl: process.env.NEON_AUTH_BASE_URL || "",
  cookies: {
    secret,
  },
});
