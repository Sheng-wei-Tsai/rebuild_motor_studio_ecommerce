// Google Drive, read-only, through a service account. The owner shares one
// folder with the service account's address, like sharing with any person, so
// there is no Google sign-in that can expire.
//   https://developers.google.com/workspace/drive/api/guides/search-files
//   https://developers.google.com/identity/protocols/oauth2/service-account

import { createSign } from "node:crypto";
import { AlbumError, type AlbumFile, type AlbumSource, type ImportKind } from "@/lib/import/types";

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const FILES_URL = "https://www.googleapis.com/drive/v3/files";
const FOLDER = "application/vnd.google-apps.folder";
/** Phone photos are 2 to 15 MB. Anything larger is not one. */
const MAX_BYTES = 20 * 1024 * 1024;

/** The three folders the owner makes inside the shared one. */
const FOLDERS: Record<string, ImportKind> = { 維修日誌: "journal", 日誌: "journal", 二手車: "used", 新車: "new" };

type Config = { folderId: string; email: string; key: string };

export function driveConfig(env: Record<string, string | undefined> = process.env): Config | null {
  const raw = env.GOOGLE_DRIVE_FOLDER_ID?.trim() ?? "";
  // Pasting the whole address of the folder works too.
  const folderId = /\/folders\/([\w-]+)/.exec(raw)?.[1] ?? raw;
  const email = env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() ?? "";
  const key = (env.GOOGLE_SERVICE_ACCOUNT_KEY ?? "").replaceAll("\\n", "\n").trim();
  return /^[\w-]{10,}$/.test(folderId) && email.endsWith(".gserviceaccount.com") && key.includes("PRIVATE KEY") ? { folderId, email, key } : null;
}

type Item = { id: string; name?: string; mimeType?: string; size?: string; createdTime?: string; parents?: string[]; imageMediaMetadata?: { time?: string } };

const b64 = (value: string | Buffer) => Buffer.from(value).toString("base64url");

async function accessToken({ email, key }: Config, fetchImpl: Fetch): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64(JSON.stringify({
    iss: email, scope: "https://www.googleapis.com/auth/drive.readonly", aud: TOKEN_URL, iat: now, exp: now + 3600,
  }))}`;
  let signature: Buffer;
  try {
    signature = createSign("RSA-SHA256").update(unsigned).sign(key);
  } catch {
    throw new AlbumError("Google 服務帳號的金鑰格式不對，請重新貼上完整的 private_key。");
  }
  const res = await fetchImpl(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${b64(signature)}` }).toString(),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await res.json().catch(() => null)) as { access_token?: string } | null;
  if (!res.ok || !body?.access_token) throw new AlbumError("Google 服務帳號無法登入，請檢查金鑰是否已停用。");
  return body.access_token;
}

/** Camera time has no time zone ("2026:12:24 10:30:00"); these are the shop's own photos, so Taipei. */
function cameraTime(value: string | undefined): number | null {
  const m = /^(\d{4})[:-](\d\d)[:-](\d\d)[T ](\d\d:\d\d:\d\d)/.exec(value ?? "");
  const at = m ? Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}+08:00`) : NaN;
  return Number.isNaN(at) ? null : at;
}

export function driveSource(config: Config, fetchImpl: Fetch = fetch): AlbumSource {
  let token: Promise<string> | null = null;
  const get = async (url: string, timeout: number) => {
    token ??= accessToken(config, fetchImpl);
    return fetchImpl(url, { headers: { authorization: `Bearer ${await token}` }, signal: AbortSignal.timeout(timeout) });
  };

  async function query(q: string): Promise<Item[]> {
    const out: Item[] = [];
    let page: string | undefined;
    do {
      const params = new URLSearchParams({
        q, pageSize: "1000", supportsAllDrives: "true", includeItemsFromAllDrives: "true",
        fields: "nextPageToken,files(id,name,mimeType,size,createdTime,parents,imageMediaMetadata/time)", ...(page ? { pageToken: page } : {}),
      });
      const res = await get(`${FILES_URL}?${params}`, 15_000);
      if (res.status === 404) throw new AlbumError("找不到 Google 雲端硬碟的資料夾，請確認已分享給服務帳號。");
      if (!res.ok) throw new AlbumError(`Google 雲端硬碟暫時讀不到（${res.status}），下次會再試。`);
      const body = (await res.json()) as { files?: Item[]; nextPageToken?: string };
      out.push(...(body.files ?? []));
      page = body.nextPageToken;
    } while (page && out.length < 5000);
    return out;
  }
  const inside = (ids: string[]) => `(${ids.map((id) => `'${id}' in parents`).join(" or ")}) and trashed = false`;

  return {
    async list() {
      const top = (await query(`${inside([config.folderId])} and mimeType = '${FOLDER}'`)).filter((f) => (f.name ?? "").trim() in FOLDERS);
      if (!top.length) return [];
      const kindOf = new Map(top.map((f) => [f.id, FOLDERS[f.name!.trim()]]));
      const isPhoto = (f: Item) => /^image\/(jpeg|png|webp|heic|heif)$/.test(f.mimeType ?? "");
      const toFile = (f: Item, kind: ImportKind, folder: AlbumFile["folder"]): AlbumFile => {
        const addedAt = Date.parse(f.createdTime ?? "") || 0;
        return { key: `drive:${f.id}`, kind, folder, mimeType: f.mimeType!, size: Number(f.size ?? 0), addedAt, takenAt: cameraTime(f.imageMediaMetadata?.time) ?? addedAt };
      };
      const second = await query(`${inside(top.map((f) => f.id))} and (mimeType = '${FOLDER}' or mimeType contains 'image/')`);
      const parent = (f: Item, ids: Map<string, unknown>) => (f.parents ?? []).find((p) => ids.has(p))!;
      const files = second.filter(isPhoto).map((f) => toFile(f, kindOf.get(parent(f, kindOf))!, null));

      const posts = new Map(second.filter((f) => f.mimeType === FOLDER).map((f) => [f.id, { id: f.id, caption: (f.name ?? "").trim().slice(0, 300), kind: kindOf.get(parent(f, kindOf))! }]));
      const ids = [...posts.keys()];
      for (let i = 0; i < ids.length; i += 25) {
        for (const f of (await query(`${inside(ids.slice(i, i + 25))} and mimeType contains 'image/'`)).filter(isPhoto)) {
          const { kind, id, caption } = posts.get(parent(f, posts))!;
          files.push(toFile(f, kind, { id, caption }));
        }
      }
      return files;
    },
    async download(file) {
      if (file.size > MAX_BYTES) throw new AlbumError("照片超過 20 MB。");
      const res = await get(`${FILES_URL}/${encodeURIComponent(file.key.slice("drive:".length))}?alt=media&supportsAllDrives=true`, 30_000);
      if (!res.ok) throw new Error(`drive download failed (${res.status})`);
      const data = Buffer.from(await res.arrayBuffer());
      if (data.length > MAX_BYTES) throw new AlbumError("照片超過 20 MB。");
      return { data, mimeType: file.mimeType };
    },
  };
}

/** The connected album, or null. */
export function albumSource(fetchImpl?: Fetch): AlbumSource | null {
  const config = driveConfig();
  return config ? driveSource(config, fetchImpl) : null;
}
