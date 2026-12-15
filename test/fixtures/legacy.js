// Синтетические старые данные для этапа 1 (каталог продуктов). Не настоящие данные пользователя.
// build(seedRoot) → root {v:2,…} с двумя аккаунтами схемы 0. Сложные случаи:
//  OAT  — свой ID p… со ссылкой на справочник c_oats, ссылки на него во всех местах хранения → станет c_oats
//  QK   — полный дубль c_quark (те же поля, тот же срок) → объединится автоматически, остатки сложатся
//  SK   — c_skyr и «Skyr Natur» со своим КБЖУ, ценой и другим сроком → только «Возможные дубли»
//  PUD1/PUD2 — один штрихкод у разных продуктов → только «Возможные дубли»
//  DUMP1/DUMP2 — два своих «Пельмени» с одинаковым КБЖУ, без справочника → только «Возможные дубли»
//  BAN  — свой продукт с названием и КБЖУ продукта справочника c_banana → предложение «привязать к справочнику»
const ID = { OAT: 'pmigoat01', QK: 'pmigqk002', SK: 'pmigsk003', PUD1: 'pmigpd004', PUD2: 'pmigpd005', DUMP1: 'pmigdm006', DUMP2: 'pmigdm007', BAN: 'pmigbn008', F_OAT: 'pfrdoat09' };
const clone = o => JSON.parse(JSON.stringify(o));
function build(seed, CAT) {
  const base = clone(Object.values(seed.accounts)[0].state);
  delete base.schema;
  const s = base, c = id => CAT.find(x => x.id === id), T0 = 1765800000000;
  const oat = c('c_oats'), qk = c('c_quark'), sk = c('c_skyr'), ban = c('c_banana');
  s.products.push(
    { id: ID.OAT, catId: 'c_oats', name: 'Овсянка Kölln', kcal: 372, p: 13.5, f: 7, c: 58.7, packG: 500, price: { eur: 1.29, g: 500, t: T0 }, code: '4000417020004' },
    { id: 'c_quark', catId: 'c_quark', name: qk.name, kcal: qk.kcal, p: qk.p, f: qk.f, c: qk.c },
    { id: ID.QK, catId: 'c_quark', name: qk.name, kcal: qk.kcal, p: qk.p, f: qk.f, c: qk.c },
    { id: 'c_skyr', catId: 'c_skyr', name: sk.name, kcal: sk.kcal, p: sk.p, f: sk.f, c: sk.c, price: { eur: 1.49, g: 450, t: T0 } },
    { id: ID.SK, catId: 'c_skyr', name: 'Skyr Natur Milbona', kcal: 66, p: 11, f: 0.2, c: 4.1, pieceG: 450, pieceName: 'стакан', price: { eur: 1.19, g: 450, t: T0 + 1000 }, code: '4056489000011' },
    { id: ID.PUD1, name: 'Протеиновый пудинг ваниль', kcal: 75, p: 10, f: 1.5, c: 5, code: '4000000000017' },
    { id: ID.PUD2, name: 'Пудинг шоколадный', kcal: 110, p: 3.2, f: 3, c: 17, code: '4000000000017' },
    { id: ID.DUMP1, name: 'Пельмени', kcal: 250, p: 11, f: 12, c: 24, pieceG: 12, pieceName: 'шт' },
    { id: ID.DUMP2, name: 'пельмени', kcal: 250, p: 11, f: 12, c: 24 },
    { id: ID.BAN, name: ban.name, kcal: ban.kcal, p: ban.p, f: ban.f, c: ban.c }
  );
  // ссылки на OAT во всех местах хранения
  s.slots[0].variants[0].items.push({ pid: ID.OAT, g: 50 }, { pid: ID.QK, g: 50 }, { pid: 'c_quark', g: 20 });
  s.dishes.push({ id: 'dmig1', name: 'Овсянка с кварком', items: [{ pid: ID.OAT, g: 60 }, { pid: 'c_quark', g: 150 }, { pid: ID.QK, g: 100 }] });
  s.plans = s.plans || {}; s.plans.bulk = { slots: clone(s.slots), schedule: clone(s.schedule), base: clone(s.schedule), prof: {} };
  s.planUndo = clone(s.slots);
  s.dayMenus = s.dayMenus || {}; s.dayMenus['2026-12-16'] = { created: T0, cost: 1, meals: [{ slot: 'breakfast', dish: 'z1', name: 'Овсянка', cost: 1, items: [{ pid: ID.OAT, g: 60 }, { pid: ID.QK, g: 250 }] }] };
  s.mplan = { created: T0, n: 1, accepted: false, days: [{ iso: '2026-12-16', meals: [{ name: 'Завтрак', items: [{ pid: ID.OAT, g: 60 }] }] }] };
  s.mtpl = [{ id: 'tmig', name: 'Шаблон', days: [{ meals: [{ name: 'Завтрак', items: [{ pid: ID.OAT, g: 70 }, { pid: ID.QK, g: 200 }] }] }] }];
  s.extras = s.extras || {}; s.extras['2026-12-14'] = [{ id: 'xmig', t: T0, name: 'Овсянка', pid: ID.OAT, g: 40, kcal: 149, p: 5.4, f: 2.8, c: 23.5, used: [[ID.OAT, 40]] },
    { id: 'xmig2', t: T0 + 1, name: 'Миска', items: [[ID.OAT, 30], [ID.QK, 100]], kcal: 178, p: 16, f: 2, c: 21, used: [[ID.OAT, 30], [ID.QK, 100], ['ready:rdmig', 1]] }];
  s.stock = { items: {}, log: [], used: {}, excl: [], ready: [] };
  const st = s.stock;
  st.items[ID.OAT] = { g: 430, added: '2026-12-01', exp: '2027-03-01', min: 200 };
  st.items['c_quark'] = { g: 250, added: '2026-12-10', exp: '2026-12-20' };
  st.items[ID.QK] = { g: 500, added: '2026-12-12', exp: '2026-12-20' };
  st.items['c_skyr'] = { g: 450, added: '2026-12-10', exp: '2026-12-22' };
  st.items[ID.SK] = { g: 900, added: '2026-12-13', exp: '2026-12-28', cat: 'Белок' };
  st.items[ID.DUMP1] = { g: 1000, added: '2026-12-01', exp: '2027-02-01' };
  st.log.push({ t: T0, pid: ID.OAT, d: 500, why: 'Чек' }, { t: T0 + 1, pid: ID.OAT, d: -70, why: 'Съел: Завтрак' },
    { t: T0 + 2, pid: 'c_quark', d: 250, why: 'Покупка' }, { t: T0 + 3, pid: ID.QK, d: 500, why: 'Чек' },
    { t: T0 + 4, pid: 'c_skyr', d: 450, why: 'Покупка' }, { t: T0 + 5, pid: ID.SK, d: 900, why: 'Чек' }, { t: T0 + 6, pid: ID.DUMP1, d: 1000, why: 'Добавлен' });
  st.used['2026-12-14|breakfast'] = [[ID.OAT, 70], [ID.QK, 50]];
  st.excl.push(ID.OAT, ID.DUMP2);
  st.ready.push({ id: 'rdmig', name: 'Овсянка впрок', dish: null, n: 2, items: [[ID.OAT, 120], [ID.QK, 300], ['c_quark', 100]], mac: [0, 0, 0, 0], made: '2026-12-14', exp: '2026-12-16', skip: [] });
  s.shop = s.shop || {}; Object.assign(s.shop, { week: '', have: { [ID.OAT]: 200, c_quark: 100, [ID.QK]: 50 }, bought: { [ID.OAT]: true, [ID.QK]: true }, unit: { [ID.OAT]: 'g', [ID.SK]: 'pc' },
    extra: [{ pid: ID.OAT, g: 500, src: '' }], sets: [{ id: 'smig', name: 'Завтраки', items: [{ pid: ID.OAT, g: 500, src: '' }, { pid: ID.QK, g: 500, src: '' }] }] });
  s.pantry = { [ID.OAT]: { have: 100 } };
  s.rcMap = { 'koelln haferflocken': ID.OAT, 'magerquark': ID.QK, 'skyr natur': ID.SK };
  s.rcG = { 'koelln haferflocken': 500 };
  s.noBuy = ['c_eggwhite', ID.PUD2];
  s.eaten = s.eaten || { date: '', done: [] }; s.eaten.fit = { breakfast: { [ID.OAT]: 1.2, c_quark: 0.9 } };
  // второй аккаунт: свой ID овсянки, ничего общего с первым
  const f = clone(Object.values(seed.accounts)[0].state); delete f.schema;
  f.products.push({ id: ID.F_OAT, catId: 'c_oats', name: 'Овсянка', kcal: oat.kcal, p: oat.p, f: oat.f, c: oat.c });
  f.slots[0].variants[0].items.push({ pid: ID.F_OAT, g: 40 });
  f.stock = { items: { [ID.F_OAT]: { g: 1000, added: '2026-12-02' } }, log: [{ t: T0, pid: ID.F_OAT, d: 1000, why: 'Покупка' }], used: {}, excl: [], ready: [] };
  return { v: 2, active: 'aold', updatedAt: T0, accounts: { aold: { name: 'Старый', state: s }, afrd: { name: 'Друг', state: f } } };
}
module.exports = { build, ID };
