// The private link's key: 256 random bits. The form makes it, so sending the
// same form twice finds the same booking and the server never has to keep or
// return the key. The server stores only its SHA-256 (Web Crypto works on both sides).

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

export const newBookingToken = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

export const isBookingToken = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);

export async function hashBookingToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
