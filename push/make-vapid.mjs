// Создаёт ключи VAPID: открытый вписывается в wrangler.toml, закрытый уходит в секрет Cloudflare
// через stdin и нигде не сохраняется. Запуск: node make-vapid.mjs
import { generateVapid } from "./src/webpush.js";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const v = await generateVapid();
const r = spawnSync("npx --yes wrangler@4.173.1 secret put VAPID_PRIVATE", { input: v.privateJwk, shell: true, encoding: "utf8", env: { ...process.env, WRANGLER_HIDE_BANNER: "true" } });
process.stdout.write(r.stdout || ""); process.stderr.write(r.stderr || "");
if (r.status !== 0) { console.error("Секрет не записан, wrangler.toml не изменён"); process.exit(1); }
const toml = readFileSync("wrangler.toml", "utf8").replace(/VAPID_PUBLIC = ".*"/, `VAPID_PUBLIC = "${v.publicKey}"`);
writeFileSync("wrangler.toml", toml);
console.log("VAPID_PUBLIC=" + v.publicKey);
