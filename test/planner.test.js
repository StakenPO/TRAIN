// Этап 6.1: планировщик на 7 дней. node test/planner.test.js
// Правила проверяет отдельный код ниже, а не PLANNER.check: ошибка в модуле не может скрыть саму себя.
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const MENU = require('../menu.js'), LIB = require('../library.js'), PREP = require('../prep.js'), P = require('../planner.js');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const CAT = new Function('window', html.slice(html.indexOf('const CATALOG=['), html.indexOf('/* ---------- Идеи блюд')) + ';return CATALOG')({});
const by = new Map(CAT.map(c => [c.id, c])); MENU.ING.forEach(c => by.has(c.id) || by.set(c.id, c));
const prod = id => by.get(id), price = id => (by.get(id) || {}).eur || MENU.PRICE[id] || 0;
const pack = (id, g) => { const k = MENU.PACKS[id]; return k ? Math.max(1, Math.ceil(g / k[0])) * k[0] : g <= 200 ? Math.ceil(g / 50) * 50 : Math.ceil(g / 100) * 100 };
const keepOf = (name, it) => PREP.keepFor([name].concat(it.filter(x => x[1] > 5).map(x => by.get(x[0]).name))).days;
const DISHES = MENU.DISHES.concat(LIB.DISHES).map(d => ({ id: d.id, m: d.m, name: d.name, t: d.t, items: d.it, keep: keepOf(d.name, d.it) }));
const S4 = [{ key: 'breakfast', share: 0.25 }, { key: 'lunch', share: 0.35 }, { key: 'snack', share: 0.15 }, { key: 'dinner', share: 0.25 }];
const S3 = [{ key: 'breakfast', share: 0.3 }, { key: 'lunch', share: 0.38 }, { key: 'dinner', share: 0.32 }];
const S5 = [{ key: 'breakfast', share: 0.22 }, { key: 'lunch', share: 0.28 }, { key: 'snack', share: 0.13 }, { key: 'dinner', share: 0.25 }, { key: 'late', share: 0.12 }];
const T = (kcal, p, f) => ({ kcal, p, f, c: Math.max(0, (kcal - p * 4 - f * 9) / 4) });
const DAY0 = '2026-12-15', iso = n => P.isoAdd(DAY0, n);
const mk = o => Object.assign({ today: DAY0, days: 7, seed: 1, slots: S4, target: T(2200, 160, 70), dishes: DISHES, prod, price, pack }, o);

if (process.argv[2] === '--hash') { // для проверки часовых поясов
  console.log(JSON.stringify([1, 2].map(seed => P.build(mk({ seed, today: '2026-03-27', stock: { chicken: [{ id: 'a', g: 900, exp: '2026-03-29' }] } }))))); process.exit(0) }

let n = 0; const bad = [];
const ok = (c, t) => { n++; if (!c) { bad.push(t); if (bad.length < 25) console.error('  ✗ ' + t) } };
const eq = (a, b, t) => ok(JSON.stringify(a) === JSON.stringify(b), t + ': ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b));
let sd = 20261215; const rnd = () => { sd = (sd + 0x6D2B79F5) | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
const pick = a => a[Math.floor(rnd() * a.length)], chance = p => rnd() < p;
const meals = p => p.days.flatMap(d => d.meals.map(m => Object.assign({ iso: d.iso }, m)));
const sumBy = L => L.reduce((a, [k, g]) => (a[k] = (a[k] || 0) + g, a), {});
const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const find = (p, i, s) => p.days.find(d => d.iso === i).meals.find(m => m.slot === s);
const deepFreeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deepFreeze) } return o };
const issue = (p, c) => p.issues.filter(x => x.code === c);

/* ---------- Независимая проверка плана ---------- */
function audit(I, p, w) {
  const e = [], R = Object.assign({ when: 'evening', portions: [1, 1.5] }, I.rules), D = new Map(I.dishes.map(d => [d.id, d])), M = meals(p), fx = (i, s) => ((I.fixed || {})[i] || {})[s];
  const xp = new Set((I.exclude || {}).products || []), xd = new Set((I.exclude || {}).dishes || []), ident = I.ident || (x => x);
  if (p.days.map(d => d.iso).join() !== [...Array(I.days || 7)].map((_, k) => P.isoAdd(I.today, k)).join()) e.push('дни');
  p.days.forEach(d => { if (d.meals.map(m => m.slot).join() !== I.slots.map(s => s.key).join()) e.push(d.iso + ' приёмы') });
  M.forEach(m => { const f = fx(m.iso, m.slot), d = D.get(m.dish), at = m.iso + ' ' + m.slot;
    if (f) { if (f.kind === 'lock' ? m.kind !== 'skip' && (m.dish !== (f.dish === undefined ? null : f.dish) || m.k !== (f.k || 1) || !m.lock) : m.kind !== f.kind || (m.ref || null) !== (f.ref || null)) e.push(at + ' неприкосновенное изменено'); return }
    if (m.kind !== 'fresh' && m.kind !== 'cook') return;
    if (xd.has(m.dish) || m.items.some(([x]) => xp.has(x) || xp.has(ident(x)))) e.push(at + ' исключённое ' + m.dish);
    if (!R.portions.includes(m.k)) e.push(at + ' порция ' + m.k);
    const src = d.items.filter(x => x[1] > 0); if (m.items.length !== src.length || m.items.some((x, i) => x[0] !== src[i][0] || Math.abs(x[1] / src[i][1] - m.k) > 1e-3)) e.push(at + ' граммы подогнаны');
    if (m.kind === 'cook') { const c = p.cooks.find(x => x.key === m.cook); if (!c) { e.push(at + ' нет готовки'); return }
      const a = dayDiff(c.iso, m.iso); if (a < 0 || a > d.keep) e.push(at + ' срок хранения: ' + a + ' при ' + d.keep); if (a === 0 && R.when !== 'day' && m.slot !== 'dinner') e.push(at + ' раньше готовки') } });
  p.cooks.forEach(c => { const z = M.filter(m => m.cook === c.key); if (z.length !== c.n || z.length !== c.cells.length) e.push(c.key + ' порций ' + c.n + ' приёмов ' + z.length) });
  // каждая порция учтена в потребности ровно один раз: ни двойного, ни пропущенного резерва
  const need = sumBy(p.needs.map(x => [x.pid, x.g])), eat = sumBy(M.filter(m => m.kind === 'fresh' || m.kind === 'cook').flatMap(m => m.items));
  new Set(Object.keys(need).concat(Object.keys(eat))).forEach(k => { if (Math.abs((need[k] || 0) - (eat[k] || 0)) > 0.05) e.push('резерв ' + k + ': ' + need[k] + ' при ' + eat[k]) });
  p.cooks.forEach(c => c.items.forEach(([x]) => { if (!p.needs.some(q => q.pid === x && q.iso === (c.iso < I.today ? I.today : c.iso))) e.push('продукт не ко дню готовки') }));
  // покупки: точная нехватка по срокам партий (формула разреза, другой метод, чем в модуле)
  const all = (I.needs || []).concat(p.needs).map(x => ({ k: ident(x.pid), g: x.g, iso: x.iso })), keys = new Set(all.map(x => x.k));
  keys.forEach(k => { const N = all.filter(x => x.k === k), Lt = ((I.stock || {})[k] || []).filter(l => l.g > 0.05 && !(l.exp && l.exp < I.today)); let sh = 0;
    [...new Set(N.map(x => x.iso))].forEach(t => { sh = Math.max(sh, N.filter(x => x.iso >= t).reduce((a, x) => a + x.g, 0) - Lt.filter(l => !l.exp || l.exp >= t).reduce((a, l) => a + l.g, 0)) });
    const b = p.buy.find(x => x.pid === k); if (Math.abs((b ? b.need : 0) - sh) > 0.2 + N.length * 0.05) e.push('покупка ' + k + ': ' + (b ? b.need : 0) + ' при нехватке ' + sh.toFixed(1)); if (b && b.g < b.need - 0.05) e.push('упаковка меньше нужного ' + k) });
  p.buy.forEach(b => { if (!keys.has(b.pid)) e.push('лишняя покупка ' + b.pid) });
  // итог дня: сумма приёмов и съеденного
  p.days.forEach(d => { const a = d.meals.reduce((x, m) => x + (m.kind === 'out' ? 0 : m.mac[0]), ((I.ate || {})[d.iso] || [0])[0]); if (Math.abs(a - d.tot[0]) > 1) e.push(d.iso + ' итог ' + d.tot[0] + ' ≠ ' + a) });
  if (JSON.stringify(P.check(I, p)) !== '[]') e.push('PLANNER.check: ' + P.check(I, p)[0]);
  ok(!e.length, w + ': ' + e.slice(0, 3).join('; ')); return p }
const run = (o, w, opt) => { const I = mk(o); return audit(I, P.build(I, opt), w) };

/* ---------- 1. Расход партий по датам ---------- */
{ const L = (stock, plan, needs, x) => P.ledger(Object.assign({ today: iso(0), until: iso(6), stock: { a: stock }, plan: plan.map(([g, d]) => ({ pid: 'a', g, iso: iso(d) })), needs: (needs || []).map(([g, d]) => ({ pid: 'a', g, iso: iso(d) })) }, x)), sh = r => r.short[0] ? r.short[0].g : 0;
  eq(sh(L([{ id: 1, g: 400, exp: iso(1) }], [[400, 5]])), 400, 'срок завтра, блюдо через 5 дней — продукта нет');
  eq(L([{ id: 1, g: 400, exp: iso(1) }], [[400, 5]]).waste.length, 1, 'и он пропадёт');
  eq(sh(L([{ id: 1, g: 400, exp: iso(5) }], [[400, 5]])), 0, 'срок в день использования — годен');
  eq(sh(L([{ id: 1, g: 400, exp: iso(4) }], [[400, 5]])), 400, 'срок за день до использования — не годен');
  eq(sh(L([{ id: 1, g: 400 }], [[400, 6]])), 0, 'без срока — годен');
  eq(L([{ id: 1, g: 400, exp: iso(-1) }], [[400, 0]]).expired.length, 1, 'просроченное не используется');
  eq(L([{ id: 'late', g: 300, exp: iso(6) }, { id: 'soon', g: 300, exp: iso(2) }], [[300, 2], [300, 6]]).use.map(u => u.lot), ['soon', 'late'], 'сначала ближайший срок');
  const r = L([{ id: 1, g: 500 }], [[300, 0]], [[400, 3]]); eq([r.short[0].g, r.short[0].own], [200, 200], 'чужой резерв берёт первым'); eq(r.use.filter(u => u.ext)[0].g, 400, 'чужой резерв полностью');
  eq(P.ledger({ today: iso(0), stock: {}, plan: [{ pid: 'a', g: 100, iso: iso(3) }, { pid: 'a', g: 50, iso: iso(1) }] }).short[0].by, iso(1), 'купить к первому дню нехватки');
  for (let i = 0; i < 400; i++) { const st = [...Array(Math.floor(rnd() * 4))].map((_, j) => ({ id: j, g: Math.round(rnd() * 500), exp: chance(0.3) ? null : iso(Math.floor(rnd() * 9) - 1) })), N = [...Array(1 + Math.floor(rnd() * 6))].map(() => [Math.round(1 + rnd() * 400), Math.floor(rnd() * 7)]), r2 = L(st, N);
    let w = 0; for (let t = 0; t < 7; t++) w = Math.max(w, N.filter(x => x[1] >= t).reduce((a, x) => a + x[0], 0) - st.filter(l => l.g > 0.05 && (!l.exp || l.exp >= iso(Math.max(t, 0))) && !(l.exp && l.exp < iso(0))).reduce((a, l) => a + l.g, 0));
    const lots = sumBy(r2.use.map(u => [u.lot, u.g])); if (Math.abs(sh(r2) - w) > 0.1 || Object.entries(lots).some(([k, g]) => g > st[k].g + 0.01) || r2.use.some(u => st[u.lot].exp && st[u.lot].exp < u.iso)) { ok(false, 'партии, случай ' + i); break } }
  n++ }

/* ---------- 2. Статистика попадания: полный выбор блюд ---------- */
const pct = (a, b) => (a / b * 100).toFixed(1) + ' %', table = [];
function stat(label, gen, N, opt) { const z = { d: 0, k5: 0, k10: 0, p: 0, ok: 0, bad: 0, dev: [], main: [], big: 0, meals: 0, cost: 0, ms: [], rep: 0 };
  for (let i = 0; i < N; i++) { const I = gen(i), t0 = process.hrtime.bigint(), p = P.build(I, opt); z.ms.push(Number(process.hrtime.bigint() - t0) / 1e6); audit(I, p, label + ' №' + i);
    p.days.forEach(d => { z.d++; const tg = typeof I.target === 'function' ? I.target(d.iso) : I.target, e = Math.abs(d.tot[0] - d.target.kcal) / tg.kcal * 100; z.dev.push(e); if (e <= 5) z.k5++; if (e <= 10) z.k10++; if (d.dev.p >= -5) z.p++; if (d.level === 'ok') z.ok++; if (d.level === 'bad') z.bad++ });
    const M = meals(p).filter(m => m.kind === 'fresh' || m.kind === 'cook'); z.meals += M.length; z.big += M.filter(m => m.k > 1).length; z.main.push(p.mains); z.cost += p.cost; z.rep = Math.max(z.rep, ...Object.values(sumBy(M.filter(m => m.slot === 'lunch' || m.slot === 'dinner').map(m => [m.dish, 1])))) }
  z.dev.sort((a, b) => a - b); z.ms.sort((a, b) => a - b); const q = (a, f) => a[Math.floor((a.length - 1) * f)];
  table.push([label, N, pct(z.k5, z.d), pct(z.k10, z.d), pct(z.p, z.d), pct(z.ok, z.d), q(z.dev, 0.5).toFixed(1), q(z.dev, 0.95).toFixed(1), q(z.dev, 1).toFixed(1), Math.min(...z.main) + '–' + Math.max(...z.main), z.rep, pct(z.big, z.meals), (z.cost / N).toFixed(0), q(z.ms, 0.5).toFixed(0) + '/' + q(z.ms, 1).toFixed(0)]); return z }
const full = (k, p, f, o) => i => mk(Object.assign({ seed: i + 1, today: iso(i), target: T(k, p, f) }, o));
const prof = [[1400, 110, 45], [1800, 140, 55], [2200, 160, 70], [2200, 200, 70], [2700, 170, 80], [3200, 180, 95], [3600, 190, 100]].map(a => [a, stat(a.join('/'), full(...a), 20)]);
// критерий 6.1: нормы 1800–2700 и полный выбор — не меньше 90 % дней в ±5 % и 100 % в ±10 %
prof.filter(([a]) => a[0] >= 1800 && a[0] <= 2700).forEach(([a, z]) => { ok(z.k5 / z.d >= 0.9, a + ': дней в ±5 % ' + pct(z.k5, z.d)); ok(z.k10 === z.d, a + ': дней в ±10 % ' + pct(z.k10, z.d)) });
prof.forEach(([a, z]) => ok(Math.min(...z.main) >= 4 && Math.max(...z.main) <= 7, a + ': основных блюд ' + Math.min(...z.main) + '–' + Math.max(...z.main)));
stat('2200, строго ×1', full(2200, 160, 70, { rules: { portions: [1] } }), 10); stat('3200, строго ×1', full(3200, 180, 95, { rules: { portions: [1] } }), 10);
stat('2200, 2 готовки', full(2200, 160, 70, { rules: { cooks: 2 } }), 10); stat('2200, днём', full(2200, 160, 70, { rules: { when: 'day' } }), 10); stat('2200, без готовок', full(2200, 160, 70, { rules: { cooks: 0 } }), 10);

/* ---------- 3. Ограниченный выбор ---------- */
const named = re => [...by.values()].filter(c => re.test(c.name)).map(c => c.id);
const FISH = named(/лосос|тунец|минтай|кревет|скумбр|рыб|треск/i), MILK = named(/творог|скир|кварк|йогурт|молок|сыр|слив|сметан|фета|моцар|протеин|халлуми|пармез|рикотт|harzer/i), MEAT = named(/кур|индей|говя|свин|фарш|ветчин|бекон|ростбиф|утк/i);
stat('без рыбы', full(2200, 160, 70, { exclude: { products: FISH } }), 10); stat('без молочного', full(2200, 160, 70, { exclude: { products: MILK } }), 10); stat('без мяса и рыбы', full(2200, 130, 75, { exclude: { products: MEAT.concat(FISH) } }), 10); stat('до 20 минут', full(2200, 160, 70, { rules: { maxT: 20, cookT: 20 } }), 10);

/* ---------- 4. Сотни случайных недель со всеми условиями сразу ---------- */
const pids = [...new Set(DISHES.flatMap(d => d.items.map(x => x[0])))];
const wild = i => { const kcal = Math.round(1400 + rnd() * 2200), slots = pick([S4, S4, S3, S5]), today = iso(Math.floor(rnd() * 400)), at = k => P.isoAdd(today, k), main = DISHES.filter(d => d.m === 'l' || d.m === 'd');
  const stock = {}; if (chance(0.7)) for (let k = 0; k < 25; k++) { const p = pick(pids); (stock[p] = stock[p] || []).push({ id: p + k, g: Math.round(rnd() * 1200), exp: chance(0.4) ? null : at(Math.floor(rnd() * 12) - 2) }) }
  const fixed = {}, put = (k, s, f) => { (fixed[at(k)] = fixed[at(k)] || {})[s] = f }; if (chance(0.4)) put(0, 'breakfast', { kind: 'eaten', name: 'Завтрак', mac: [450, 30, 12, 50] }); if (chance(0.3)) put(1 + Math.floor(rnd() * 5), 'dinner', { kind: 'out' });
  if (chance(0.4)) put(Math.floor(rnd() * 7), 'lunch', { kind: 'lock', dish: pick(main).id, k: pick([1, 1.5]) }); if (chance(0.2)) put(Math.floor(rnd() * 7), 'dinner', { kind: 'skip' });
  const supply = []; if (chance(0.4)) { const d = pick(main); supply.push({ id: 'rd1', kind: 'ready', dish: d.id, name: d.name, n: 1 + Math.floor(rnd() * 4), exp: at(Math.floor(rnd() * 4)), mac: [600, 45, 18, 60] }) }
  return mk({ today, seed: i + 1, slots, target: T(kcal, Math.round(kcal * (0.22 + rnd() * 0.1) / 4), Math.round(kcal * 0.27 / 9)), stock, fixed, supply, ate: chance(0.2) ? { [today]: [300, 10, 12, 35] } : {},
    needs: chance(0.3) ? [{ pid: pick(pids), g: 300, iso: at(2) }] : [], exclude: { products: chance(0.6) ? [...Array(1 + Math.floor(rnd() * 12))].map(() => pick(pids)) : [], dishes: chance(0.4) ? [...Array(5)].map(() => pick(DISHES).id) : [] },
    rules: { cooks: pick([0, 1, 2, 3, 3, 3, 4, 7]), when: pick(['evening', 'evening', 'day']), perCook: pick([1, 2, 2, 3]), maxT: pick([0, 20, 45]), maxTW: 0, cookT: pick([0, 45]), maxCost: pick([0, 1.5, 3]), budget: pick(['cheap', 'mid', 'any']), weekEur: pick([0, 50]) } }) };
const Z = stat('случайные недели', wild, 400);

/* ---------- 5. Неизменность данных и воспроизводимость ---------- */
{ const I = deepFreeze(mk({ stock: { chicken: [{ id: 'a', g: 800, exp: iso(2) }] }, fixed: { [iso(1)]: { lunch: { kind: 'lock', dish: 'o4', k: 1 } } }, supply: [{ id: 'r', n: 2, exp: iso(2), name: 'Плов', mac: [500, 30, 15, 60] }] }));
  I.dishes.length; const R0 = Math.random, N0 = Date.now; Math.random = Date.now = () => { throw new Error('часы или случайность') }; let a, b, c;
  try { a = P.build(I); b = P.build(I); P.repair(I, a, { type: 'day', iso: iso(3) }); P.replace(I, a, { iso: iso(2), slot: 'lunch', dish: 'o1' }); P.alternatives(I, a, { iso: iso(2), slot: 'dinner' }); c = true } catch (e) { ok(false, 'данные меняются или есть случайность: ' + e.message) } finally { Math.random = R0; Date.now = N0 }
  ok(c, 'вход не изменён, часы и Math.random не используются'); eq(a, b, 'одинаковые данные — одинаковый план'); audit(I, a, 'замороженный вход');
  const sh = DISHES.slice().sort(() => rnd() - 0.5), I2 = Object.assign({}, I, { dishes: sh }); eq(P.build(I2), a, 'порядок блюд в списке не важен');
  const j = P.job(I); let steps = 0; while (!j.run(1)) steps++; eq(j.result(), a, 'расчёт по частям даёт то же'); ok(steps > 20, 'частей достаточно, экран не замрёт: ' + steps); eq(JSON.parse(JSON.stringify(a)), a, 'план хранится в JSON');
  ok(new Set([1, 2, 3, 4, 5].map(seed => JSON.stringify(P.build(mk({ seed })).days.map(d => d.meals.map(m => m.dish))))).size >= 4, '«Другой вариант» даёт другие планы');
  const tz = ['UTC', 'Europe/Berlin', 'America/Los_Angeles', 'Pacific/Auckland'].map(z => cp.execFileSync(process.execPath, [__filename, '--hash'], { env: Object.assign({}, process.env, { TZ: z }), maxBuffer: 1e8 }).toString()); ok(tz.every(x => x === tz[0]) && tz[0].length > 1000, 'часовой пояс и перевод часов не влияют');
  const src = fs.readFileSync(path.join(ROOT, 'planner.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''); ok(!/Math\.random|Date\.now|new Date\(\)|fetch|XMLHttp|localStorage|document\b|Math\.(exp|log|pow|sin)/.test(src), 'нет сети, хранилища, часов и неточной математики') }

/* ---------- 6. Даты ---------- */
[['2026-12-28', 'конец года'], ['2028-02-26', 'високосный февраль'], ['2026-03-27', 'перевод часов весной'], ['2026-10-22', 'перевод часов осенью']].forEach(([d, t]) => run({ today: d }, t));
eq(P.build(mk({ today: '2028-02-26' })).days[3].iso, '2028-02-29', '29 февраля');

/* ---------- 7. Запасы ---------- */
{ const E = run({}, 'пустые запасы'); ok(E.buy.length > 5 && E.cost > 0 && E.buy.every(b => b.by >= DAY0 && b.by <= iso(6)), 'всё в покупках, с датами');
  const big = Object.fromEntries(pids.map(p => [p, [{ id: p, g: 20000 }]])), F = run({ stock: big }, 'запасов на всю неделю'); eq([F.buy.length, F.cost], [0, 0], 'покупать нечего');
  const old = Object.fromEntries(pids.map(p => [p, [{ id: p, g: 5000, exp: iso(-1) }]])), G = run({ stock: old }, 'всё просрочено'); ok(G.buy.length === E.buy.length && issue(G, 'expired')[0].items.length === pids.length, 'просроченное не используется, о нём сказано'); eq(G.days, E.days, 'и на план не влияет');
  // истекающая курица: план должен использовать её до срока чаще, чем план без этих сведений
  [['chicken', 600, 1], ['c_salmon', 300, 1.5], ['c_cauli', 400, 1.5], ['c_beef5', 400, 1.5]].forEach(([pid, g, more]) => { let hit = 0, base = 0; for (let s = 1; s <= 12; s++) { const st = { [pid]: [{ id: 'c', g, exp: iso(1) }] }, p = run({ seed: s, stock: st }, pid + ' истекает завтра'), q = P.build(mk({ seed: s })), u = x => P.ledger({ today: DAY0, stock: st, plan: x.needs }).use.reduce((a, z) => a + z.g, 0) / g; hit += u(p) / 12; base += u(q) / 12 }
    ok(hit >= 0.8 && hit >= Math.min(1, base * more), `истекающее ${pid}: использовано ${pct(hit, 1)}, без учёта срока ${pct(base, 1)}`); console.log(`истекает завтра ${pid} ${g} г: использовано до срока ${pct(hit, 1)}, без учёта срока ${pct(base, 1)}`) });
  const A = mk({ stock: { chicken: [{ id: 'c', g: 1000 }] }, needs: [{ pid: 'chicken', g: 1000, iso: iso(6) }] }), B = P.build(A); audit(A, B, 'всё занято чужой готовкой'); const own = B.needs.filter(x => x.pid === 'chicken').reduce((a, x) => a + x.g, 0), by1 = B.buy.find(b => b.pid === 'chicken'); ok(own === 0 || by1 && Math.abs(by1.own - own) < 0.5, 'чужой резерв не тронут');
  const C = mk({ ident: id => id === 'c_turkey' ? 'chicken' : id, stock: { chicken: [{ id: 'c', g: 5000 }] } }), K = P.build(C); audit(C, K, 'общий ключ запаса'); ok(!K.buy.some(b => b.pid === 'chicken' || b.pid === 'c_turkey'), 'продукты с одним ключом берутся из одного запаса');
  const W1 = run({ price: () => 0 }, 'цены неизвестны'); ok(W1.cost === 0 && W1.noPrice === W1.buy.length, 'без цен: стоимость не выдумана'); const av = o => [1, 2, 3, 4, 5, 6].reduce((a, s) => a + P.build(mk(Object.assign({ seed: s }, o))).cost, 0) / 6, ch = av({ rules: { budget: 'cheap', weekEur: 45 } }), an = av({ rules: { budget: 'any' } }); ok(ch < an * 0.9, `бюджет влияет: ${ch.toFixed(0)} € против ${an.toFixed(0)} €`);
  ok(issue(run({ rules: { weekEur: 5 } }, 'невозможный бюджет'), 'over_budget').length === 1, 'о превышении бюджета сказано') }

/* ---------- 8. Исключения и нехватка блюд ---------- */
{ ok(run({ exclude: { products: pids } }, 'исключено всё').days.every(d => d.level === 'bad' && d.meals.every(m => m.kind === 'empty')), 'исключено всё: пусто и честно'); ok(issue(P.build(mk({ exclude: { products: pids } })), 'no_dish').length === 4, 'названы приёмы без блюд');
  const nb = run({ dishes: DISHES.filter(d => d.m !== 'b') }, 'нет завтраков'); ok(nb.days.every(d => d.meals[0].kind === 'empty') && issue(nb, 'no_dish')[0].slot === 'breakfast', 'нет завтраков — приём пуст, не подменён обедом');
  const one = run({ dishes: DISHES.filter(d => d.m !== 'l' && d.m !== 'd' || d.id === 'o4') }, 'одно основное блюдо'); ok(meals(one).filter(m => m.slot === 'lunch').every(m => m.dish === 'o4') && issue(one, 'low_variety').length === 1, 'одно блюдо — повторы и предупреждение');
  const rx = run({ dishes: DISHES.filter(d => d.t > 30), rules: { maxT: 15 } }, 'быстрых блюд нет'); ok(rx.relaxed.some(x => x.what === 'time'), 'ослаблено время, и об этом сказано');
  const un = run({ dishes: DISHES.concat({ id: 'zz', m: 'b', name: 'Неизвестное', t: 5, items: [['нет такого', 100], ['egg', 120]], keep: 0 }) }, 'неизвестный продукт'); ok(issue(un, 'unknown_product')[0].n === 1 && !meals(un).some(m => m.dish === 'zz'), 'КБЖУ неизвестного продукта не выдуманы');
  ok(!/без аллерген|безопасн[оа] при аллерг/i.test(P.ALLERGY_NOTE) && /не гарантирует/.test(P.ALLERGY_NOTE) && un.note === P.ALLERGY_NOTE, 'аллергены: гарантий нет, пометка в каждом плане');
  ok(run({ dishes: [] }, 'нет рецептов').days.length === 7, 'без рецептов не падает'); ['today', 'slots', 'target', 'prod'].forEach(k => { let t = ''; try { P.build(mk({ [k]: undefined })) } catch (e) { t = e.message } ok(/^planner:/.test(t), 'понятная ошибка без ' + k) }) }

/* ---------- 9. Готовки ---------- */
{ eq(run({}, 'три вечера').cookDays, [iso(0), iso(2), iso(4)], 'три готовки по умолчанию'); const c2 = run({ rules: { cooks: 2 } }, 'две готовки'); ok(new Set(c2.cooks.map(c => c.iso)).size <= 2, 'не больше двух дней готовки');
  const my = run({ rules: { cookDays: [iso(1), iso(4)] } }, 'свои дни'); ok(my.cooks.every(c => [iso(1), iso(4)].includes(c.iso)) && my.cookDays.length === 2, 'готовка только в выбранные дни'); ok(run({ rules: { cooks: 0 } }, 'без готовок').cooks.length === 0, 'ноль готовок'); ok(run({ rules: { cookDays: [] } }, 'дни не выбраны').cooks.length === 0, 'пустой список дней');
  ok(find(run({}, 'вечер'), iso(0), 'lunch').kind === 'fresh', 'вечерняя готовка не попадает в обед того же дня'); ok(run({ rules: { notBefore: iso(2) } }, 'не раньше').cooks.every(c => c.iso >= iso(2)), 'сегодня готовить поздно — начало позже');
  ok(run({ dishes: DISHES.map(d => Object.assign({}, d, { keep: 0 })) }, 'ничего не хранится').cooks.length === 0, 'нехранящееся впрок не готовится'); ok(run({ dishes: DISHES.map(d => Object.assign({}, d, { keep: 1 })) }, 'хранится день').cooks.length > 0, 'срок один день'); run({ slots: [{ key: 'dinner', share: 1 }], target: T(700, 45, 25) }, 'один приём в день') }

/* ---------- 10. Неприкосновенное: съедено, контейнеры, закреплённое ---------- */
{ const all = { breakfast: { kind: 'eaten', name: 'з', mac: [500, 30, 15, 50] }, lunch: { kind: 'eaten', name: 'о', mac: [700, 50, 20, 70] }, snack: { kind: 'eaten', name: 'п', mac: [250, 20, 8, 20] }, dinner: { kind: 'eaten', name: 'у', mac: [700, 55, 20, 70] } };
  const a = run({ fixed: { [iso(0)]: all } }, 'сегодня всё съедено'); ok(a.days[0].meals.every(m => m.kind === 'eaten') && !a.needs.some(x => x.iso === iso(0) && !a.cooks.some(c => c.iso === iso(0))), 'съеденное не резервируется');
  const b = run({ ate: { [iso(0)]: [2600, 90, 110, 250] }, fixed: { [iso(0)]: { breakfast: all.breakfast, lunch: all.lunch, snack: all.snack } } }, 'съедено сверх нормы'); ok(b.days[0].level === 'bad' && issue(b, 'off_target').some(x => x.iso === iso(0)) && b.days[0].tot[0] > 4000, 'перебор показан честно');
  const c = run({ fixed: { [iso(2)]: { lunch: { kind: 'out' }, dinner: { kind: 'out' } } } }, 'вне дома'); ok(Math.abs(c.days[2].target.kcal - 2200 * 0.4) < 2 && c.days[2].level !== 'bad', 'вне дома: доля нормы ушла');
  const sup = (n, x) => [Object.assign({ id: 'rd1', kind: 'ready', dish: 'o4', name: 'Паста', mac: [666, 46, 15, 86], n, exp: iso(1) }, x)], d = run({ supply: sup(3) }, 'контейнеры'); const pl = meals(d).filter(m => m.ref === 'rd1'); ok(pl.length === 3 && pl.every(m => m.iso <= iso(1)), 'контейнеры съедаются до срока'); ok(pl.every(m => !m.items), 'контейнер не требует продуктов');
  ok(issue(run({ supply: sup(9) }, 'контейнеров больше, чем приёмов'), 'extra_portions')[0].n === 5, 'лишние порции названы'); ok(meals(run({ supply: sup(2, { exp: iso(-1) }) }, 'контейнер просрочен')).every(m => m.ref !== 'rd1'), 'просроченный контейнер не ставится');
  ok(meals(run({ supply: sup(2, { from: iso(3), fromSlot: 'dinner', exp: iso(5), kind: 'planned' }) }, 'чужая готовка')).filter(m => m.ref).every(m => m.iso > iso(3) || m.slot === 'dinner'), 'чужая готовка — не раньше её ужина');
  const lk = {}; for (let k = 0; k < 7; k++) lk[iso(k)] = { breakfast: { kind: 'lock', dish: 'z1' }, lunch: { kind: 'lock', dish: 'o4', k: 1.5 }, snack: { kind: 'lock', dish: 'p1' }, dinner: { kind: 'lock', dish: 'o1' } }; const f = run({ fixed: lk, target: T(1400, 110, 45) }, 'закреплено всё'); ok(meals(f).every(m => m.lock) && f.cooks.length === 0 && f.stats.bad === 7, 'закреплённое не тронуто, несовпадение с нормой показано');
  const g = P.build(mk({ exclude: { dishes: ['o4'] }, fixed: { [iso(1)]: { lunch: { kind: 'lock', dish: 'o4' } } } })); ok(find(g, iso(1), 'lunch').dish === 'o4' && issue(g, 'lock_excluded').length === 1, 'закреплённое исключённое блюдо: оставлено, но названо');
  const h = P.build(mk({ fixed: { [iso(1)]: { lunch: { kind: 'lock', dish: 'удалён', name: 'Старое', items: [['chicken', 200]] }, dinner: { kind: 'lock', dish: 'удалён2' } } } })); ok(find(h, iso(1), 'lunch').items[0][1] === 200 && find(h, iso(1), 'dinner').kind === 'skip' && issue(h, 'missing_dish').length === 2, 'рецепт удалён: сохранённый состав жив, без состава — пусто и названо');
  const dt = run({ target: i => dayDiff(DAY0, i) % 2 ? T(2500, 160, 70) : T(1900, 160, 60) }, 'разная норма по дням'); ok(dt.stats.ok >= 6, 'разные нормы: ' + dt.stats.ok + ' из 7') }

/* ---------- 11. Замены и пересчёт ---------- */
const touch = (a, b) => new Set(P.diff(a, b).map(x => x.iso + '|' + x.slot));
for (let s = 1; s <= 25; s++) { const I = mk({ seed: s, stock: s % 2 ? { chicken: [{ id: 'c', g: 900, exp: iso(3) }] } : {}, supply: s % 3 ? [] : [{ id: 'rd', kind: 'ready', name: 'Плов', dish: null, mac: [600, 40, 18, 70], n: 2, exp: iso(2) }], fixed: s % 4 ? {} : { [iso(0)]: { breakfast: { kind: 'eaten', name: 'з', mac: [450, 30, 12, 50] } } } }), p = P.build(I), t = 'пересчёт №' + s;
  eq(P.diff(p, P.repair(I, p, { type: 'none' })), [], t + ': без области ничего не меняется');
  const fr = meals(p).find(m => m.kind === 'fresh' && m.slot === 'breakfast' && m.iso > DAY0), alt = P.alternatives(I, p, fr, 5); ok(alt.length === 5 && alt.every(a => a.dish !== fr.dish) && alt.every((a, i) => !i || a.score >= alt[i - 1].score), t + ': варианты замены по порядку');
  const r1 = P.replace(I, p, { iso: fr.iso, slot: fr.slot, dish: alt[0].dish, k: alt[0].k }).plan; eq([...touch(p, r1)], [fr.iso + '|' + fr.slot], t + ': замена меняет только один приём'); const nd = r1.days.find(d => d.iso === fr.iso); ok(find(r1, fr.iso, fr.slot).lock && Math.abs(nd.dev.kcal - alt[0].kcal) < 0.2, t + ': закреплено, отклонение как обещано'); audit(I, r1, t + ' замена');
  const dy = P.repair(I, r1, { type: 'day', iso: fr.iso }); ok([...touch(r1, dy)].every(x => x.startsWith(fr.iso) && !x.endsWith(fr.slot)) && meals(dy).every(m => (find(r1, m.iso, m.slot).cook || null) === (m.cook || null)), t + ': пересчёт дня не трогает другие дни, готовки и закреплённое'); audit(I, dy, t + ' день');
  const from = iso(3), wk = P.repair(Object.assign({}, I, { seed: s + 50 }), r1, { type: 'week', from }), ch = [...touch(r1, wk)]; ok(ch.every(x => x.slice(0, 10) >= from && x !== fr.iso + '|' + fr.slot), t + ': пересчёт недели не трогает прошлое и закреплённое'); audit(I, wk, t + ' неделя');
  r1.cooks.filter(c => c.iso < from).forEach(c => c.cells.forEach(([i, sl]) => ok(find(wk, i, sl).cook === c.key, t + ': начатая раньше готовка на месте'))); ok(meals(wk).filter(m => m.ref).map(m => m.iso + m.slot).join() === meals(r1).filter(m => m.ref).map(m => m.iso + m.slot).join(), t + ': контейнеры на своих местах');
  const ck = p.cooks.find(c => c.n > 1); if (ck) { const [ci, cs] = ck.cells[0], o = P.replace(I, p, { iso: ci, slot: cs, dish: 'z1' }).plan, c1 = o.cooks.find(c => c.key === ck.key); ok(c1 && c1.n === ck.n - 1 && touch(p, o).size === 1, t + ': замена одного приёма — на порцию меньше'); audit(I, o, t + ' из готовки');
    const lng = DISHES.find(d => d.keep >= 3 && d.m === 'l' && d.id !== ck.dish), al = P.replace(I, p, { iso: ci, slot: cs, dish: lng.id, k: 1.5, all: true }).plan, ca = al.cooks.find(c => c.dish === lng.id && c.iso === ck.iso); ok(ca && ca.n === ck.n && ca.k === 1.5 && touch(p, al).size === ck.n, t + ': замена всей готовки'); audit(I, al, t + ' вся готовка');
    const wl = P.repair(I, al, { type: 'week', from: DAY0 }); ok(ck.cells.every(([i, sl]) => find(wl, i, sl).dish === lng.id), t + ': закреплённая готовка пережила пересчёт'); audit(I, wl, t + ' после закрепления готовки') }
  // продление: через два дня добавляются только новые дни
  const I2 = Object.assign({}, I, { today: iso(2), supply: [], fixed: {} }), late = p.cooks.some(c => c.iso < iso(2) && c.cells.some(z => z[0] >= iso(2))), ex = P.extend(I2, p); ok(ex.days.slice(0, 5).every(d => d.meals.every(m => { const o = find(p, d.iso, m.slot); return o.kind === 'ready' || o.dish === m.dish && o.k === m.k })), t + ': продление не меняет старые дни'); ok(ex.days.slice(5).every(d => d.meals.every(m => m.kind !== 'empty')), t + ': новые дни заполнены'); if (late) ok(issue(ex, 'missed_cook').length > 0, t + ': несделанная готовка названа') }
{ const I = mk({ fixed: { [iso(0)]: { breakfast: { kind: 'eaten', name: 'з', mac: [450, 30, 12, 50] } } }, supply: [{ id: 'rd', kind: 'ready', name: 'Плов', mac: [600, 40, 18, 70], n: 1, exp: iso(1) }] }), p = P.build(I), rd = meals(p).find(m => m.ref), e = c => P.replace(I, p, c).error;
  eq([e({ iso: iso(0), slot: 'breakfast', dish: 'z1' }), e({ iso: rd.iso, slot: rd.slot, dish: 'o1' }), e({ iso: iso(1), slot: 'breakfast', dish: 'нет' }), e({ iso: iso(1), slot: 'breakfast', dish: 'z1', k: 1.2 }), e({ iso: iso(30), slot: 'lunch', dish: 'o1' })], ['fixed', 'fixed', 'dish', 'portion', 'fixed'], 'съеденное и контейнер не заменяются, порция только 1 или 1,5');
  const c = p.cooks.find(x => dayDiff(x.iso, x.cells[x.cells.length - 1][0]) >= 2), s1 = DISHES.find(d => d.keep === 1 && d.m === 'l'); if (c) eq(e({ iso: c.cells[0][0], slot: c.cells[0][1], dish: s1.id, all: true }), 'keep', 'блюдо, которое не доживёт, на всю готовку не ставится'); ok(P.alternatives(I, p, { iso: iso(0), slot: 'breakfast' }).length === 0, 'для съеденного вариантов нет');
  const mine = JSON.parse(JSON.stringify(p)), q = mine.days[2].meals[0]; q.items = [['egg', 137]]; q.lock = true; const z = P.repair(I, mine, { type: 'week', from: DAY0 }); eq(find(z, iso(2), 'breakfast').items, [['egg', 137]], 'свои граммы переживают пересчёт') }

/* ---------- 12. Существующее не изменено ---------- */
{ const snap = JSON.stringify(MENU.DISHES) + JSON.stringify(LIB.DISHES); P.build(mk({})); ok(JSON.stringify(MENU.DISHES) + JSON.stringify(LIB.DISHES) === snap, 'рецепты и каталог не изменены'); ok(/<script src="planner\.js">/.test(html) && /"\.\/planner\.js"/.test(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8')), 'подключён к странице и работает без сети (до этапа 6.2 здесь проверялось, что модуль не подключён)') }

const head = ['Норма или условие', 'недель', '±5 %', '±10 %', 'белок≥95 %', 'день «ok»', 'откл. 50 %', '95 %', 'макс', 'осн. блюд', 'повтор', '×1,5', '€', 'мс 50 %/макс'];
[head].concat(table).forEach(r => console.log(r.map((x, i) => String(x)[i ? 'padStart' : 'padEnd'](i ? 11 : 20)).join(' ')));
if (bad.length) { console.error(`ПРОВАЛЕНО ${bad.length} из ${n}`); process.exit(1) }
console.log(`OK: планировщик, ${n} проверок, недель в статистике ${table.reduce((a, r) => a + r[1], 0)}`);
