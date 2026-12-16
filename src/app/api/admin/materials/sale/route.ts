// All mock stock movements are tab-local, never posted to the real store.
export function POST() { return new Response(null, { status: 403 }); }
