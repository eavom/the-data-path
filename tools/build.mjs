// npm run build: src/ into build/. tools/local.mjs builds the same way, on every change.
import { build } from "esbuild";

export const options = { entryPoints: ["src/app.js", "src/publish.js", "src/site.css"], bundle: true, minify: true, format: "iife", target: "es2022", outdir: "build", logLevel: "warning" };
if (process.argv[1]?.endsWith("build.mjs")) await build(options);
