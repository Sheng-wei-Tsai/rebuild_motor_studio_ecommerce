import { expect, it } from "vitest";
import { alternatePath, englishSections } from "@/lib/languages";
it("pairs public pages and keeps the same article or scooter", () => {
  for (const path of [
    ...Object.keys(englishSections),
    "guide/duke-jetsl-commuter-care",
    "new/n-0123abcd",
    "used-bikes/u-1234abcd",
    "journal/test-job",
  ]) {
    const en = path ? "/en/" + path : "/en";
    expect(alternatePath("/" + path)).toBe(en);
    expect(alternatePath(en)).toBe("/" + path);
  }
});
it("never carries customer fields, fragments or unsupported routes", () => {
  const query = new URLSearchParams("brand=SYM&type=secret&note=private&token=private");
  expect(alternatePath("/new", query)).toBe("/en/new?brand=SYM");
  for (const p of [
    "/booking/status",
    "/booking/status#token",
    "/admin",
    "/post",
    "/new/invalid",
    "/en/booking/status",
    "/used-bikes/u-abcdef01/private",
  ])
    expect(alternatePath(p, query)).toBeNull();
});
