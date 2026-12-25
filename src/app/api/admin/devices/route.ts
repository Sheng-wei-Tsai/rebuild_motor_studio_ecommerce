import QRCode from "qrcode";
import { deskUrl } from "@/lib/admin/config";
import { driveConfig } from "@/lib/import/drive";
import { accountStatus } from "@/lib/instagram/account";
import { adminJson, forAdmin } from "@/lib/journal/admin-http";
import { createLoginLink, listDevices, revokeDevice } from "@/lib/post/devices";

/** Signed-in phones, and whether Instagram and the shared folder are connected. */
export async function GET(request: Request) {
  return forAdmin(request, async () => ({ devices: await listDevices(), instagram: await accountStatus(), album: driveConfig() !== null }));
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { action?: unknown; id?: unknown } | null;
  const action = body?.action === "revoke" ? "revoke" : "link";
  return forAdmin(request, async () => {
    if (body?.action !== action) return adminJson({ error: "bad request" }, 400);
    if (action === "revoke") return { ok: await revokeDevice(String(body.id ?? "")), devices: await listDevices() };
    const { token, code, minutes } = await createLoginLink();
    const link = `${deskUrl()}/post#login=${token}`;
    return { link, code, minutes, qr: await QRCode.toDataURL(link, { width: 480, margin: 2, errorCorrectionLevel: "M" }) };
  }, { fresh: true, log: `posting_phone.${action}` });
}
