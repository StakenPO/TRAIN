// Этап 6.3.1: неделя плана для показа (week.js). Запуск: node test/week.test.js
const assert = require('assert'), W = require('../week.js'), PL = require('../planner.js');
let n = 0; const ok = (c, m) => { n++; assert.ok(c, m) }, eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m) };
const D = k => PL.isoAdd('2026-12-15', k), T = D(0), dt = iso => '«' + iso.slice(8) + '»';
const short = o => W.shortage(Object.assign({ today: T, until: D(6), ledger: PL.ledger }, o));

// 1. Причины пустых приёмов
eq(W.reason({ name: 'Суп' }, T, dt), null, 'порция есть — причины нет');
eq(W.reason({ short: 'none', cook: { date: T } }, D(1), dt), { code: 'none', text: 'Не хватило порции', more: 'В готовке на «15» порций меньше, чем приёмов, которые на неё рассчитывают.', acts: ['cook', 'pick'] }, 'порций меньше, чем приёмов');
eq(W.reason({ short: 'none' }, D(1), dt).acts, ['pick'], 'готовки нет — предлагается только выбор блюда');
eq(W.reason({ short: 'early', cook: { date: D(2) } }, D(1), dt).text, 'Блюдо будет готово только «17»', 'готовка позже дня еды');
ok(/в этот день позже/.test(W.reason({ short: 'early', cook: { date: D(1) } }, D(1), dt).text), 'вечерняя готовка и обед того же дня');
eq(W.reason({ short: 'late' }, D(5), dt).code, 'late', 'не доживёт'); eq(W.reason({ short: 'frozen' }, D(1), dt).acts, ['thaw', 'pick'], 'морозилка: можно разморозить');
ok(['none', 'early', 'late', 'frozen', 'что-то новое'].every(c => W.reason({ short: c }, T, dt).text), 'у любого пустого приёма есть объяснение');

ok(/убрали или заменили/.test(W.reason({ short: 'none' }, T, dt).more), 'готовки больше нет'); { const r = W.reason({ short: 'none', cook: { date: T, done: true }, box: 'b' }, D(1), dt); ok(/закончились/.test(r.more) && r.acts.join() === 'pick', 'приготовлено меньше: готовку открывать незачем') }
ok(/до «17»/.test(W.reason({ short: 'late', exp: D(2) }, D(3), dt).more), 'до какого дня годится порция');

// 2. Сколько дней осталось
const st = k => W.status(T, [...Array(k)].map((_, i) => D(i)), dt);
eq(st(7), { left: 7, until: D(6), level: 'ok', text: 'Осталось 7 дней плана, до «21»' }, 'полная неделя'); eq(st(3).text, 'Осталось 3 дня плана, до «17»', 'склонение');
eq([st(2).level, st(2).text], ['soon', 'План заканчивается завтра'], 'предупреждение заранее'); eq([st(1).level, st(1).text], ['last', 'Сегодня последний день плана'], 'последний день'); eq([st(0).level, st(0).text], ['none', ''], 'плана нет');
eq(W.status(T, [D(-2), D(-1), D(1), D(0)], dt).left, 2, 'прошедшие дни не считаются, порядок не важен');
eq(W.status(T, [D(0), D(5)], dt).level, 'ok', 'день посередине занят другим меню: конец плана всё равно позже'); eq(W.status('2026-12-31', ['2026-12-31', '2027-01-01'], dt).level, 'soon', 'смена года');

// 3. Итог дня
const tg = { kcal: 2000, p: 150, f: 60, c: 200 }, ml = (...l) => l.map(mac => ({ mac }));
eq(W.total({ target: tg, meals: ml([1000, 80, 30, 100], [1000, 70, 30, 100]) }), { tot: [2000, 150, 60, 200], part: false, dev: { kcal: 0, p: 0 }, level: 'ok' }, 'ровно норма');
eq(W.total({ target: tg, extra: [300, 5, 20, 30], meals: ml([2000, 150, 60, 200]) }).level, 'bad', 'еда вне плана входит в итог');
eq(W.total({ target: tg, meals: ml([1900, 142.5, 0, 0]) }).level, 'ok', 'граница −5 %'); eq(W.total({ target: tg, meals: ml([1880, 150, 0, 0]) }).level, 'warn', '−6 % — уже предупреждение'); eq(W.total({ target: tg, meals: ml([1820, 150, 0, 0]) }).level, 'warn', 'больше 5 %'); eq(W.total({ target: tg, meals: ml([2000, 130, 0, 0]) }).level, 'bad', 'белка меньше 90 %');
eq(W.total({ target: tg, meals: [{ mac: [500, 30, 10, 50] }, { mac: null }] }).level, null, 'КБЖУ порции неизвестны — отклонение не выдумываем'); eq(W.total({ meals: [] }).level, null, 'нет нормы');
// границы совпадают с планировщиком
eq([PL.LIMITS.OK_K, PL.LIMITS.WARN_K, PL.LIMITS.OK_P], [0.05, 0.10, 0.95], 'границы те же, что у планировщика');

// что сказать об итоге дня
const nt = (meals, o) => { const d = Object.assign({ target: tg, meals }, o); return W.notes(Object.assign(d, W.total(d))).map(x => x.text) };
eq(nt(ml([2050, 150, 60, 200])), [], 'в пределах 5 % замечаний нет'); eq(nt(ml([1200, 80, 0, 0], [1200, 80, 0, 0])), ['Больше цели на 400 ккал'], 'превышение');
eq(nt([{ mac: [1500, 110, 0, 0] }, { mac: [0, 0, 0, 0], why: {} }]), ['Меньше цели на 500 ккал: 1 приём пустой', 'Белка меньше цели на 40 г'], 'недобор из-за пустого приёма'); eq(nt([{ mac: null }]), ['Итог без порции из готовки: её КБЖУ пока неизвестны'], 'часть неизвестна');

// 4. Дефицит: даты, сроки, резервы
const lot = (g, exp, id) => ({ id: id || 'a', g, exp: exp || null, in: T });
eq(short({ stock: { a: [lot(300)] }, needs: [{ pid: 'a', g: 300, iso: D(2) }] }), [], 'ровно хватает');
eq(short({ stock: { a: [lot(300)] }, needs: [{ pid: 'a', g: 200, iso: D(1) }, { pid: 'a', g: 250, iso: D(3) }] }), [{ pid: 'a', need: 450, have: 300, g: 150, by: D(3), parts: [{ iso: D(3), g: 150 }], late: 0, swap: 0, swaps: [] }], 'не хватает только к третьему дню');
eq(short({ stock: { a: [lot(300, D(1))] }, needs: [{ pid: 'a', g: 200, iso: D(2) }] }).map(x => [x.g, x.have, x.late]), [[200, 0, 300]], 'дома есть, но испортится раньше');
eq(short({ stock: { a: [lot(300, D(2))] }, needs: [{ pid: 'a', g: 200, iso: D(2) }] }), [], 'срок в день еды — годится'); eq(short({ stock: { a: [lot(300, D(-1))] }, needs: [{ pid: 'a', g: 200, iso: T }] }).map(x => [x.g, x.late]), [[200, 300]], 'уже просрочено');
eq(short({ stock: { a: [lot(100, D(1)), lot(200, D(6), 'b')] }, needs: [{ pid: 'a', g: 150, iso: D(1) }, { pid: 'a', g: 150, iso: D(4) }] }), [], 'две партии: сначала та, что портится раньше');
eq(short({ stock: { a: [lot(100)] }, needs: [{ pid: 'a', g: 80, iso: D(1) }, { pid: 'a', g: 80, iso: D(1) }] }).map(x => x.g), [60], 'одна партия не отдаётся двум приёмам');
eq(short({ stock: { a: [lot(50)], b: [lot(500)], c: [lot(400, T)] }, needs: [{ pid: 'a', g: 100, iso: D(1) }], group: x => 'abc'.includes(x) ? 'g' : x }).map(x => [x.g, x.swap]), [[50, 500]], 'замена показана, но сама не подставляется; просроченная к дню замена не считается');
eq(short({ stock: { b: [lot(100)] }, needs: [{ pid: 'a', g: 50, iso: D(1) }, { pid: 'b', g: 90, iso: D(2) }], group: () => 'g' })[0].swap, 10, 'замена — только свободный остаток, без чужого резерва');
eq(short({ stock: {}, needs: [{ pid: 'b', g: 10, iso: D(1) }, { pid: 'a', g: 10, iso: D(1) }, { pid: 'c', g: 10, iso: T }, { pid: 'd', g: 0.3, iso: T }] }).map(x => x.pid), ['c', 'a', 'b'], 'порядок: сначала ближайший день; крохи округления не показываются');
assert.throws(() => W.shortage({ needs: [] }), /ledger/); n++;
// случайная сверка с простым пошаговым расчётом
{ let s = 7; const R = k => (s = (s * 16807) % 2147483647) % k;
  for (let t = 0; t < 400; t++) { const L = [...Array(R(4))].map((_, i) => lot(50 + R(300), R(3) ? D(R(8) - 1) : null, 'l' + i)), N = [...Array(1 + R(6))].map(() => ({ pid: 'a', g: 20 + R(200), iso: D(R(7)) }));
    const q = L.map(l => Object.assign({}, l)).sort((a, b) => (a.exp || '9') < (b.exp || '9') ? -1 : 1); let miss = 0; N.slice().sort((a, b) => a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0).forEach(x => { let g = x.g; q.forEach(l => { if (l.exp && l.exp < x.iso) return; const k = Math.min(g, l.g); g -= k; l.g -= k }); miss += g });
    const r = short({ stock: { a: L }, needs: N }); if (Math.abs((r[0] ? r[0].g : 0) - miss) > 0.5) assert.fail('расхождение ' + JSON.stringify([L, N, r, miss])); if (r[0]) assert.ok(Math.abs(r[0].parts.reduce((a, x) => a + x.g, 0) - r[0].g) < 0.3 && Math.abs(r[0].need - r[0].have - r[0].g) < 0.2) } n++ }

// 5. Неделя целиком: входные данные не меняются
const inp = { today: T, date: dt, ledger: PL.ledger, stock: { a: [lot(100)] }, needs: [{ pid: 'a', g: 150, iso: D(1) }], days: [
  { iso: T, plan: true, target: tg, extra: [100, 0, 0, 0], meals: [{ slot: 'lunch', title: 'Обед', name: 'Суп', mac: [900, 70, 20, 90], eaten: true, short: 'none' }] },
  { iso: D(1), plan: true, target: tg, extra: null, meals: [{ slot: 'lunch', title: 'Обед', dish: 'x', name: 'Чили', mac: [0, 0, 0, 0], lock: true, short: 'none', cook: { date: T } }] }, { iso: D(2), plan: false, target: tg, meals: [] }] };
const was = JSON.stringify(inp), v = W.view(inp); eq(JSON.stringify(inp), was, 'входные данные не изменены');
eq(v.status.left, 2, 'дни вне плана не считаются днями плана'); eq(v.days[0].tot[0], 1000, 'съеденное и еда вне плана'); eq(v.days[0].meals[0].why, null, 'у съеденного причины нет');
eq(v.short.portions, [{ iso: D(1), slot: 'lunch', title: 'Обед', dish: 'x', name: 'Чили', lock: true, why: { code: 'none', text: 'Не хватило порции', more: 'В готовке на «15» порций меньше, чем приёмов, которые на неё рассчитывают.', acts: ['cook', 'pick'] } }], 'пустой закреплённый приём: блюдо и причина известны'); eq(v.short.products.map(x => x.g), [50], 'нехватка продуктов');
// 6.3.3: итог черновика и пояснения
{ const M = (why, eaten) => ({ why: why || null, eaten: !!eaten }), V = (meals, level, buy) => ({ days: [{ iso: T, level: level || 'ok', meals }], short: { products: Array(buy || 0).fill({}) } });
  let x = W.verdict(V([M(), M()]), dt); ok(x.full && !x.buy && !x.nothing && /Все приёмы заполнены, каждый день в пределах 5 %/.test(x.text) && !/не хватает/.test(x.text), 'план целиком');
  x = W.verdict(V([M(), M()], 'ok', 3), dt); ok(x.buy === 3 && /Из запасов план не выполнить: не хватает 3 продуктов/.test(x.text), 'нехватка сказана сразу'); ok(/не хватает 1 продукта$/.test(W.verdict(V([M()], 'ok', 1), dt).text), 'склонение');
  x = W.verdict({ days: V([M(), M({})], 'under').days.concat(V([M()]).days), short: { products: [] } }, dt); ok(!x.full && x.empty === 1 && /План неполный: 1 приём пустой; 1 день мимо цели: «15»/.test(x.text), 'пустой приём и день мимо цели'); x = W.verdict(V([M()], 'over'), dt); ok(!x.full && /Все приёмы заполнены, но 1 день мимо цели$/.test(x.text), 'день мимо цели без пустых');
  x = W.verdict(V([M(null, true), M({})], 'under', 2), dt); ok(x.nothing && /не из чего/.test(x.text) && !/не хватает/.test(x.text), 'съеденное не делает план составленным');
  eq(W.reason({ short: 'nodish' }, T, dt).acts, ['pick'], 'подходящего блюда нет'); eq(W.remarks({}), [], 'замечаний нет');
  eq(W.remarks({ relaxed: [{ what: 'cost' }, { what: 'cost' }, { what: 'time' }], issues: [{ code: 'extra_portions', name: 'Суп', n: 2 }] }).length, 3, 'замечания без повторов') }
// 6.3.5: «было → станет»
{ const day = (iso, meals, t) => ({ iso, target: { kcal: 2000 }, tot: [t, 1, 1, 1], meals }), m = (slot, name, k, o) => Object.assign({ slot, title: slot, dish: name, name, k: k || 1, from: 'fresh', why: null }, o), st = (days, pr, res, shop, cooks) => ({ V: { days, short: { products: pr } }, res, shop, cooks });
  const A = st([day(D(0), [m('lunch', 'Суп')], 500), day(D(1), [m('lunch', 'Рис')], 600)], [{ pid: 'a', g: 100 }, { pid: 'b', g: 50 }], { a: 10 }, { a: { g: 100 } }, [{ key: '1', name: 'Рис', date: D(1), when: '', n: 2 }, { key: '2', name: 'Плов', date: D(1), when: '', n: 2 }]), w0 = JSON.stringify(A);
  let c = W.compare(A, A); ok(c.same && !c.days.length && !c.cooks.length && !c.short.length && !c.res.length && !c.shop.length, 'одинаковое — изменений нет');
  const B = st([day(D(0), [m('lunch', 'Суп')], 500), day(D(1), [m('lunch', 'Рис', 1.5)], 900)], [{ pid: 'a', g: 160 }], { a: 10, c: 30 }, { a: { g: 160 }, c: { g: 5 } }, [{ key: '1', name: 'Рис', date: D(1), when: '', n: 1 }, { key: '3', name: 'Чили', date: D(2), when: '', n: 2 }]); c = W.compare(A, B);
  ok(!c.same, 'изменения есть'); eq(c.days.map(x => [x.iso, x.meals.map(y => [y.was.k, y.now.k]), x.was.tot[0], x.now.tot[0]]), [[D(1), [[1, 1.5]], 600, 900]], 'только изменившийся день и приём'); eq(c.short, [{ pid: 'a', was: 100, now: 160 }, { pid: 'b', was: 50, now: 0 }], 'нехватка: выросла и пропала'); eq(c.res, [{ pid: 'c', was: 0, now: 30 }], 'резерв'); eq(c.shop.map(x => x.pid), ['a', 'c'], 'покупки'); eq(c.shopN, [1, 2], 'сколько в списке');
  eq(c.cooks.map(x => [x.was && x.was.n, x.now && x.now.n]), [[2, 1], [2, null], [null, 2]], 'готовки: меньше порций, ушла, добавилась'); eq(JSON.stringify(A), w0, 'входные данные не изменены');
  const E = st([day(D(0), [m('lunch', 'Суп', 1, { why: { code: 'none' } })], 500), A.V.days[1]], A.V.short.products, A.res, A.shop, A.cooks); ok(!W.compare(A, E).same, 'порция пропала — это изменение') }
console.log('OK: неделя плана для показа, ' + n + ' проверок');
