// A stand-in for graph.instagram.com. It keeps posts like the real one does, so a
// test can lose an answer and then look at what is really on the account.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

type Container = { id: string; body: Record<string, string>; status: string };
export type Reply = { status: number; body: unknown } | "drop-before" | "drop-after" | undefined;

export class MetaServer {
  containers = new Map<string, Container>();
  posts: { id: string; caption: string; container: string; timestamp: string; children: string[] }[] = [];
  requests: { method: string; path: string; token: string }[] = [];
  /** Return something to interfere with a request; undefined lets it through. */
  meddle: (method: string, path: string, count: number) => Reply = () => undefined;
  used = 0;
  processing = 0;
  private seq = 0;
  private counts = new Map<string, number>();
  private server!: Server;

  async start(): Promise<string> {
    this.server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c)).on("end", () => {
        const url = new URL(req.url!, "http://x");
        const path = url.pathname.replace(/^\/v[\d.]+\//, "");
        const method = req.method!;
        this.requests.push({ method, path, token: String(req.headers.authorization ?? "").replace("Bearer ", "") });
        const count = (this.counts.get(`${method} ${path}`) ?? 0) + 1;
        this.counts.set(`${method} ${path}`, count);
        const trick = this.meddle(method, path, count);
        if (trick === "drop-before") return void req.socket.destroy();
        const answer = typeof trick === "object" ? trick : { status: 200, body: this.answer(method, path, url, chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}) };
        if (trick === "drop-after") return void req.socket.destroy();
        res.writeHead(answer.status, { "content-type": "application/json" }).end(JSON.stringify(answer.body));
      });
    });
    await new Promise<void>((done) => this.server.listen(0, "127.0.0.1", done));
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }
  stop() {
    this.server.closeAllConnections();
    return new Promise((done) => this.server.close(done));
  }

  private answer(method: string, path: string, url: URL, body: Record<string, string>): unknown {
    if (path === "me") return { user_id: "1789", username: "haofada_test" };
    if (path === "/refresh_access_token") return { access_token: `${url.searchParams.get("access_token")}+`, token_type: "bearer", expires_in: 5_184_000 };
    if (path.endsWith("/content_publishing_limit")) return { data: [{ quota_usage: this.used }] };
    if (method === "POST" && path.endsWith("/media")) {
      const id = `c${++this.seq}`;
      this.containers.set(id, { id, body, status: "FINISHED" });
      return { id };
    }
    if (method === "POST" && path.endsWith("/media_publish")) {
      const c = this.containers.get(body.creation_id)!;
      const id = `m${++this.seq}`;
      c.status = "PUBLISHED";
      this.posts.unshift({ id, caption: c.body.caption, container: c.id, timestamp: new Date().toISOString().replace(/\.\d+Z/, "+0000"), children: (c.body.children ?? "").split(",").filter(Boolean) });
      return { id };
    }
    if (path.endsWith("/media")) return { data: this.posts.map((p) => ({ id: p.id, caption: p.caption, timestamp: p.timestamp, permalink: `https://www.instagram.com/p/${p.id}/` })) };
    if (this.containers.has(path)) {
      if (this.processing > 0) return { status_code: (this.processing--, "IN_PROGRESS") };
      return { status_code: this.containers.get(path)!.status };
    }
    if (this.posts.some((p) => p.id === path)) return { permalink: `https://www.instagram.com/p/${path}/` };
    return { error: { code: 100 } };
  }
}
