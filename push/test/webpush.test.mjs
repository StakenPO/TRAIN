// node push/test/webpush.test.mjs
// Шифрование проверяется расшифровкой независимым кодом на node:crypto (как это делает браузер),
// подпись VAPID — проверкой ключом, расписание — на заданных датах.
import assert from "node:assert/strict";
import nodeCrypto from "node:crypto";
import { encrypt, vapidAuth, generateVapid, b64u, unb64u } from "../src/webpush.js";
import { dueReminders } from "../src/worker.js";

/* Сторона браузера: ключи подписки и расшифровка по RFC 8291 */
const ua = nodeCrypto.createECDH("prime256v1"); ua.generateKeys();
const auth = nodeCrypto.randomBytes(16);
const sub = { p256dh: b64u(ua.getPublicKey()), auth: b64u(auth) };

function decrypt(body) {
  body = Buffer.from(body);
  const salt = body.subarray(0, 16), rs = body.readUInt32BE(16), idlen = body[20], keyid = body.subarray(21, 21 + idlen), ct = body.subarray(21 + idlen);
  assert.equal(rs, 4096); assert.equal(idlen, 65);
  const ecdh = ua.computeSecret(keyid);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), ua.getPublicKey(), keyid]);
  const prkKey = nodeCrypto.createHmac("sha256", auth).update(ecdh).digest();
  const ikm = nodeCrypto.createHmac("sha256", prkKey).update(Buffer.concat([keyInfo, Buffer.from([1])])).digest();
  const prk = nodeCrypto.createHmac("sha256", salt).update(ikm).digest();
  const cek = nodeCrypto.createHmac("sha256", prk).update(Buffer.from("Content-Encoding: aes128gcm\0\x01")).digest().subarray(0, 16);
  const nonce = nodeCrypto.createHmac("sha256", prk).update(Buffer.from("Content-Encoding: nonce\0\x01")).digest().subarray(0, 12);
  const d = nodeCrypto.createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  assert.equal(plain[plain.length - 1], 2, "последняя запись заканчивается разделителем 0x02");
  return plain.subarray(0, plain.length - 1).toString("utf8");
}

const msg = JSON.stringify({ title: "Обед", body: "Пора поесть ✓", url: "./" });
for (let i = 0; i < 3; i++) assert.equal(decrypt(await encrypt(msg, sub.p256dh, sub.auth)), msg);
console.log("ok  шифрование: браузер расшифровывает сообщение");

/* VAPID: подпись проверяется открытым ключом, поля JWT верные */
const v = await generateVapid();
assert.equal(unb64u(v.publicKey).length, 65);
const h = await vapidAuth("https://web.push.apple.com/QGz3-abc", v.publicKey, v.privateJwk, "https://stakenpo.github.io/TRAIN/", 1_800_000_000);
const m = h.match(/^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/);
assert.ok(m, "формат заголовка");
const claims = JSON.parse(Buffer.from(unb64u(m[2])).toString());
assert.deepEqual(claims, { aud: "https://web.push.apple.com", exp: 1_800_000_000 + 43200, sub: "https://stakenpo.github.io/TRAIN/" });
assert.equal(m[4], v.publicKey);
const pub = await crypto.subtle.importKey("raw", unb64u(v.publicKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, unb64u(m[3]), new TextEncoder().encode(m[1] + "." + m[2])));
console.log("ok  VAPID: подпись верна");

/* Расписание. 14.12.2026 — понедельник; 08:10 UTC = 09:10 в Берлине */
const at = new Date("2026-12-14T08:10:00Z");
const row = (day = {}, sent = {}, cfgOver = {}) => ({
  tz: "Europe/Berlin",
  cfg: JSON.stringify({ on: true, items: { weight: { on: true, t: "08:00" }, breakfast: { on: true, t: "09:00" }, lunch: { on: true, t: "13:30" }, train: { on: true, t: "09:05" } }, names: { breakfast: "Завтрак" }, week: ["Ноги", null, null, null, null, null, null], ...cfgOver }),
  day: JSON.stringify(day), sent: JSON.stringify(sent),
});
const keys = r => dueReminders(r, at).map(x => x.key).sort();
assert.deepEqual(keys(row()), ["breakfast", "train"], "вес в 08:00 — уже больше 30 минут назад; обед ещё не пора");
assert.deepEqual(keys(row({ date: "2026-12-14", done: ["breakfast"] })), ["train"], "отмеченное не напоминаем");
assert.deepEqual(keys(row({ date: "2026-12-13", done: ["breakfast"] })), ["breakfast", "train"], "вчерашние отметки не считаются");
assert.deepEqual(keys(row({}, { date: "2026-12-14", keys: ["breakfast"] })), ["train"], "второй раз не шлём");
assert.deepEqual(keys(row({ date: "2026-12-14", train: null })), ["breakfast"], "тренировку сегодня отменили");
assert.deepEqual(keys(row({ date: "2026-12-14", off: ["breakfast"] })), ["train"], "пропуск приёма");
assert.deepEqual(keys(row({}, {}, { on: false })), [], "всё выключено");
assert.equal(dueReminders(row(), at).find(x => x.key === "breakfast").title, "Завтрак");
assert.equal(dueReminders(row(), at)[0].date, "2026-12-14");
assert.deepEqual(dueReminders(row(), new Date("2026-12-15T08:10:00Z")).map(x => x.key), ["breakfast"], "во вторник тренировки нет");
console.log("ok  расписание: время, отметки, повторы, дни недели");
