/** The public site's address, without a slash at the end. */
export function siteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

/** Search Console HTML-tag method. Accept the public content value only. */
export function googleVerification(): string | undefined {
  const token = process.env.GOOGLE_SITE_VERIFICATION?.trim();
  return token && /^[A-Za-z0-9_-]{10,256}$/.test(token) ? token : undefined;
}
