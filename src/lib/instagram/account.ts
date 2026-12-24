// The shop's Instagram token. The owner pastes one into INSTAGRAM_ACCESS_TOKEN;
// it lasts 60 days, so the site renews it weekly and keeps the renewed one.
//
// The renewed token is stored encrypted with a key made from the pasted one:
// a copy of the database alone opens nothing, and pasting a new token
// automatically retires whatever was stored for the old one.

import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";
import { InstagramClient, InstagramError, type Fetch } from "@/lib/instagram/client";
import { table } from "@/lib/store/table";

type Row = {
  id: string; seed_hash: string; user_id: string; username: string; token_box: string;
  refreshed_at: string; expires_at: string | null; last_error: string;
};
const accounts = table<Row>("instagram_account", [["id"]]);
const ID = "shop";
const DAY = 86_400_000;
const LIFETIME_DAYS = 60;
const RENEW_EVERY_DAYS = 7;

const seed = () => (process.env.INSTAGRAM_ACCESS_TOKEN ?? "").trim();
const publicSite = () => /^https:\/\/(?!localhost|127\.|example\.)/.test(process.env.NEXT_PUBLIC_SITE_URL?.trim() ?? "");

/** Off until the owner turns it on, and never from an address Instagram cannot reach. */
export function instagramReady(): boolean {
  return process.env.INSTAGRAM_PUBLISH_ENABLED === "true" && seed() !== "" && publicSite();
}

const hash = (s: string) => createHash("sha256").update(`ig-seed:${s}`).digest("hex");
const keyFor = (s: string) => Buffer.from(hkdfSync("sha256", s, "haofada", "instagram-token", 32));

function lock(token: string, secret: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", keyFor(secret), iv);
  const body = Buffer.concat([c.update(token, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}
function unlock(box: string, secret: string): string | null {
  try {
    const raw = Buffer.from(box, "base64");
    const d = createDecipheriv("aes-256-gcm", keyFor(secret), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

async function load(): Promise<Row | null> {
  const [row] = await accounts.find({ id: ID });
  return row && row.seed_hash === hash(seed()) ? row : null;
}

async function save(patch: Partial<Row>) {
  const fresh: Row = {
    id: ID, seed_hash: hash(seed()), user_id: "", username: "", token_box: "",
    refreshed_at: new Date().toISOString(), expires_at: null, last_error: "",
  };
  if (await load()) await accounts.update({ id: ID }, patch);
  else if (!(await accounts.insert({ ...fresh, ...patch }))) await accounts.update({ id: ID }, { ...fresh, ...patch });
}

export type Account = { client: InstagramClient; userId: string; username: string };

export async function openAccount(fetchImpl?: Fetch): Promise<Account | null> {
  if (!instagramReady()) return null;
  const row = await load();
  const token = (row?.token_box && unlock(row.token_box, seed())) || seed();
  const client = new InstagramClient(token, fetchImpl);
  if (row?.user_id) return { client, userId: row.user_id, username: row.username };
  const me = await client.me();
  await save({ user_id: me.userId, username: me.username });
  return { client, ...me };
}

/** Daily. Returns a sentence for the owner when they need to act, otherwise null. */
export async function renewToken(fetchImpl?: Fetch): Promise<string | null> {
  if (!instagramReady()) return null;
  const row = await load();
  const age = row ? Date.now() - Date.parse(row.refreshed_at) : Infinity;
  if (row?.token_box && age < RENEW_EVERY_DAYS * DAY) return null;
  // First run after a new token was pasted: Meta refuses to renew one younger than a day.
  if (!row) await openAccount(fetchImpl).catch(() => null);
  else if (!row.token_box && age < 2 * DAY) return null;
  if (!row) return null;
  const token = (row.token_box && unlock(row.token_box, seed())) || seed();
  try {
    const next = await new InstagramClient(token, fetchImpl).refresh();
    const life = next.expiresIn > 0 ? next.expiresIn * 1000 : LIFETIME_DAYS * DAY;
    await save({ token_box: lock(next.token, seed()), refreshed_at: new Date().toISOString(), expires_at: new Date(Date.now() + life).toISOString(), last_error: "" });
    return null;
  } catch (error) {
    const left = row.expires_at ? Math.floor((Date.parse(row.expires_at) - Date.now()) / DAY) : LIFETIME_DAYS - Math.floor(age / DAY);
    const stop = error instanceof InstagramError && error.remedy === "stop";
    const said = stop || left <= 14;
    if (said && row.last_error !== "told") await save({ last_error: "told" });
    if (!said || row.last_error === "told") return null;
    return `Instagram 權杖快要失效（剩約 ${Math.max(0, left)} 天）而且無法自動更新。請照設定指南重新產生權杖，否則 IG 會停止自動發文，官網不受影響。`;
  }
}

/** For the console and the launch check. Never contains the token. */
export async function accountStatus() {
  const enabled = process.env.INSTAGRAM_PUBLISH_ENABLED === "true";
  if (!instagramReady()) return { ready: false, enabled, hasToken: seed() !== "", publicSite: publicSite(), username: "", expiresAt: null };
  const row = await load().catch(() => null);
  return { ready: true, enabled, hasToken: true, publicSite: true, username: row?.username ?? "", expiresAt: row?.expires_at ?? null };
}
