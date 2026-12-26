import { observation } from "@/components/island/weather";

// Fixed public station, no client coordinates or query forwarding.
export async function GET() {
  try {
    const res = await fetch(
      "https://www.cwa.gov.tw/V8/C/W/Observe/MOD/24hr/C0A9C.html",
      { next: { revalidate: 600 }, signal: AbortSignal.timeout(5500) },
    );
    if (res.ok) {
      const current = observation(await res.text(), Date.now());
      if (current)
        return Response.json(current, {
          headers: { "Cache-Control": "public, max-age=120, s-maxage=300" },
        });
    }
  } catch {
    /* Offline mode keeps the locally calculated sun. */
  }
  return Response.json(null, { headers: { "Cache-Control": "no-store" } });
}
