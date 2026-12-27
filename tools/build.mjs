// npm run build: src/ into build/. tools/local.mjs builds the same way, on every change.
import { existsSync, readdirSync } from "node:fs";
import { build } from "esbuild";

export const themes = () => !existsSync("src/themes") ? [] : readdirSync("src/themes").filter(f => f.endsWith(".css") && f !== "kit.css").map(f => f.slice(0, -4)).sort();

export const options = { entryPoints: ["src/app.js", "src/publish.js", "src/site.css", "src/themes/*.css"], bundle: true, minify: true, format: "iife", target: "es2022", outbase: "src", outdir: "build", logLevel: "warning" };
if (process.argv[1]?.endsWith("build.mjs")) await build(options);
