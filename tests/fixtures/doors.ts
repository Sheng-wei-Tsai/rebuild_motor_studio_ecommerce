// Reads the source and says where customer data could leave without a guard. It looks
// for ways in that route-guards.test.ts cannot knock on: old-style API folders, server
// actions, pages that read a store while rendering, and answers given before the guard.
// It reads code, it does not run it: a branch inside a guarded route still needs its own test.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import ts from "typescript";

export type Source = Record<string, string>;
type Import = { module: string; name: string };
type Module = { file: ts.SourceFile; imports: Map<string, Import>; edges: { module: string; names: string[] }[] };

/** All a page may read from a store while it renders. Everything else goes through a guarded API. */
export const PUBLIC_READS: Record<string, string[]> = {
  "src/lib/journal/store.ts": ["listPublishedPosts", "getPublishedPostBySlug"],
  "src/lib/vehicles/store.ts": ["listPublicVehicles", "getPublicVehicle"],
  // How many bikes are booked per day and time. No name, phone or note.
  "src/lib/booking/places.ts": ["onlineDays"],
};
/** Files that only ask whether the database key is set, or (checks) whether it works. */
const NAMES_THE_KEY = ["src/lib/admin/config.ts", "src/lib/booking/config.ts", "src/lib/launch/checks.ts"];
const DATABASE = /^(@supabase\/|pg$|postgres$|node:sqlite$)/;
const GUARDS = { admin: ["forAdmin", "src/lib/journal/admin-http.ts"], phone: ["forPhone", "src/lib/post/http.ts"] } as const;

export function readSource(root = process.cwd()): Source {
  const found: Source = {};
  // "app" and "pages" beside src would be served too.
  for (const top of ["src", "app", "pages"])
    try {
      for (const f of readdirSync(join(root, top), { recursive: true, encoding: "utf8" }))
        if (/\.[cm]?[jt]sx?$/.test(f) && !f.endsWith(".d.mts")) found[`${top}/${f}`] = readFileSync(join(root, top, f), "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  return found;
}

function resolve(from: string, wanted: string, all: Source): string {
  if (!/^(@\/|\.)/.test(wanted)) return wanted;
  const base = wanted.startsWith("@/") ? `src/${wanted.slice(2)}` : normalize(join(dirname(from), wanted));
  return ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", "/index.ts", "/index.tsx"].map((end) => base + end).find((f) => f in all) ?? base;
}

function reader(all: Source) {
  const known = new Map<string, Module>();
  const read = (path: string): Module => {
    const before = known.get(path);
    if (before) return before;
    const file = ts.createSourceFile(path, all[path], ts.ScriptTarget.Latest, true, /x$/.test(path) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const mod: Module = { file, imports: new Map(), edges: [] };
    known.set(path, mod);
    const edge = (spec: ts.Expression | undefined, names: string[]) => {
      const target = spec && ts.isStringLiteralLike(spec) ? resolve(path, spec.text, all) : "an address made while running";
      mod.edges.push({ module: target, names });
      return target;
    };
    const visit = (node: ts.Node) => {
      if (ts.isImportDeclaration(node) && node.importClause?.phaseModifier !== ts.SyntaxKind.TypeKeyword) {
        const clause = node.importClause;
        const bound: [string, string][] = clause?.name ? [[clause.name.text, "default"]] : [];
        if (clause?.namedBindings && ts.isNamespaceImport(clause.namedBindings)) bound.push([clause.namedBindings.name.text, "*"]);
        else if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings))
          for (const e of clause.namedBindings.elements) if (!e.isTypeOnly) bound.push([e.name.text, (e.propertyName ?? e.name).text]);
        // `import { type A } from` brings nothing in; `import "x"` runs x.
        if (!clause || bound.length) {
          const target = edge(node.moduleSpecifier, clause ? bound.map(([, name]) => name) : ["*"]);
          for (const [local, name] of bound) mod.imports.set(local, { module: target, name });
        }
      } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && !node.isTypeOnly) {
        edge(node.moduleSpecifier, node.exportClause && ts.isNamedExports(node.exportClause) ? node.exportClause.elements.filter((e) => !e.isTypeOnly).map((e) => (e.propertyName ?? e.name).text) : ["*"]);
      } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === "require"))) edge(node.arguments[0], ["*"]);
      ts.forEachChild(node, visit);
    };
    visit(file);
    return mod;
  };

  /** The way from a file to the database, or null. Stops at the reads listed as public. */
  const way = (path: string, seen = new Set<string>()): string[] | null => {
    if (!(path in all) || seen.has(path)) return null;
    seen.add(path);
    if (all[path].includes("SUPABASE_SERVICE_ROLE_KEY") && !NAMES_THE_KEY.includes(path)) return [path];
    for (const { module, names } of read(path).edges) {
      if (DATABASE.test(module) || module.startsWith("an address")) return [path, module];
      if (names.every((n) => PUBLIC_READS[module]?.includes(n))) continue;
      const rest = way(module, seen);
      if (rest) return [path, ...rest];
    }
    return null;
  };
  return { read, way };
}

/** Ways to serve data that no route file shows. */
export function hiddenDoors(all: Source): string[] {
  const { way } = reader(all);
  const problems: string[] = [];
  for (const path of Object.keys(all).sort()) {
    if (/^(src\/pages|pages|app)\//.test(path)) problems.push(`${path}: only src/app is served, and only src/app is checked`);
    // Anywhere, not only at the start of a line or a file: `async () => { "use server"; … }` is a door too.
    if (/["'`]use server["'`]/.test(all[path])) problems.push(`${path}: a server action answers strangers without a guard; make it an API route`);
    if (path.startsWith("src/app/") && !/\/route\.\w+$/.test(path)) {
      const found = way(path);
      if (found) problems.push(`${path}: reads the database while rendering (${found.slice(1).join(" > ")}); read it through a guarded API`);
    }
  }
  return problems;
}

/** Null when the guard stands before everything else in this handler; otherwise what is wrong. */
export function guardFirst(all: Source, path: string, method: string, guard: "admin" | "phone"): string | null {
  const { read, way } = reader(all);
  const { file, imports } = read(path);
  const own = new Map<string, ts.Node>();
  for (const s of file.statements) {
    if (ts.isFunctionDeclaration(s) && s.name) own.set(s.name.text, s);
    if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) if (ts.isIdentifier(d.name)) own.set(d.name.text, d);
  }
  const handler = own.get(method);
  if (!handler || !ts.isFunctionDeclaration(handler) || !handler.body) return `${method} must be a plain function in this file`;
  const request = handler.parameters[0] && ts.isIdentifier(handler.parameters[0].name) ? handler.parameters[0].name.text : null;

  const comesFrom = (node: ts.Node, name: string, module: string) => {
    const from = ts.isIdentifier(node) ? imports.get(node.text) : undefined;
    return from?.name === name && from.module === module;
  };
  const callOf = (node: ts.Node | undefined, name: string, module: string) =>
    node && ts.isCallExpression(node) && comesFrom(node.expression, name, module) && node.arguments[0] && ts.isIdentifier(node.arguments[0]) && node.arguments[0].text === request ? node : null;

  /** What a piece of code that runs before the guard could get at, in helpers of this file too. */
  const early = (node: ts.Node, inHelper = false, seen = new Set<ts.Node>()): string | null => {
    if (seen.has(node)) return null;
    seen.add(node);
    if ((ts.isReturnStatement(node) || ts.isThrowStatement(node)) && !inHelper) return "it can answer before the guard";
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) return "it loads code before the guard";
    if (ts.isTypeNode(node)) return null;
    if (ts.isIdentifier(node)) {
      // The `json` of request.json() and the `invite` of { invite: 1 } are names, not values.
      if ((ts.isPropertyAccessExpression(node.parent) || ts.isPropertyAssignment(node.parent)) && node.parent.name === node) return null;
      const from = imports.get(node.text);
      if (from && (DATABASE.test(from.module) || way(from.module))) return `it uses ${node.text} before the guard`;
      const mine = own.get(node.text);
      return mine && mine !== handler ? early(mine, true, seen) : null;
    }
    let found: string | null = null;
    ts.forEachChild(node, (child) => void (found ??= early(child, inHelper || ts.isFunctionLike(node), seen)));
    return found;
  };

  const [name, module] = GUARDS[guard];
  // A default value is worked out before the first line runs.
  const inDefaults = handler.parameters.map((p) => early(p, true)).find(Boolean);
  if (inDefaults) return inDefaults;
  const steps = handler.body.statements;
  for (const [i, step] of steps.entries()) {
    const call = ts.isReturnStatement(step) ? callOf(step.expression, name, module) : null;
    // The work itself runs after the guard; the options are worked out before it.
    if (call) return call.arguments.slice(2).map((a) => early(a)).find(Boolean) ?? null;
    if (guard === "admin" && ts.isVariableStatement(step) && step.declarationList.declarations.length === 1) {
      const [d] = step.declarationList.declarations;
      if (d.initializer && ts.isAwaitExpression(d.initializer) && callOf(d.initializer.expression, "checkAdmin", "src/lib/journal/admin-auth.ts")) {
        const next = steps[i + 1];
        const turnsAway = next && ts.isIfStatement(next) && next.expression.getText() === `!${d.name.getText()}.ok` && (ts.isReturnStatement(next.thenStatement) || (ts.isBlock(next.thenStatement) && next.thenStatement.statements.some(ts.isReturnStatement)));
        if (!turnsAway) return "checkAdmin must be followed at once by `if (!auth.ok) return …`";
        // The refusal is for strangers: it may answer, but not with anything from the database.
        return early(next.thenStatement, true);
      }
    }
    const problem = early(step);
    if (problem) return problem;
  }
  return `it never comes to ${name}`;
}
