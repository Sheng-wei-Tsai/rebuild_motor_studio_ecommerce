// What `npm run admin:setup` does: a one-time code for the first phone, or for
// someone who lost every phone and the printed codes. It needs the database's
// service key, so whoever can run it already has everything the desk could show.

import { randomUUID } from "node:crypto";
import { record } from "./audit";
import { CODE_MINUTES, makeCode } from "./codes";
import { passkeyConfig } from "./config";
import { people } from "./tables";

export async function setupCode(typed: string): Promise<{ code: string; link: string; minutes: number; known: boolean }> {
  const config = passkeyConfig();
  if (!config) throw new Error("ADMIN_RP_ID or ADMIN_ORIGIN is missing or wrong");
  const name = typed.trim();
  if (!name || name.length > 40) throw new Error("the name must have 1 to 40 characters");
  const [person] = await people.find({ name, removed_at: null });
  const id = person?.id ?? randomUUID();
  // The log line comes first: no line, no code.
  await record("code.setup", { about: id });
  const code = await makeCode("setup", person ? { id } : { id, add: name }, null);
  if (!code) throw new Error("this person was just removed");
  return { code, link: `${config.origin}/admin/join#${code}`, minutes: CODE_MINUTES, known: Boolean(person) };
}
