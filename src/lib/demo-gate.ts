import { notFound } from "next/navigation";
import { connection } from "next/server";

/**
 * Simulated pages (/workshop, /garage, /orders, /tech, /line, demo /admin/*,
 * /api/demo/*) are for development and E2E only.
 *
 *   DEMO_PAGES_ENABLED unset  -> open in development and test, closed elsewhere
 *   DEMO_PAGES_ENABLED="true" -> open, e.g. for a local `next start` preview
 *   any other value           -> closed
 *   VERCEL_ENV=production     -> always closed
 */
export function demoEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.VERCEL_ENV === "production") return false;
  const flag = env.DEMO_PAGES_ENABLED?.trim();
  if (flag) return flag === "true";
  return env.NODE_ENV === "development" || env.NODE_ENV === "test";
}

/** Call first in every simulated page. Decided per request, never baked in at build time. */
export async function requireDemo(): Promise<void> {
  await connection();
  if (!demoEnabled()) notFound();
}
