import { describe, expect, it } from "vitest";
import { ownerPolicy, photoOrigin, publicPolicy } from "@/lib/csp.mjs";

const rule = (policy: string, name: string) => policy.split("; ").find((r) => r.startsWith(`${name} `))?.slice(name.length + 1);

describe("content policy", () => {
  it("lets the owner's pages run only scripts with this visit's nonce", () => {
    const script = rule(ownerPolicy("abc"), "script-src")!;
    expect(script).toBe("'self' 'nonce-abc' 'wasm-unsafe-eval'");
  });

  it("closes frames, plug-ins, inline handlers and foreign addresses everywhere", () => {
    for (const policy of [ownerPolicy("abc"), publicPolicy()]) {
      expect(policy).toContain("frame-ancestors 'none'");
      for (const [name, value] of [["object-src", "'none'"], ["base-uri", "'none'"], ["script-src-attr", "'none'"], ["form-action", "'self'"], ["connect-src", "'self' blob:"]]) expect(rule(policy, name), name).toBe(value);
    }
  });

  it("takes pictures from named hosts only, and none from outside on the owner's pages", () => {
    // A wildcard lets a request to <the data>.googleusercontent.com through.
    expect(publicPolicy() + ownerPolicy("abc")).not.toContain("*");
    expect(rule(publicPolicy(), "img-src")).toBe("'self' data: blob: https://lh3.googleusercontent.com");
    expect(rule(ownerPolicy("abc"), "img-src")).toBe("'self' data: blob:");
  });

  it("allows the shop's own photo storage and nothing else of it", () => {
    const photos = photoOrigin({ SUPABASE_URL: "https://shop.supabase.test/rest" });
    expect(rule(publicPolicy(photos), "img-src")).toContain(" https://shop.supabase.test");
    expect(rule(publicPolicy(photos), "connect-src")).not.toContain("supabase");
    expect([photoOrigin({}), photoOrigin({ SUPABASE_URL: "not an address" })]).toEqual(["", ""]);
  });
});
