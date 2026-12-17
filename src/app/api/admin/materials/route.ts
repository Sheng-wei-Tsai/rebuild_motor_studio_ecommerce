// The unauthenticated demo must never read through to production inventory.
export function GET() { return new Response(null, { status: 403 }); }
