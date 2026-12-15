// Этап 4: Meal Prep (prep.js). Запуск: node test/prep.test.js
const assert = require('assert'), PR = require('../prep.js');
let n = 0; const ok = (c, m) => { n++; assert.ok(c, m) }, eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m) };

// 1. Срок хранения — по составу рецепта, самый короткий среди ингредиентов
eq(PR.keepFor(['Куриное филе (сырое)', 'Брокколи']).days, 3, 'курица с овощами — 3 дня');
eq(PR.keepFor(['Куриное филе', 'Рис жасмин (сухой)']), { days: 1, why: 'рис' }, 'с рисом — 1 день');
eq(PR.keepFor(['Лосось', 'Паста']).days, 2, 'с рыбой — 2 дня');
eq(PR.keepFor(['Фарш говяжий']).days, 2, 'фарш — 2 дня');
eq(PR.keepFor(['Яйцо куриное (M)']).days, 2, 'яйца — 2 дня');
eq(PR.keepFor(['Тунец', 'Рис']).days, 1, 'рыба с рисом — 1 день (самый короткий)');
eq(PR.keepFor(['Рисовая лапша']).days, 1, 'рисовая лапша — как рис');
eq(PR.keepFor(['Кукуруза', 'Ирис']).days, 3, '«рис» внутри другого слова не считается');
ok(PR.keepFor([]).days === PR.FRIDGE_MAX && PR.FRIDGE_MAX <= 3, 'без особых продуктов — не больше 3 дней');
ok(PR.THAW === 1 && PR.FREEZER === 30, 'после разморозки — сутки; морозилка — месяц');

// 2. Использовано / из запасов / извне — без скрытых расхождений
eq(PR.split(300, null, 200), { use: 300, stock: 200, ext: 100 }, 'положил 300, дома 200: из запасов 200, извне 100');
eq(PR.split(150, null, 200), { use: 150, stock: 150, ext: 0 }, 'хватает — всё из запасов');
eq(PR.split(300, 100, 200), { use: 300, stock: 100, ext: 200 }, 'из запасов указано меньше — остальное извне');
eq(PR.split(300, 500, 200), { use: 300, stock: 200, ext: 100 }, 'из запасов больше, чем есть, — не списывается');
eq(PR.split(100, 250, 999), { use: 100, stock: 100, ext: 0 }, 'из запасов больше, чем положил, — не списывается');
eq(PR.split('120,5', '', 0), { use: 120.5, stock: 0, ext: 120.5 }, 'продукта нет в учёте — всё извне');
eq(PR.split(-5, null, 10), { use: 0, stock: 0, ext: 0 }, 'отрицательное — ноль');
for (const [u, s, h] of [[300, null, 200], [77.7, 10, 50], [0, 5, 5], [12, null, 0]]) { const x = PR.split(u, s, h); ok(Math.abs(x.stock + x.ext - x.use) < 1e-9 && x.stock <= h, 'из запасов + извне = использовано') }

// 3. Порция контейнера: состав на порцию, вес порции
{ const p = PR.portion([{ pid: 'chicken', use: 300 }, { pid: 'rice', use: 210 }, { pid: 'chicken', use: 60 }, { pid: 'oil', use: 0 }], 3, 960);
  eq(p.items, [['chicken', 120], ['rice', 70]], 'граммы на порцию, один продукт — одной строкой, пустые убраны'); eq([p.n, p.w, p.total], [3, 320, 960], 'вес порции'); }
eq(PR.portion([{ pid: 'a', use: 100 }], 2, '').w, null, 'вес не указан — нет');
eq(PR.portion([{ pid: 'a', use: 100 }], 0, 500), null, 'ноль порций — нельзя');

// 4. Будущие порции занимают обеды и ужины так же, как контейнеры
{ const T = '2026-12-15', sl = ['lunch', 'dinner'];
  const v = PR.alloc({ today: T, slots: sl, batches: [{ from: '2026-12-16', exp: '2026-12-19', n: 3 }] });
  eq(v, { '2026-12-16': { lunch: 1 }, '2026-12-17': { lunch: 1 }, '2026-12-18': { lunch: 1 } }, 'с дня готовки, по одному в день, пока хватает срока');
  const v2 = PR.alloc({ today: T, slots: sl, batches: [{ from: T, exp: '2026-12-16', n: 4 }] });
  eq(v2, { '2026-12-15': { lunch: 1, dinner: 1 }, '2026-12-16': { lunch: 1, dinner: 1 } }, 'срок короткий — по два в день');
  const v3 = PR.alloc({ today: T, slots: sl, taken: { '2026-12-15': { lunch: 'rd1' } }, done: ['dinner'], batches: [{ from: T, exp: '2026-12-15', n: 2 }] });
  eq(v3, { '2026-12-15': {} }, 'занятые контейнером и съеденные приёмы не занимаются; просроченное не размещается');
  const v4 = PR.alloc({ today: T, slots: sl, horizon: 7, batches: [{ from: '2026-12-25', exp: '2026-12-28', n: 3 }] });
  eq(v4, {}, 'готовка за пределами недели меню не занимает'); }
// 5. План недели: порции по названным приёмам; вечерняя готовка не кормит в обед того же дня
{ const T = '2026-12-15', sl = ['lunch', 'dinner'], c = (iso, pos) => ({ iso, pos }), A = [c(T, 0), c(T, 1), c('2026-12-16', 0), c('2026-12-17', 1)];
  eq(PR.assign({ n: 3, from: T, fromPos: 1, exp: '2026-12-17', cells: A }), ['early', null, null, null], 'вечером: обед дня готовки — рано, порцию не тратит');
  eq(PR.assign({ n: 2, from: T, fromPos: 0, exp: '2026-12-17', cells: A }), [null, null, 'none', 'none'], 'порций меньше — пусты последние приёмы');
  eq(PR.assign({ n: 9, from: '2026-12-16', fromPos: 0, exp: '2026-12-16', cells: A }), ['early', 'early', null, 'late'], 'до готовки и после срока');
  eq(PR.assign({ n: 1.9, from: T, exp: null, cells: A }), [null, 'none', 'none', 'none'], 'неполная порция приём не накрывает'); eq(PR.assign({ n: 2 }), [], 'нет приёмов');
  eq(PR.alloc({ today: T, slots: sl, batches: [{ from: T, fromPos: 1, exp: '2026-12-16', n: 3 }] }), { '2026-12-15': { dinner: 1 }, '2026-12-16': { lunch: 1, dinner: 1 } }, 'раскладка вечерней готовки — с ужина'); }
eq([PR.isoAdd('2026-12-31', 1), PR.days('2026-12-30', '2027-01-02')], ['2027-01-01', 3], 'даты через год');

console.log(`OK: Meal Prep, ${n} проверок`);
