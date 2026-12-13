// Сервер напоминаний «Мой рацион».
// Хранит только: адрес подписки браузера, часовой пояс, время напоминаний, названия приёмов
// и отметки «сделано сегодня». Данных о еде, весе и тренировках здесь нет.
import { sendPush } from "./webpush.js";

const MAX_SUBS = 100;      // защита бесплатной базы от засорения
const WINDOW_MIN = 30;     // если минута пропущена, напомнить в течение получаса
const MAX_BODY = 8192;

const json = (data, status, cors) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...cors } });

function corsFor(req, env) {
  const origin = req.headers.get("Origin") || "";
  const allowed = String(env.ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
  if (!allowed.includes(origin)) return null;
  return { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400", Vary: "Origin" };
}
async function idOf(endpoint) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint)));
  return [...h.slice(0, 16)].map(b => b.toString(16).padStart(2, "0")).join("");
}
const vapidOf = env => ({ publicKey: env.VAPID_PUBLIC, privateJwk: env.VAPID_PRIVATE, subject: env.VAPID_SUBJECT });
const parse = (s, d) => { try { return s ? JSON.parse(s) : d } catch { return d } };
const validTz = tz => { try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true } catch { return false } };

function cleanCfg(c) {
  c = c && typeof c === "object" ? c : {};
  const items = {};
  for (const [k, v] of Object.entries(c.items || {}).slice(0, 12)) {
    if (/^[\w-]{1,32}$/.test(k) && v && /^\d{2}:\d{2}$/.test(v.t)) items[k] = { on: !!v.on, t: v.t };
  }
  const names = {};
  for (const [k, v] of Object.entries(c.names || {}).slice(0, 12)) names[k] = String(v).slice(0, 40);
  const week = Array.isArray(c.week) ? c.week.slice(0, 7).map(x => (x ? String(x).slice(0, 60) : null)) : [];
  return { on: c.on !== false, items, names, week };
}
function cleanDay(d) {
  d = d && typeof d === "object" ? d : {};
  const keys = a => (Array.isArray(a) ? a.filter(x => typeof x === "string").slice(0, 20) : []);
  const out = { date: /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : "", done: keys(d.done), off: keys(d.off) };
  if ("train" in d) out.train = d.train ? String(d.train).slice(0, 60) : null;
  return out;
}

/* Время в часовом поясе пользователя */
function localNow(tz, at = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" })
    .formatToParts(at).map(x => [x.type, x.value]));
  const wd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday);
  return { date: `${p.year}-${p.month}-${p.day}`, wd, mins: Number(p.hour) * 60 + Number(p.minute) };
}
const hm = t => { const [h, m] = String(t).split(":").map(Number); return (h || 0) * 60 + (m || 0) };

/* Какие напоминания пора отправить этой подписке прямо сейчас */
export function dueReminders(row, at = new Date()) {
  const cfg = parse(row.cfg, {}), day = parse(row.day, {}), sent = parse(row.sent, {});
  if (!cfg.on) return [];
  const L = localNow(row.tz || "UTC", at), today = day.date === L.date ? day : { done: [], off: [] };
  const already = sent.date === L.date ? sent.keys || [] : [];
  const out = [];
  for (const [key, it] of Object.entries(cfg.items || {})) {
    if (!it.on) continue;
    const t = hm(it.t);
    if (L.mins < t || L.mins >= t + WINDOW_MIN) continue;
    if (already.includes(key) || (today.done || []).includes(key) || (today.off || []).includes(key)) continue;
    if (key === "weight") out.push({ key, title: "Вес", body: "Взвесьтесь и запишите результат", url: "./?go=weight" });
    else if (key === "train") {
      const name = "train" in today ? today.train : (cfg.week || [])[L.wd];
      if (name) out.push({ key, title: "Тренировка", body: `По плану: ${name}`, url: "./?go=train" });
    } else out.push({ key, title: (cfg.names || {})[key] || "Приём пищи", body: "Пора поесть. Отметьте в приложении, когда поедите", url: "./" });
  }
  return out.map(x => ({ ...x, date: L.date }));
}

async function runCron(env) {
  const { results } = await env.DB.prepare("SELECT id, sub, tz, cfg, day, sent FROM subs").all();
  for (const row of results || []) {
    const due = dueReminders(row);
    if (!due.length) continue;
    const sub = parse(row.sub, null);
    const sent = parse(row.sent, {}), date = due[0].date;
    const keys = sent.date === date ? sent.keys || [] : [];
    let gone = false;
    for (const d of due) {
      let status = 0;
      try { status = await sendPush(sub, { title: d.title, body: d.body, url: d.url, tag: d.key }, vapidOf(env)) } catch (e) { console.log("push error", row.id, String(e)) }
      if (status === 404 || status === 410) { gone = true; break }
      if (status >= 200 && status < 300) keys.push(d.key);
      else console.log("push status", row.id, status);
    }
    if (gone) await env.DB.prepare("DELETE FROM subs WHERE id = ?").bind(row.id).run();
    else await env.DB.prepare("UPDATE subs SET sent = ? WHERE id = ?").bind(JSON.stringify({ date, keys }), row.id).run();
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), cors = corsFor(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: cors ? 204 : 403, headers: cors || {} });
    if (req.method === "GET" && url.pathname === "/") return new Response("ok");
    if (!cors) return json({ error: "origin" }, 403, {});
    if (req.method === "GET" && url.pathname === "/key") return json({ publicKey: env.VAPID_PUBLIC }, 200, cors);
    if (req.method !== "POST") return json({ error: "method" }, 405, cors);

    const text = await req.text();
    if (text.length > MAX_BODY) return json({ error: "too large" }, 413, cors);
    const body = parse(text, null);
    if (!body) return json({ error: "bad json" }, 400, cors);

    if (url.pathname === "/sub") {
      const s = body.sub;
      if (!s || typeof s.endpoint !== "string" || !s.endpoint.startsWith("https://") || !s.keys || !s.keys.p256dh || !s.keys.auth) return json({ error: "bad subscription" }, 400, cors);
      const tz = validTz(body.tz) ? body.tz : "UTC";
      const id = await idOf(s.endpoint);
      const exists = await env.DB.prepare("SELECT 1 FROM subs WHERE id = ?").bind(id).first();
      if (!exists) {
        const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM subs").first();
        if (n >= MAX_SUBS) return json({ error: "full" }, 429, cors);
      }
      const sub = JSON.stringify({ endpoint: s.endpoint, keys: { p256dh: String(s.keys.p256dh), auth: String(s.keys.auth) } });
      await env.DB.prepare(`INSERT INTO subs (id, sub, tz, cfg, day, sent, updated) VALUES (?1, ?2, ?3, ?4, ?5, '{}', ?6)
        ON CONFLICT(id) DO UPDATE SET sub = ?2, tz = ?3, cfg = ?4, day = COALESCE(?5, day), updated = ?6`)
        .bind(id, sub, tz, JSON.stringify(cleanCfg(body.cfg)), body.day ? JSON.stringify(cleanDay(body.day)) : null, Date.now()).run();
      return json({ id }, 200, cors);
    }
    const id = typeof body.id === "string" && /^[0-9a-f]{32}$/.test(body.id) ? body.id : null;
    if (!id) return json({ error: "id" }, 400, cors);
    const row = await env.DB.prepare("SELECT id, sub FROM subs WHERE id = ?").bind(id).first();
    if (!row) return json({ error: "unknown" }, 404, cors);

    if (url.pathname === "/state") {
      await env.DB.prepare("UPDATE subs SET day = ?, updated = ? WHERE id = ?").bind(JSON.stringify(cleanDay(body.day)), Date.now(), id).run();
      return json({ ok: true }, 200, cors);
    }
    if (url.pathname === "/test") {
      const status = await sendPush(parse(row.sub, null), { title: "Мой рацион", body: "Уведомления работают", url: "./", tag: "test" }, vapidOf(env));
      if (status === 404 || status === 410) await env.DB.prepare("DELETE FROM subs WHERE id = ?").bind(id).run();
      return json({ status }, 200, cors);
    }
    if (url.pathname === "/unsub") {
      await env.DB.prepare("DELETE FROM subs WHERE id = ?").bind(id).run();
      return json({ ok: true }, 200, cors);
    }
    return json({ error: "not found" }, 404, cors);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runCron(env));
  },
};
