import { notFound } from "next/navigation";
import { connection } from "next/server";

/**
 * Simulated pages (/workshop, /garage, /orders, /tech, /line, demo /admin/*,
 * /api/demo/*) are for development and E2E only.
 *
 *   any production build      -> closed, previews and a local `next start` included.
 *                                Next writes NODE_ENV into the build, so no setting opens it.
 *   development and test      -> open, unless DEMO_PAGES_ENABLED is set to anything but "true"
 *   anything else             -> closed
 */
export function demoEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (process.env.NODE_ENV === "production" || (env.NODE_ENV !== "development" && env.NODE_ENV !== "test")) return false;
  return (env.DEMO_PAGES_ENABLED?.trim() || "true") === "true";
}

/** Call first in every simulated page. Decided per request, never baked in at build time. */
export async function requireDemo(): Promise<void> {
  await connection();
  if (!demoEnabled()) notFound();
}
