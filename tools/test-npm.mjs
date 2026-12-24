/**
 * Installs the packed npm package in an empty project, and tries the library
 * and the command line client with plain Node.
 *
 * Usage: deno task build-npm && npm pack ./npm && node tools/test-npm.mjs
 *
 * @file tools/test-npm.mjs
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const { name, version } = JSON.parse(readFileSync("npm/package.json", "utf8"));
const tarball = resolve(
  `${name.replace("@", "").replace("/", "-")}-${version}.tgz`,
);
const cwd = mkdtempSync(join(tmpdir(), "cross-kv-"));
const run = (command, input) =>
  execSync(command, { cwd, input, encoding: "utf8" });

try {
  writeFileSync(join(cwd, "package.json"), '{ "type": "module" }');
  run(`npm install "${tarball}"`);

  writeFileSync(
    join(cwd, "library.js"),
    `import { KV } from "${name}";
let db = new KV();
await db.open("test.db");
await db.set(["users", 1], { name: "Bob" });
await db.vacuum();
await db.close();
db = new KV();
await db.open("test.db");
console.log((await db.get(["users", 1])).data.name);
await db.close();
`,
  );
  assert.equal(run("node library.js").trim(), "Bob");

  const output = run("npx --no-install ckv", "help\n");
  assert.ok(output.includes(`v${version}`), output);

  console.log(`${name} ${version} works on Node ${process.version}`);
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
