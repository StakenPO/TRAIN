// Синтетические старые данные для этапа 2 (единые рецепты). Не настоящие данные пользователя.
// Аккаунт «Повар» (схема 0): свои блюда, ссылки на рецепты во всех местах хранения, продукт со своим ID справочника
// (чтобы миграция шла через все шаги 0 → 1 → 2 → 3), одна ссылка на несуществующий рецепт — была битой и до миграции.
// Аккаунт «Друг» (схема 2): своё блюдо с тем же ID, что у «Повара», — проверка изоляции.
const clone = o => JSON.parse(JSON.stringify(o)), T0 = 1765800000000;
function build(seed) {
  const s = clone(Object.values(seed.accounts)[0].state); delete s.schema;
  s.products.push({ id: 'precoat01', catId: 'c_oats', name: 'Овсянка', kcal: 370, p: 13.5, f: 7, c: 58.7 });
  s.dishes = [
    { id: 'd1', name: 'Курица с рисом по-моему', items: [{ pid: 'chicken', g: 180 }, { pid: 'rice', g: 70 }, { pid: 'veg', g: 150 }, { pid: 'oil', g: 5 }], steps: 'Обжарить курицу\nСварить рис', m: 'l', t: 25 },
    { id: 'd2', name: 'Омлет', items: [{ pid: 'egg', g: 180 }, { pid: 'bread', g: 40 }], steps: '', m: 'b', t: 10 },
    { id: 'd3', name: 'Овсянка утренняя', items: [{ pid: 'precoat01', g: 70 }, { pid: 'tvorog', g: 150 }], steps: '' } // без m и t — как в старых версиях
  ];
  s.slots[1].variants[0].dish = 'd1'; s.slots[0].variants[0].recipe = 'z1';
  s.plans = s.plans || {}; s.plans.bulk = { slots: clone(s.slots), schedule: clone(s.schedule), base: clone(s.schedule), prof: {} };
  s.planUndo = clone(s.slots);
  s.dayMenus = s.dayMenus || {};
  s.dayMenus['2026-12-16'] = { created: T0, cost: 3, meals: [
    { slot: 'breakfast', dish: 'z1', name: 'Овсянка', cost: 1, items: [{ pid: 'precoat01', g: 60 }] },
    { slot: 'lunch', dish: 'my:d1', name: 'Курица с рисом по-моему', cost: 1, items: [{ pid: 'chicken', g: 180 }] },
    { slot: 'snack', dish: 'hs:egg', name: 'Из запасов', cost: 0, items: [{ pid: 'egg', g: 120 }] },
    { slot: 'dinner', dish: 'rd:rdrec1', name: 'Паста впрок', ready: 'rdrec1', cost: 0, items: [{ pid: 'penne', g: 90 }] }] };
  s.mplan = { created: T0, n: 1, accepted: false, days: [{ iso: '2026-12-16', meals: [{ slot: 'lunch', name: 'Курица', src: 'Моё блюдо', cid: 'd:d1', items: [{ pid: 'chicken', g: 150 }] }, { slot: 'dinner', name: 'База', src: 'Из базы', cid: 'r:pm1', items: [{ pid: 'rice', g: 80 }] }, { slot: 'snack', name: 'Вариант', cid: 'v:snack:0', items: [] }] }] };
  s.mtpl = [{ id: 'trec', name: 'Шаблон', days: [{ meals: [{ slot: 'lunch', name: 'Омлет', cid: 'd:d2', items: [{ pid: 'egg', g: 120 }] }] }] }];
  s.stock = { items: { precoat01: { g: 500, added: '2026-12-01' }, chicken: { g: 600, added: '2026-12-10', exp: '2026-12-18' } }, log: [{ t: T0, pid: 'precoat01', d: 500, why: 'Покупка' }], used: {}, excl: [],
    ready: [{ id: 'rdrec1', name: 'Паста впрок', dish: 'pm1', n: 2, items: [['penne', 90], ['chicken', 150]], mac: [0, 0, 0, 0], made: '2026-12-15', exp: '2026-12-18', skip: [] }] };
  s.favRec = ['z1', 'my:d1', 'pm3', 'z999']; // z999 — такого рецепта нет и до миграции
  s.dislike = ['pm2', 'my:d2'];
  const f = clone(Object.values(seed.accounts)[0].state); f.schema = 2;
  f.dishes = [{ id: 'd1', name: 'Салат друга', items: [{ pid: 'tuna', g: 100 }, { pid: 'veg', g: 200 }], steps: '', m: 'l', t: 10 }];
  f.favRec = ['my:d1'];
  return { v: 2, active: 'acook', updatedAt: T0, accounts: { acook: { name: 'Повар', state: s }, afrd: { name: 'Друг', state: f } } };
}
module.exports = { build };
