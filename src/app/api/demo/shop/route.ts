import { acceptsDemo } from "@/lib/demo-request";
import { snapshot, startShop, updateShop, type Shop } from "@/lib/workshop";

const memory = globalThis as typeof globalThis & { hfdDemoBays?: Shop };
const shop = (memory.hfdDemoBays ??= startShop(Date.now()));
function view(status = 200) {
  return Response.json(snapshot(shop, Date.now()), {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
export function GET() {
  return view();
}
export async function POST(request: Request) {
  if (!acceptsDemo(request)) return new Response(null, { status: 403 });
  const body = await request.json().catch(() => null);
  return view(
    body && updateShop(shop, Date.now(), body.action, body.bay, body.revision)
      ? 200
      : 409,
  );
}
