import { demoEnabled } from "@/lib/demo-gate";
import { acceptsDemo } from "@/lib/demo-request";
import { snapshot, updateShop } from "@/lib/workshop";
import { floor as shop } from "@/lib/demo-floor";
const closed = () => new Response(null, { status: 404 });
function view(status = 200) {
  return Response.json(snapshot(shop, Date.now()), {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
export function GET() {
  return demoEnabled() ? view() : closed();
}
export async function POST(request: Request) {
  if (!demoEnabled()) return closed();
  if (!acceptsDemo(request)) return new Response(null, { status: 403 });
  const body = await request.json().catch(() => null);
  return view(
    body && updateShop(shop, Date.now(), body.action, body.bay, body.revision)
      ? 200
      : 409,
  );
}
