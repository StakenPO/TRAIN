// Этап 3: партии запасов (stock.js). Запуск: node test/stock.test.js
const assert = require('assert'), ST = require('../stock.js');
let n = 0; const ok = (c, m) => { n++; assert.ok(c, m) }, eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m) };
let k = 0; const nid = () => 'L' + (++k);
const sum = it => Math.round(it.lots.reduce((a, l) => a + l.g, 0) * 10) / 10;

// 1. Запись без партий → одна партия на весь остаток, прежние поля не меняются
{ const it = { g: 500, added: '2026-12-01', exp: '2026-12-20', min: 200 }, c = JSON.stringify(it);
  ok(ST.init(it, nid), 'партии заведены'); eq(it.lots, [{ id: 'L1', g: 500, in: '2026-12-01', exp: '2026-12-20' }], 'одна партия');
  const { lots, ...rest } = it; eq(JSON.stringify(rest), c, 'g, added, exp, min как были'); eq(ST.check(it), [], 'запись сходится');
  ok(!ST.init(it, nid), 'повторно — ничего'); const z = { g: 0 }; ST.init(z, nid); eq(z.lots, [], 'пустой остаток — без партий'); }

// 2. Несколько партий, FEFO, частичное использование
{ const it = { g: 0, lots: [] };
  ST.put(it, 300, { in: '2026-12-10', exp: '2026-12-25' }, nid); ST.put(it, 200, { in: '2026-12-12', exp: '2026-12-18' }, nid); ST.put(it, 100, { in: '2026-12-01' }, nid);
  eq([it.g, it.exp, it.added], [600, '2026-12-18', '2026-12-01'], 'прежние поля: сумма, ближайший срок, самая ранняя дата');
  const a = ST.take(it, 150); eq(a.map(x => [x[1], x[2]]), [[150, '2026-12-18']], 'сначала партия с ближайшим сроком, частично');
  const b = ST.take(it, 200); eq(b.map(x => [x[1], x[2]]), [[50, '2026-12-18'], [150, '2026-12-25']], 'расход из двух партий');
  eq([it.g, it.exp, it.lots.length], [250, '2026-12-25', 2], 'израсходованная партия ушла, срок — следующей');
  const c = ST.take(it, 999); eq(c.map(x => [x[1], x[2]]), [[150, '2026-12-25'], [100, null]], 'без срока — последней; больше, чем есть, не берётся');
  eq([it.g, it.lots.length], [0, 0], 'пусто'); eq(ST.check(it), [], 'сходится');
  // равные сроки — раньше купленная первой
  const e = { g: 0, lots: [] }; ST.put(e, 10, { in: '2026-12-05', exp: '2026-12-20' }, nid); ST.put(e, 10, { in: '2026-12-01', exp: '2026-12-20' }, nid);
  eq(ST.take(e, 5)[0][3], '2026-12-01', 'при равном сроке — более ранняя партия'); }

// 3. Возврат в те же партии (отмена расхода), в том числе уже израсходованную
{ const it = { g: 0, lots: [] }; ST.put(it, 100, { id: 'A', in: '2026-12-01', exp: '2026-12-10' }, nid); ST.put(it, 100, { id: 'B', in: '2026-12-02', exp: '2026-12-20' }, nid);
  const before = JSON.stringify(it), p = ST.take(it, 150); ok(!it.lots.some(l => l.id === 'A'), 'партия A израсходована');
  ST.putBack(it, p); eq(JSON.stringify({ g: it.g, exp: it.exp, lots: it.lots.slice().sort((a, b) => a.id < b.id ? -1 : 1) }), JSON.stringify((o => ({ g: o.g, exp: o.exp, lots: o.lots }))(JSON.parse(before))), 'всё вернулось в те же партии со сроками');
  eq(ST.check(it), [], 'сходится'); }

// 4. Отмена покупки и порча: только из своей партии и не больше остатка
{ const it = { g: 0, lots: [] }; ST.put(it, 400, { id: 'OLD', in: '2026-12-01', exp: '2026-12-14' }, nid); ST.put(it, 500, { id: 'NEW', in: '2026-12-15', exp: '2026-12-30' }, nid);
  ST.take(it, 400); ST.take(it, 300); eq(it.lots.map(l => [l.id, l.g]), [['NEW', 200]], 'из новой партии съели 300');
  eq(ST.takeLot(it, 'NEW', 500)[1], 200, 'отмена покупки 500 г забирает только оставшиеся 200'); eq(it.g, 0, 'съеденное не восстановлено и не взято из других партий');
  ok(ST.takeLot(it, 'NEW', 10) === null, 'повторная отмена — ничего');
  const s2 = { g: 0, lots: [] }; ST.put(s2, 100, { id: 'X', exp: '2026-12-01' }, nid); ST.put(s2, 50, { id: 'Y', exp: '2027-01-01' }, nid);
  eq(ST.takeLot(s2, 'X', null)[1], 100, 'порча — вся партия'); eq([s2.g, s2.exp], [50, '2027-01-01'], 'другая партия цела'); }

// 5. Сверка после прежней версии приложения (она меняет только g и exp)
{ const mk = () => { const it = { g: 0, lots: [] }; ST.put(it, 300, { id: 'A', in: '2026-12-01', exp: '2026-12-10' }, nid); ST.put(it, 200, { id: 'B', in: '2026-12-05', exp: '2026-12-20' }, nid); return it };
  let it = mk(); ok(ST.reconcile(it, nid, '2026-12-15') === null, 'без чужих правок — ничего');
  it = mk(); it.g = 650; const c1 = ST.reconcile(it, nid, '2026-12-15'); eq([c1.add, it.g, sum(it), it.exp], [150, 650, 650, '2026-12-10'], 'прибавка — новая партия без срока, ближайший срок прежний');
  it = mk(); it.g = 350; ST.reconcile(it, nid, '2026-12-15'); eq(it.lots.map(l => [l.id, l.g]), [['A', 150], ['B', 200]], 'убыль — по FEFO');
  it = mk(); it.g = 250; ST.reconcile(it, nid, '2026-12-15'); eq([it.lots.map(l => [l.id, l.g, l.exp]), it.exp], [[['B', 200, '2026-12-20'], ['A', 50, '2026-12-10']].sort().reverse().sort((x, y) => x[0] < y[0] ? -1 : 1), '2026-12-10'], 'убыль без смены срока: срок прежний, партии свои');
  it = mk(); it.g = 150; ST.reconcile(it, nid, '2026-12-15'); eq([it.lots.map(l => [l.id, l.g, l.exp]), it.exp], [[['B', 150, '2026-12-20']], '2026-12-20'], 'партия с ближайшим сроком съедена в прежней версии — срок у оставшейся своей, а не прежний');
  it = mk(); it.exp = '2026-12-31'; ST.reconcile(it, nid, '2026-12-15'); eq(it.lots.map(l => l.exp), ['2026-12-31', '2026-12-31'], 'срок, поставленный в прежней версии, — на весь продукт, как там');
  it = mk(); it.g = 0; ST.reconcile(it, nid, '2026-12-15'); eq([it.g, it.lots.length], [0, 0], 'обнулили — пусто');
  it = { g: 120, added: '2026-12-02', exp: '2026-12-09' }; ST.reconcile(it, nid, '2026-12-15'); eq([it.lots.length, it.lots[0].exp, it.lots[0].in], [1, '2026-12-09', '2026-12-02'], 'добавлен прежней версией — одна партия с её сроком');
  [mk(), it].forEach(x => eq(ST.check(x), [], 'сходится')); }

// 6. Проверка записи ловит расхождения
{ eq(ST.check({ g: 5 }), ['нет партий'], 'нет партий'); ok(ST.check({ g: 10, exp: null, lots: [{ id: 'a', g: 5 }] }).length, 'сумма'); ok(ST.check({ g: 5, exp: '2026-01-02', lots: [{ id: 'a', g: 5, exp: '2026-01-01' }] }).length, 'срок');
  ok(ST.check({ g: 10, lots: [{ id: 'a', g: 5 }, { id: 'a', g: 5 }] }).length, 'повтор ID'); }

// 7. Резерв: остаток минус резерв, покупка — только недостающее
{ eq(ST.reserve(500, 300), { have: 500, res: 300, free: 200, short: 0 }, 'хватает'); eq(ST.reserve(200, 300), { have: 200, res: 200, free: 0, short: 100 }, 'не хватает');
  eq(ST.reserve(0, 0), { have: 0, res: 0, free: 0, short: 0 }, 'пусто'); eq(ST.logSum([{ pid: 'a', d: 5 }, { pid: 'a', d: -2.5 }, { pid: 'b', d: 9 }], 'a'), 2.5, 'сумма журнала'); }

// 8. Объединение двух продуктов (этап 1, products.js): партии обоих сохраняются, запись сходится
{ const PR = require('../products.js'), a1 = { g: 0, lots: [] }, b1 = { g: 0, lots: [] };
  ST.put(a1, 300, { id: 'A1', in: '2026-12-01', exp: '2026-12-20' }, nid); ST.put(b1, 200, { id: 'B1', in: '2026-12-03', exp: '2026-12-11' }, nid);
  const s = { products: [{ id: 'pa', name: 'Кварк', kcal: 67, p: 12, f: 0.3, c: 4 }, { id: 'pb', name: 'Кварк', kcal: 67, p: 12, f: 0.3, c: 4 }], stock: { items: { pa: a1, pb: b1 }, log: [], used: {}, excl: [], ready: [] }, slots: [], dishes: [] };
  PR.merge(s, 'pa', 'pb', [], { t: 1 }); const m = s.stock.items.pa; ok(!s.stock.items.pb, 'одна запись'); eq(m.lots.map(l => l.id).sort(), ['A1', 'B1'], 'обе партии'); eq([m.g, m.exp, m.added], [500, '2026-12-11', '2026-12-01'], 'остаток, срок, дата'); eq(ST.check(m), [], 'сходится');
  m.lots[0].g = 1; eq(a1.lots[0].g, 300, 'исходные записи не меняются (для отмены объединения)'); }

// 9. Архив журнала: ID записям прежних версий, объединение без дублей, никогда не уменьшается
{ const mk = () => [{ t: 1, pid: 'a', d: 5, why: 'Покупка' }, { t: 1, pid: 'a', d: 5, why: 'Покупка' }, { t: 2, pid: 'a', d: -1, why: 'Правка' }];
  const L1 = mk(), L2 = mk(); ST.ensureIds(L1); ST.ensureIds(L2); eq(L1.map(e => e.id), L2.map(e => e.id), 'ID по содержанию одинаковы на разных телефонах'); eq(new Set(L1.map(e => e.id)).size, 3, 'одинаковые записи различаются');
  const A = {}, t0 = Date.UTC(2026, 10, 30, 23), L = [{ id: 'x1', t: t0, pid: 'a', d: 1, why: 'Покупка', k: 'buy', lots: [['l', 1, null, null]], op: 'c1', rd: 'rd1' }, { id: 'x2', t: t0 + 3600e3 * 2, pid: 'a', d: -1, why: 'Правка' }];
  eq(ST.arcAdd(A, L).sort(), ['2026-11', '2026-12'], 'по месяцам'); eq(ST.arcAdd(A, L), [], 'повторно — ничего'); eq(ST.unpack(A['2026-11'][0]), L[0], 'запись восстанавливается целиком, со связями op и контейнера');
  const big = A['2026-11'].concat([ST.pack({ id: 'x3', t: t0 - 1, pid: 'b', d: 2, why: 'Чек' })]), small = A['2026-11'];
  eq(ST.union(big, small).length, 2, 'объединение полного и неполного — полное'); ok(ST.covers(big, small) && !ST.covers(small, big), 'проверка «всё на месте»');
  const upd = ST.pack(Object.assign({}, L[1], { d: -3, t: L[1].t + 5 })); eq(ST.union(A['2026-12'], [upd])[0][3], -3, 'склеенная «Правка» — более поздняя версия'); eq(ST.union([upd], A['2026-12'])[0][3], -3, 'в любом порядке'); }

console.log(`OK: партии запасов, ${n} проверок`);
