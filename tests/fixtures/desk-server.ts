// A throwaway Supabase for the production tests: the real migrations on a local
// Postgres, behind the few REST calls the site makes. `POST /sql` lets a test
// move the clock of a row; nothing like it exists in the site.
//   npx tsx tests/fixtures/desk-server.ts <port>
import { readdirSync } from "node:fs";
import { createServer } from "node:http";
import { LocalPostgres, postgresBin } from "./postgres";

const bin = postgresBin();
if (!bin) throw new Error("the production tests need a local Postgres (set PG_BIN)");
const pg = new LocalPostgres(bin);
pg.start(readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort());
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => process.exit());
process.on("exit", () => pg.stop());

createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const body = Buffer.concat(chunks);
  const answer = req.url === "/sql"
    ? await pg.sql(body.toString()).then((out) => new Response(out), (error: Error) => new Response(error.message, { status: 400 }))
    : req.url === "/" ? new Response("ready")
    : await pg.fetch(`http://pg.test${req.url}`, { method: req.method, headers: { accept: req.headers.accept ?? "" }, body: !body.length ? undefined : req.url!.startsWith("/storage/") ? new Uint8Array(body) : body.toString() })
      // A question the stand-in cannot answer fails one request, not the whole suite.
      .catch((error: Error) => (console.error(req.method, req.url?.split("?")[0], error.message), Response.json({ code: "XX000", message: "not supported here" }, { status: 400 })));
  res.writeHead(answer.status, { "content-type": answer.headers.get("content-type") ?? "text/plain" });
  res.end(Buffer.from(await answer.arrayBuffer()));
}).listen(Number(process.argv[2]), "127.0.0.1");
