import { afterEach, expect, it, vi } from "vitest";
import { googleVerification } from "@/lib/site";
import { englishDestinations, legacyBlock } from "@/lib/marketing/discovery";
import { buildUtmUrl } from "@/lib/marketing/utm";
import { GUIDES } from "@/lib/guides";
import { guides, visits } from "@/app/en/guide/entries";
import { services } from "@/lib/data";

afterEach(() => vi.unstubAllEnvs());

it("uses only a public Search Console HTML tag value", () => {
  vi.stubEnv("GOOGLE_SITE_VERIFICATION", "  token_demo-abc123  ");
  expect(googleVerification()).toBe("token_demo-abc123");
  for (const invalid of ["", undefined, '<meta name="google-site-verification">', "https://example.com"]) {
    vi.stubEnv("GOOGLE_SITE_VERIFICATION", invalid);
    expect(googleVerification()).toBeUndefined();
  }
});

it("keeps the handoff block on the public origin and preserves selling intent", () => {
  const block = legacyBlock("https://shop.test/?secret=discard");
  expect(block).not.toMatch(/script|secret|admin|localhost/);
  expect(block.match(/href="https:\/\/shop.test\/en/g)).toHaveLength(4);
  expect(() => legacyBlock("javascript:alert(1)")).toThrow();
  for (const [path] of englishDestinations) {
    const url = new URL(buildUtmUrl("https://shop.test", path, "google_maps"));
    expect(url.pathname).toMatch(/^\/en(\/|$)/);
    expect(url.searchParams.get("utm_source")).toBe("google_maps");
    if (path.startsWith("/en/trade")) expect(url.searchParams.get("intent")).toBe("sell");
  }
});

it("pairs every live guide with its own note and a valid service", () => {
  const keys = GUIDES.map((g) => g.slug).sort();
  expect(guides.map(([slug]) => slug).sort()).toEqual(keys);
  expect(Object.keys(visits).sort()).toEqual(keys);
  expect(new Set(Object.values(visits).map((v) => v.question)).size).toBe(keys.length);
  for (const guide of GUIDES) {
    expect(services.some((s) => s.id === guide.serviceId)).toBe(true);
    expect(visits[guide.slug].title).toMatch(/Taipei|Tianmu/);
  }
});
