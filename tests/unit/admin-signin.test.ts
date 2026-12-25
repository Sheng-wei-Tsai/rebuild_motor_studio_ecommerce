import { describe, expect, it, vi } from "vitest";
import { network } from "@/lib/admin/limits";
import { accessContract, signInContract } from "../fixtures/signin-contract";

// notifyOwners is called after the answer; here there is no Next request to wait for.
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: (work: () => unknown) => void work() }));

describe("signing in on process memory", () => signInContract(null));
describe("phones and codes on process memory", () => accessContract(null));

it("counts an IPv6 home as one address", () => {
  expect(network("203.0.113.9")).toBe("203.0.113.9");
  expect(network("2001:db8:1:2:aaaa::1")).toBe(network("2001:0db8:0001:0002::ffff"));
  expect(network("2001:db8:1:3::1")).not.toBe(network("2001:db8:1:2::1"));
  expect(network("::1")).toBe("0:0:0:0");
});
