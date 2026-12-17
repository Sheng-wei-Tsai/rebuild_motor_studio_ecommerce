export function acceptsDemo(request: Request) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  return (
    request.headers.get("content-type")?.split(";")[0].trim() ===
      "application/json" &&
    (!site || site === "same-origin") &&
    (!origin ||
      origin ===
        new URL(request.url).protocol + "//" + request.headers.get("host"))
  );
}
