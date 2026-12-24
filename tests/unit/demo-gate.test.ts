import { afterEach, describe, expect, it, vi } from "vitest";
import * as line from "@/app/api/demo/line/route";
import * as shop from "@/app/api/demo/shop/route";
import { demoEnabled } from "@/lib/demo-gate";
import { NextRequest } from "next/server";

afterEach(() => vi.unstubAllEnvs());

describe("demo gate", () => {
  it("is open for local development and tests", () => {
    expect(demoEnabled({ NODE_ENV: "development" })).toBe(true);
    expect(demoEnabled({ NODE_ENV: "test" })).toBe(true);
  });

  it("is closed in production and in unknown environments by default", () => {
    for (const env of [{ NODE_ENV: "production" }, { NODE_ENV: "production", DEMO_PAGES_ENABLED: " " }, { NODE_ENV: "staging" }, {}])
      expect(demoEnabled(env), JSON.stringify(env)).toBe(false);
  });

  it("opens a non-production deployment only for the exact value true", () => {
    expect(demoEnabled({ NODE_ENV: "production", DEMO_PAGES_ENABLED: "true" })).toBe(true);
    for (const value of ["1", "TRUE", "yes", "false", "\"true\"", "treu"])
      for (const NODE_ENV of ["production", "development"])
        expect(demoEnabled({ NODE_ENV, DEMO_PAGES_ENABLED: value }), `${NODE_ENV} ${value}`).toBe(false);
  });

  it("never opens on the live Vercel deployment", () => {
    expect(demoEnabled({ NODE_ENV: "production", VERCEL_ENV: "production", DEMO_PAGES_ENABLED: "true" })).toBe(false);
  });

  it("answers 404 from every demo API handler while closed", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const request = () =>
      new NextRequest("http://localhost/api/demo/line", {
        method: "POST",
        headers: { "content-type": "application/json", host: "localhost" },
        body: JSON.stringify({ action: "login" }),
      });
    for (const response of [await line.POST(request()), shop.GET(), await shop.POST(request())]) {
      expect(response.status).toBe(404);
      expect(await response.text()).toBe("");
      expect(response.headers.get("set-cookie")).toBeNull();
    }
  });
});
