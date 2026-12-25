// A signed-in owner for tests of owner APIs. Uses the demo sign-in, which exists
// only outside production builds and keeps its sessions in memory.
import { DEMO_ID, openSession, sessionCookie } from "@/lib/admin/sessions";

const FIVE_MINUTES = 5 * 60_000;

/** Headers of a signed-in browser. `fresh: false`: the last passkey check was too long ago for exports and deletions. */
export async function adminHeaders({ fresh = true } = {}): Promise<{ cookie: string }> {
  const now = Date.now;
  try {
    if (!fresh) Date.now = () => now() - FIVE_MINUTES - 1000;
    const { key } = await openSession(new Request("http://localhost/"), DEMO_ID, DEMO_ID);
    return { cookie: sessionCookie(key).split(";")[0] };
  } finally {
    Date.now = now;
  }
}
