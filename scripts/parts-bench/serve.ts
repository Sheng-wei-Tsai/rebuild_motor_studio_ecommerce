// The three servers of the production tests, for measuring by hand. Stop with Ctrl-C.
import { spawn } from "node:child_process";
import config from "../../playwright.prod.config";

const servers = [config.webServer ?? []].flat().map(({ command, env }) => spawn(command, { shell: true, detached: true, stdio: "inherit", env: { ...process.env, ...env } }));
const stop = () => {
  for (const { pid } of servers) if (pid) try { process.kill(-pid); } catch { /* already gone */ }
  process.exit();
};
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, stop);
