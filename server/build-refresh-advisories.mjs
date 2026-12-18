import { buildSync } from "esbuild";

buildSync({
  entryPoints: ["src/refresh-advisories.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: "dist/refresh-advisories.mjs",
  target: "node22",
  banner: {
    js: 'import { createRequire } from "module"; const require = createRequire(import.meta.url);',
  },
});
console.log("built dist/refresh-advisories.mjs");
