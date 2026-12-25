// A throwaway Postgres (unix socket only) with the roles of a hosted Supabase
// project, and a fetch() that answers the part of PostgREST and Storage that the
// journal, vehicle and queue stores use. Everything runs as service_role.
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const programs = ["initdb", "pg_ctl", "psql"];

export function postgresBin() {
  const roots = [process.env.PG_BIN ?? ""];
  for (const [base, tail] of [["/opt/homebrew/opt", "bin"], ["/usr/local/opt", "bin"], ["/usr/lib/postgresql", "bin"]])
    if (existsSync(base)) roots.push(...readdirSync(base).filter((d) => /^(postgresql@)?\d+$/.test(d)).sort().reverse().map((d) => join(base, d, tail)));
  return roots.find((dir) => dir && programs.every((name) => existsSync(join(dir, name))));
}

const literal = (v: unknown): string =>
  v === null || v === undefined ? "null" : typeof v === "number" || typeof v === "boolean" ? String(v) : `'${String(typeof v === "object" ? JSON.stringify(v) : v).replaceAll("'", "''")}'`;

export class LocalPostgres {
  dir = "";
  files = new Map<string, Buffer>();
  /** When a stored file was made, for tests of the clean-up. Now, unless set. */
  fileDates = new Map<string, string>();
  constructor(private readonly bin: string) {}

  start(migrations: string[]) {
    this.dir = mkdtempSync("/tmp/hfd-pg-");
    const env = { ...process.env, LC_ALL: "C" };
    execFileSync(join(this.bin, "initdb"), ["-D", join(this.dir, "db"), "-U", "postgres", "-A", "trust", "-E", "UTF8", "--no-locale", "--no-sync"], { stdio: "ignore", env });
    execFileSync(join(this.bin, "pg_ctl"), ["-D", join(this.dir, "db"), "-w", "-l", join(this.dir, "log"), "-o", `-k ${this.dir} -c listen_addresses='' -c fsync=off`, "start"], { stdio: "ignore", env });
    this.now(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
      grant usage on schema public to anon, authenticated, service_role;
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
      alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
      alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`);
    for (const file of migrations) this.now(readFileSync(`supabase/migrations/${file}`, "utf8"));
  }
  stop() {
    if (!this.dir) return;
    try {
      execFileSync(join(this.bin, "pg_ctl"), ["-D", join(this.dir, "db"), "-m", "immediate", "-w", "stop"], { stdio: "ignore" });
    } finally {
      rmSync(this.dir, { recursive: true, force: true });
    }
  }
  private args = (sql: string) => ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-h", this.dir, "-U", "postgres", "-d", "postgres", "-c", sql];
  private now = (sql: string) => execFileSync(join(this.bin, "psql"), this.args(sql), { stdio: ["ignore", "pipe", "pipe"] });
  sql = async (sql: string) => (await run(join(this.bin, "psql"), this.args(sql), { maxBuffer: 1 << 26 })).stdout.trim();

  private types = new Map<string, string>();
  private async columnType(table: string, column: string) {
    if (!this.types.size) for (const row of (await this.sql("select table_name||'.'||column_name||'='||udt_name from information_schema.columns where table_schema='public'")).split("\n")) this.types.set(row.split("=")[0], row.split("=")[1]);
    return this.types.get(`${table}.${column}`);
  }

  fetch = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input));
    if (url.pathname.startsWith("/storage/")) return this.storage(url, init);
    if (url.pathname.includes("/rpc/")) return this.rpc(url.pathname.split("/").at(-1)!, init);
    const table = url.pathname.split("/").at(-1)!;
    const method = init.method ?? "GET";
    const reply = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    const where: string[] = [];
    let tail = "";
    for (const [key, value] of url.searchParams) {
      if (["select", "columns", "on_conflict"].includes(key)) continue;
      if (key === "order") tail = ` order by ${value.replace(/\.(asc|desc).*/, " $1")}${tail}`;
      else if (key === "limit") tail += ` limit ${Number(value)}`;
      else {
        const [, not, op, rest] = /^(not\.)?(\w+)\.([\s\S]*)$/.exec(value)!;
        const list = () => rest.slice(1, -1).split(",").filter(Boolean).map((v) => literal(v.replace(/^"|"$/g, ""))).join(",") || "null";
        const test = { eq: () => `= ${literal(rest)}`, neq: () => `<> ${literal(rest)}`, lt: () => `< ${literal(rest)}`, gt: () => `> ${literal(rest)}`, gte: () => `>= ${literal(rest)}`, lte: () => `<= ${literal(rest)}`, is: () => `is ${rest}`, in: () => `in (${list()})` }[op]!();
        where.push(`${not ? "not " : ""}(t.${key} ${test})`);
      }
    }
    const filter = where.length ? ` where ${where.join(" and ")}` : "";
    const embed = url.searchParams.get("select")?.includes("journal_photos(*)");
    const shape = (from: string) => `select coalesce(json_agg(${embed ? `to_jsonb(t) || jsonb_build_object('journal_photos', (select coalesce(jsonb_agg(p), '[]') from public.journal_photos p where p.draft_id = t.id))` : "to_jsonb(t)"}), '[]') from ${from} t`;
    const value = async (column: string, v: unknown) => {
      const type = await this.columnType(table, column);
      return Array.isArray(v) && type?.startsWith("_") ? `array[${v.map(literal).join(",")}]::${type.slice(1)}[]` : literal(v);
    };
    try {
      let out: string;
      if (method === "GET") out = await this.sql(`set role service_role; ${shape(`(select * from public.${table} t${filter}${tail})`)}`);
      else if (method === "DELETE") out = await this.sql(`set role service_role; delete from public.${table} t${filter}; select '[]'`);
      else {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        const row = Array.isArray(body) ? body[0] : body;
        const columns = Object.keys(row);
        const values = await Promise.all(columns.map((c) => value(c, row[c])));
        if (method === "PATCH") out = await this.sql(`set role service_role; with changed as (update public.${table} t set ${columns.map((c, i) => `${c} = ${values[i]}`).join(", ")}${filter} returning *) ${shape("changed")}`);
        else {
          const target = url.searchParams.get("on_conflict");
          const merge = target ? ` on conflict (${target}) do update set ${columns.map((c) => `${c} = excluded.${c}`).join(", ")}` : "";
          out = await this.sql(`set role service_role; insert into public.${table} (${columns.join(", ")}) values (${values.join(", ")})${merge}; select '[]'`);
        }
      }
      const rows = JSON.parse(out) as unknown[];
      if (String(new Headers(init.headers).get("accept")).includes("pgrst.object")) return rows.length === 1 ? reply(rows[0]) : reply({ code: "PGRST116", details: `Results contain ${rows.length} rows`, message: "" }, 406);
      return reply(rows, method === "POST" ? 201 : 200);
    } catch (error) {
      const code = /ERROR:\s+(\w{5}):/.exec(String((error as { stderr?: string }).stderr))?.[1] ?? "XX000";
      return reply({ code, message: String((error as { stderr?: string }).stderr ?? error) }, code === "23505" ? 409 : 400);
    }
  };

  private async rpc(name: string, init: RequestInit): Promise<Response> {
    const args = Object.entries(JSON.parse(String(init.body ?? "{}")) as Record<string, unknown>).map(([k, v]) => `${k} := ${literal(v)}`);
    try {
      return Response.json(JSON.parse((await this.sql(`set role service_role; select to_jsonb(public.${name}(${args.join(", ")}))`)) || "null"));
    } catch (error) {
      return Response.json({ code: "XX000", message: String((error as { stderr?: string }).stderr ?? error) }, { status: 400 });
    }
  }

  private async storage(url: URL, init: RequestInit): Promise<Response> {
    const path = url.pathname.replace(/^\/storage\/v1\/object\/(authenticated\/)?/, "");
    if (init.method === "DELETE") {
      for (const p of (JSON.parse(String(init.body)) as { prefixes: string[] }).prefixes) this.files.delete(`${path}/${p}`);
      return Response.json([]);
    }
    if (path.startsWith("list/")) {
      const { prefix = "", limit = 100, offset = 0 } = JSON.parse(String(init.body)) as { prefix?: string; limit?: number; offset?: number };
      const top = `${path.slice(5)}/${prefix ? `${prefix}/` : ""}`;
      const found = new Map<string, object>();
      for (const key of this.files.keys()) {
        if (!key.startsWith(top)) continue;
        const [name, more] = key.slice(top.length).split("/");
        found.set(name, more === undefined ? { name, id: key, created_at: this.fileDates.get(key) ?? new Date().toISOString(), metadata: { size: this.files.get(key)!.length } } : { name, id: null, created_at: null, metadata: null });
      }
      return Response.json([...found.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(offset, offset + limit).map(([, v]) => v));
    }
    if (init.method === "POST") {
      this.files.set(path, Buffer.from(await new Response(init.body).arrayBuffer()));
      return Response.json({ Key: path, Id: "x" });
    }
    const data = this.files.get(path);
    return data ? new Response(new Uint8Array(data)) : Response.json({ error: "not found" }, { status: 404 });
  }
}
