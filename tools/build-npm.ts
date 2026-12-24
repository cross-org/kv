/**
 * Builds the npm package `@hexagon/cross-kv` from the same source as `@cross/kv` on JSR.
 *
 * Usage: deno task build-npm
 *
 * The package ends up in ./npm, ready for `npm publish`. Dependencies from JSR
 * are inlined, only cbor-x is a regular npm dependency.
 *
 * @file tools/build-npm.ts
 */
import { build, emptyDir } from "@deno/dnt";
import config from "../deno.json" with { type: "json" };

const name = "@hexagon/cross-kv";
const outDir = "./npm";

await emptyDir(outDir);

await build({
  entryPoints: [
    "./mod.ts",
    { kind: "bin", name: "ckv", path: "./src/cli/mod.ts" },
  ],
  outDir,
  shims: {},
  // ESM only, same as the source
  scriptModule: false,
  // The tests run in tests.yaml, against the source
  test: false,
  // The source uses types from the Deno namespace, checked by `deno check`
  typeCheck: false,
  package: {
    name,
    version: config.version,
    description:
      "A fast, lightweight, powerful and cross-platform key-value database for Node.js, Deno and Bun.",
    keywords: ["kv", "key-value", "database", "embedded", "cross-platform"],
    license: "MIT",
    // For tools that do not read `exports`
    main: "./esm/mod.js",
    types: "./esm/mod.d.ts",
    author: "Hexagon <hexagon@56k.guru>",
    homepage: "https://kv.56k.guru",
    repository: {
      type: "git",
      url: "git+https://github.com/cross-org/kv.git",
    },
    bugs: { url: "https://github.com/cross-org/kv/issues" },
    engines: { node: ">=18" },
    // Scoped packages are private by default
    publishConfig: { access: "public" },
  },
  async postBuild() {
    await Deno.copyFile("LICENSE", `${outDir}/LICENSE`);
    // Same README, but importing from the npm package
    const readme = await Deno.readTextFile("README.md");
    await Deno.writeTextFile(
      `${outDir}/README.md`,
      readme.replaceAll('from "@cross/kv"', `from "${name}"`),
    );
  },
});
