// Rows of 008_admin_signin.sql. In demo mode (development only) everything stays
// in this process: a demo session can never reach the shop's database.

import { memoryTable, table, type Table, type Unique } from "@/lib/store/table";
import { adminMode } from "./config";

export type PersonRow = { id: string; name: string; removed_at: string | null };
export type SessionRow = {
  id: string; token_hash: string; person_id: string; passkey_id: string; browser: string;
  created_at: string; last_seen_at: string; fresh_at: string; idle_expires_at: string; expires_at: string; revoked_at: string | null;
};
export type PasskeyRow = {
  id: string; person_id: string; credential_id: string; public_key: string; counter: number; transports: string[];
  rp_id: string; synced: boolean; name: string; added_by: "setup" | "invite" | "recovery";
  created_at: string; last_used_at: string | null; revoked_at: string | null;
};
export type CodeRow = {
  id: string; kind: "setup" | "invite" | "recovery"; person_id: string; code_hash: string; locator: string | null; salt: string | null;
  made_by: string | null; created_at: string; expires_at: string; used_at: string | null; revoked_at: string | null;
};
export type ChallengeRow = {
  browser_hash: string; purpose: "sign_in" | "fresh" | "enrol"; challenge: string; session_id: string | null; code_id: string | null; expires_at: string; used_at: string | null;
};
export type AuditRow = { at: string; event: string; person_id: string | null; passkey_id: string | null; about: string | null };

function desk<R extends object>(name: string, unique: Unique<R>): Table<R> {
  const real = table<R>(name, unique);
  const demo = memoryTable<R>(`demo_${name}`, unique);
  const pick = () => (adminMode() === "demo" ? demo : real);
  return {
    find: (...a) => pick().find(...a),
    insert: (...a) => pick().insert(...a),
    update: (...a) => pick().update(...a),
    remove: (...a) => pick().remove(...a),
  };
}

export const people = desk<PersonRow>("admin_people", [["id"]]);
export const passkeys = desk<PasskeyRow>("admin_passkeys", [["id"], ["credential_id"]]);
export const sessions = desk<SessionRow>("admin_sessions", [["id"], ["token_hash"]]);
export const codes = desk<CodeRow>("admin_codes", [["id"], ["locator"]]);
export const challenges = desk<ChallengeRow>("admin_challenges", [["browser_hash"]]);
export const audit = desk<AuditRow>("admin_audit", []);
