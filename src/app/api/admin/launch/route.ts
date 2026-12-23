import { checkAdmin } from "@/lib/journal/admin-auth";
import { launchChecks } from "@/lib/launch/checks";

export async function GET(request: Request) {
  const auth = checkAdmin(request);
  const headers = { "Cache-Control": "private, no-store" };
  if (!auth.ok) return Response.json({ error: auth.status === 401 ? "請先登入" : "後台尚未啟用" }, { status: auth.status, headers });
  return Response.json(await launchChecks(), { headers });
}
