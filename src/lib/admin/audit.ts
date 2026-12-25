import { audit } from "./tables";

/**
 * What happened, and which person and phone did it. Only a fixed word and
 * internal ids: never a customer, a name, an address or anything typed in.
 * The database refuses other text, and refuses to change or delete a line.
 */
export async function record(event: string, who: { person?: string | null; passkey?: string | null; about?: string | null } = {}): Promise<void> {
  if (!/^[a-z_.]{3,60}$/.test(event)) throw new Error("audit events are plain lower-case words");
  await audit.insert({ at: new Date().toISOString(), event, person_id: who.person ?? null, passkey_id: who.passkey ?? null, about: who.about ?? null });
}
