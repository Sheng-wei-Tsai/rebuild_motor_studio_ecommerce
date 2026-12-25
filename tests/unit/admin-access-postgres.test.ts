// Phones, people and codes as production sees them. Apart from admin-signin-postgres.test.ts
// only so that the two run side by side, each on its own Postgres.
import { afterAll, beforeAll, describe, vi } from "vitest";
import { LocalPostgres, postgresBin } from "../fixtures/postgres";
import { accessContract } from "../fixtures/signin-contract";

// notifyOwners is called after the answer; here there is no Next request to wait for.
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: (work: () => unknown) => void work() }));

const bin = postgresBin();

describe.skipIf(!bin)("phones and codes on Postgres", { timeout: 30_000 }, () => {
  const pg = new LocalPostgres(bin!);
  beforeAll(() => pg.start(["008_admin_signin.sql"]), 60_000);
  afterAll(() => pg.stop());
  accessContract(pg);
});
