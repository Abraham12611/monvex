// Copy the SDK sources into the app so the bundle has exactly one copy of
// @solana/web3.js and @anchor-lang/core (two copies break `instanceof PublicKey`).
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "../../../packages/sdk/src");
const dst = join(here, "../src/sdk");
if (!existsSync(src)) {
  // Deployed from apps/web alone (e.g. Vercel CLI): use the committed copy.
  console.log("sdk source not found; using committed copy in src/sdk");
  process.exit(0);
}
rmSync(dst, { recursive: true, force: true });
mkdirSync(dst, { recursive: true });
cpSync(src, dst, { recursive: true });
console.log("sdk synced ->", dst);
