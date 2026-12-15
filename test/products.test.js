// Этап 1: единый каталог продуктов (products.js). Запуск: node test/products.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const PR = require('../products.js'), CAT = require('./lib/catalog.js')(), { build, ID } = require('./fixtures/legacy.js');
const SEED = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'seed.json'), 'utf8'));
const clone = o => JSON.parse(JSON.stringify(o)), J = JSON.stringify;
let n = 0; const ok = (c, m) => { n++; assert.ok(c, m) }, eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m) };
const fresh = () => build(SEED, CAT), old = () => fresh().accounts.aold.state;
const P = (s, id) => s.products.find(p => p.id === id);

// 1. Все места хранения ссылок найдены
{ const s = old(), r = PR.refs(s).filter(x => x.id === ID.OAT), where = new Set(r.map(x => x.where.replace(/\.\d+(\.|$)/g, '.#$1').replace(/^(dayMenus|extras|stock\.used|eaten\.fit|plans)\.[^.]+/, '$1.*')));
  const need = ['slots', 'plans', 'planUndo', 'dishes', 'dayMenus', 'mplan', 'mtpl', 'extras', 'stock.items', 'stock.log', 'stock.used', 'stock.excl', 'stock.ready', 'shop.have', 'shop.bought', 'shop.unit', 'shop.extra', 'shop.sets', 'pantry', 'rcMap', 'eaten.fit'];
  need.forEach(k => ok([...where].some(w => w.startsWith(k)), 'ссылка на продукт не найдена в ' + k));
  ok(r.length >= 25, 'ссылок на овсянку: ' + r.length);
  // ни одного места, где ID есть, а sites() его не видит
  const seen = new Set(r.map(x => x.where)); const all = PR.findIds(s, [ID.OAT]).filter(w => !w.startsWith('products.'));
  const miss = all.filter(w => !seen.has(w) && !seen.has(w.replace(/\.(pid|0)$/, '')) && !seen.has(w.split('.').slice(0, -1).join('.')) && ![...seen].some(x => w.startsWith(x + '.')));
  eq(miss, [], 'места с ID, которые не обходит sites()'); }

// 2. Нормализация при миграции: что объединяется и что нет
{ const s = old(), s0 = clone(s), sf0 = PR.stockFacts(s0), if0 = PR.itemFacts(s0, CAT), un0 = PR.unresolved(s0, CAT).length;
  const rep = PR.canonicalize(s, CAT, { t: 1 });
  eq(rep.renamed.map(x => x.from + '→' + x.to), [ID.OAT + '→c_oats'], 'переименования');
  eq(rep.merged.map(x => x.drop + '→' + x.keep), [ID.QK + '→c_quark'], 'автообъединения');
  ok(!P(s, ID.OAT) && P(s, 'c_oats') && P(s, 'c_oats').name === 'Овсянка Kölln' && P(s, 'c_oats').packG === 500 && P(s, 'c_oats').code === '4000417020004' && P(s, 'c_oats').price.eur === 1.29, 'овсянка: свои название, упаковка, штрихкод и цена на месте');
  ok(P(s, 'c_skyr') && P(s, ID.SK) && P(s, ID.PUD1) && P(s, ID.PUD2) && P(s, ID.DUMP1) && P(s, ID.DUMP2) && P(s, ID.BAN), 'неоднозначные не тронуты');
  eq(s.products.length, s0.products.length - 1, 'продуктов на один меньше');
  // запасы: остатки, сроки, журнал по каждому продукту
  const map = id => PR.canon(s, id);
  eq(PR.stockFacts(s), PR.stockFacts(s0, map), 'остатки, сроки и журнал по каждому продукту сохранились');
  eq(s.stock.items.c_quark, { g: 750, added: '2026-12-10', exp: '2026-12-20' }, 'кварк: остатки сложены, срок прежний');
  eq(s.stock.log.length, s0.stock.log.length, 'все записи журнала на месте');
  eq(s.stock.log.map(l => [l.t, l.d, l.why]), s0.stock.log.map(l => [l.t, l.d, l.why]), 'журнал: время, количество, причина не менялись');
  eq(s.stock.items.c_oats, s0.stock.items[ID.OAT], 'запись запасов овсянки та же');
  // КБЖУ всех наборов позиций
  const if1 = PR.itemFacts(s, CAT); Object.keys(if0).forEach(k => ok(Math.abs(if0[k][0] - if1[k][0]) < 0.5 && Math.abs(if0[k][1] - if1[k][1]) < 0.1, 'КБЖУ изменились: ' + k));
  ok(PR.unresolved(s, CAT).length <= un0, 'новых битых ссылок нет');
  eq(PR.checkAlias(s, CAT), [], 'таблица старых ID без ошибок');
  eq(PR.findIds(s, [ID.OAT, ID.QK]), [], 'старые ID нигде не остались');
  eq(s.alias, { [ID.OAT]: 'c_oats', [ID.QK]: 'c_quark' }, 'таблица старых ID');
  eq(s.rcMap['koelln haferflocken'], 'c_oats', 'чек узнаёт овсянку');
  // позиции одного продукта в одном наборе сложились
  const dish = s.dishes.find(d => d.id === 'dmig1'); eq(dish.items, [{ pid: 'c_oats', g: 60 }, { pid: 'c_quark', g: 250 }], 'блюдо: кварк сложен');
  eq(s.slots[0].variants[0].items.filter(i => i.pid === 'c_quark' || i.pid === 'c_oats').map(i => i.pid + ':' + i.g), ['c_oats:50', 'c_quark:70'], 'вариант: кварк 50 + 20 сложен');
  eq(s.shop.have.c_quark, 150, 'покупки: «есть дома» сложено'); eq(s.stock.excl, ['c_oats', ID.DUMP2], 'исключения');
  ok(s.stock.used['2026-12-14|breakfast'][1][0] === 'c_quark' && s.extras['2026-12-14'][1].used[2][0] === 'ready:rdmig', 'списания при «Съел» и контейнеры');
  // повторный запуск ничего не меняет
  const s1 = clone(s), rep2 = PR.canonicalize(s, CAT, { t: 2 }); ok(!rep2.merged.length && !rep2.renamed.length && J(s) === J(s1), 'нормализация идемпотентна'); }

// 3. Возможные дубли: каждый случай со своей причиной, ничего лишнего
{ const s = old(); PR.canonicalize(s, CAT, { t: 1 }); const d = PR.findDups(s, CAT), k = x => [x.a, x.b].sort().join('|');
  const by = Object.fromEntries(d.map(x => [k(x), x]));
  const sk = by[['c_skyr', ID.SK].sort().join('|')]; ok(sk && sk.kind === 'same' && !sk.safe, 'скир: один продукт справочника, но конфликты');
  ok(['name', 'kcal', 'price', 'exp'].every(f => sk.conflicts.some(c => c.f === f)), 'скир: видны название, ккал, цена, срок');
  const pd = by[[ID.PUD1, ID.PUD2].sort().join('|')]; ok(pd && pd.kind === 'code' && !pd.safe, 'один штрихкод — только предложение');
  const dm = by[[ID.DUMP1, ID.DUMP2].sort().join('|')]; ok(dm && dm.kind === 'name' && !dm.safe, 'одно название без справочника — только предложение');
  const bn = d.find(x => x.kind === 'link' && x.b === ID.BAN); ok(bn && bn.a === 'c_banana' && !bn.safe, 'банан: предложение привязать к справочнику');
  ok(!d.some(x => x.safe), 'после миграции безопасных дублей не осталось');
  ok(!d.some(x => [x.a, x.b].includes('chicken')), 'лишних пар нет');
  // «это разные продукты» скрывает пару
  s.prodNotDup = [[ID.PUD1, ID.PUD2]]; ok(!PR.findDups(s, CAT).some(x => k(x) === k(pd)), '«Это разные продукты» скрывает пару'); }

// 4. Ручное объединение и полная отмена
function mergeUndo(label, keep, drop, opt, check) {
  const s = old(); PR.canonicalize(s, CAT, { t: 1 }); const before = J(s), sf0 = PR.stockFacts(s);
  const u = PR.merge(s, keep, drop, CAT, Object.assign({ t: 5 }, opt));
  eq(PR.checkAlias(s, CAT), [], label + ': таблица старых ID'); eq(PR.findIds(s, [drop]), [], label + ': старый ID не остался');
  // остатки и журнал по каждому продукту те же; сроки: у записи ближайший, остальные — в merged[].stock
  const sa = PR.stockFacts(s), sb = PR.stockFacts(JSON.parse(before), id => id === drop ? keep : id), noExp = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Object.assign({}, v, { exp: null })]));
  eq(noExp(sa), noExp(sb), label + ': остатки, даты и журнал');
  const kept = new Set([...(sa[keep] || { exp: [] }).exp, ...((P(s, keep) || {}).merged || []).flatMap(m => Object.values(m.stock || {}).map(x => x.exp)).filter(Boolean)]);
  ok((sb[keep] || { exp: [] }).exp.every(e => kept.has(e)), label + ': ни один срок годности не потерян');
  if (check) check(s, u);
  const uj = JSON.parse(J(u)); // запись отмены переживает сохранение
  const r = PR.undo(s, uj); ok(r.ok, label + ': отмена прошла'); eq(J(s), before, label + ': после отмены данные байт в байт как были');
  return u }
// скир: конфликты, главные поля — у c_skyr; второй целиком в merged; сроки: остаётся ближайший, второй — в merged.stock
mergeUndo('скир', 'c_skyr', ID.SK, {}, (s, u) => { const p = P(s, 'c_skyr');
  ok(p.name === CAT.find(c => c.id === 'c_skyr').name && p.kcal === CAT.find(c => c.id === 'c_skyr').kcal, 'главные значения — основного');
  ok(p.pieceG === 450 && p.pieceName === 'стакан' && p.code === '4056489000011', 'штучный вес и штрихкод второго не потерялись');
  ok(p.price.eur === 1.19, 'цена — самая свежая');
  const m = p.merged[p.merged.length - 1]; ok(m.id === ID.SK && m.kcal === 66 && m.name === 'Skyr Natur Milbona' && m.price.eur === 1.19 && m.stock[ID.SK].exp === '2026-12-28' && m.stock.c_skyr.g === 450, 'второй продукт целиком сохранён в merged');
  eq(s.stock.items.c_skyr.g, 1350, 'остатки сложены'); eq(s.stock.items.c_skyr.exp, '2026-12-22', 'срок — ближайший');
  eq(s.rcMap['skyr natur'], 'c_skyr', 'чек'); eq(s.shop.unit.c_skyr, 'pc', 'единица в покупках не потерялась');
  ok(u.conflicts.length >= 4, 'конфликты переданы для показа') });
// главные поля — второго продукта, ID — справочника
mergeUndo('скир наоборот', 'c_skyr', ID.SK, { main: ID.SK }, s => { const p = P(s, 'c_skyr'); ok(p.name === 'Skyr Natur Milbona' && p.kcal === 66 && p.id === 'c_skyr' && p.pieceG === 450, 'значения второго, ID справочника'); ok(p.merged.some(m => m.id === 'c_skyr' && m.price && m.price.eur === 1.49), 'данные справочного сохранены') });
// пудинги: разные штрихкоды объединяются в список
mergeUndo('пудинги', ID.PUD1, ID.PUD2, {}, s => { const p = P(s, ID.PUD1); eq(PR.codesOf(p), ['4000000000017'], 'один штрихкод'); eq(s.noBuy.includes(ID.PUD1), true, '«не покупать» перешло') });
// пельмени: штучный вес от второго
mergeUndo('пельмени', ID.DUMP2, ID.DUMP1, {}, s => { const p = P(s, ID.DUMP2); ok(p.pieceG === 12, 'штучный вес не потерялся'); eq(s.stock.items[ID.DUMP2].g, 1000, 'остатки перешли') });
// банан: привязка к справочнику — свои значения остаются, ID справочника
mergeUndo('банан', 'c_banana', ID.BAN, {}, (s, u) => { const p = P(s, 'c_banana'); ok(u.link && p.catId === 'c_banana' && p.name === CAT.find(c => c.id === 'c_banana').name, 'привязан'); eq(s.products.indexOf(p), JSON.parse(J(old())).products.length - 2, 'на том же месте в списке') });
// сроки годности: обе исходные записи запасов целиком (количество, дата добавления, срок, минимум, категория) и журнал по исходным продуктам
{ const s = old(); PR.canonicalize(s, CAT, { t: 1 }); const k0 = clone(s.stock.items.c_skyr), d0 = clone(s.stock.items[ID.SK]);
  const logK = s.stock.log.filter(l => l.pid === 'c_skyr').map(l => clone(l)), logD = s.stock.log.filter(l => l.pid === ID.SK).map(l => clone(l));
  PR.merge(s, 'c_skyr', ID.SK, CAT, { t: 5 }); const h = P(s, 'c_skyr').merged.slice(-1)[0];
  eq(h.stock, { c_skyr: k0, [ID.SK]: d0 }, 'обе записи запасов сохранены как были');
  ok(k0.exp !== d0.exp && k0.added !== d0.added && k0.g !== d0.g, 'в примере разные сроки, даты и количества');
  eq(h.stock.c_skyr.g + h.stock[ID.SK].g, s.stock.items.c_skyr.g, 'партии из истории в сумме дают остаток после объединения');
  // журнал: по pid0 записи делятся обратно на исходные продукты
  eq(s.stock.log.filter(l => (l.pid0 || l.pid) === 'c_skyr').map(l => [l.t, l.d, l.why]), logK.map(l => [l.t, l.d, l.why]), 'журнал первого продукта восстанавливается');
  eq(s.stock.log.filter(l => l.pid0 === ID.SK).map(l => [l.t, l.d, l.why]), logD.map(l => [l.t, l.d, l.why]), 'журнал второго продукта восстанавливается');
  // переживает сохранение (JSON), повторное объединение и не мешает проверкам
  const r = JSON.parse(J(s)); eq(P(r, 'c_skyr').merged, P(s, 'c_skyr').merged, 'история переживает сохранение');
  eq(PR.findIds(s, [ID.SK]), [], 'старый ID только в истории и в pid0 журнала'); }

// разные продукты справочника — нельзя
{ const s = old(); PR.canonicalize(s, CAT, { t: 1 }); assert.throws(() => PR.merge(s, 'c_skyr', 'c_quark', CAT), /разные продукты справочника/); n++ }

// 5. Отмена после других изменений
{ const s = old(); PR.canonicalize(s, CAT, { t: 1 }); const u = PR.merge(s, 'c_skyr', ID.SK, CAT, { t: 5 });
  const t = clone(s); t.weights.push({ date: '2026-12-15', w: 80 }); const r = PR.undo(t, clone(u)); ok(r.ok && t.weights.length === s.weights.length + 1, 'не связанные изменения не мешают отмене и сохраняются');
  const t3 = clone(s); t3.stock.items.chicken = { g: 500, added: '2026-12-15' }; t3.stock.log.push({ t: 9, pid: 'chicken', d: 500, why: 'Покупка' });
  const r3 = PR.undo(t3, clone(u)); ok(r3.ok && t3.stock.items.chicken.g === 500 && t3.stock.items[ID.SK].g === 900 && t3.stock.items.c_skyr.g === 450, 'покупка другого продукта не мешает отмене');
  // автообъединение при миграции тоже можно разделить
  { const m = old(); const rep = PR.canonicalize(m, CAT, { t: 1 }); const r4 = PR.undo(m, clone(rep.merged[0].undo));
    ok(r4.ok && P(m, ID.QK) && m.stock.items[ID.QK].g === 500 && m.stock.items.c_quark.g === 250 && !m.alias[ID.QK] && m.alias[ID.OAT] === 'c_oats', 'автообъединение разделяется, переименование остаётся');
    eq(PR.checkAlias(m, CAT), [], 'после разделения таблица старых ID без ошибок') }
  const t2 = clone(s); t2.stock.items.c_skyr.g = 10; const r2 = PR.undo(t2, clone(u)); ok(!r2.ok && r2.bad.some(b => b.startsWith('stock.items')), 'изменили остаток — отмена отказывает и говорит где'); eq(t2.stock.items.c_skyr.g, 10, 'при отказе ничего не меняется'); }

// 6. Цепочки старых ID: a → b, потом b → c; отмена по очереди
{ const s = old(); PR.canonicalize(s, CAT, { t: 1 });
  const u1 = PR.merge(s, ID.DUMP2, ID.DUMP1, CAT, { t: 5 }); eq(s.alias[ID.DUMP1], ID.DUMP2, 'a → b');
  s.products.push({ id: 'pmigdm010', name: 'Пельмени домашние', kcal: 250, p: 11, f: 12, c: 24 });
  const before2 = J(s), u2 = PR.merge(s, 'pmigdm010', ID.DUMP2, CAT, { t: 6 });
  eq([s.alias[ID.DUMP1], s.alias[ID.DUMP2]], ['pmigdm010', 'pmigdm010'], 'цепочки нет: оба старых ID ведут на последний');
  eq(PR.checkAlias(s, CAT), [], 'без циклов и битых'); eq(PR.canon(s, ID.DUMP1), 'pmigdm010', 'старый ID находит продукт'); ok(PR.own(s, ID.DUMP1).id === 'pmigdm010', 'поиск по самому старому ID');
  ok(PR.undo(s, u2).ok && J(s) === before2, 'отмена второго: a → b снова'); eq(s.alias[ID.DUMP1], ID.DUMP2, 'a → b восстановлено');
  ok(PR.undo(s, u1).ok && !s.alias[ID.DUMP1] && P(s, ID.DUMP1), 'отмена первого');
  // плохие таблицы
  const bad = clone(s); bad.alias = { x1: 'x2', x2: 'chicken', x3: 'x3', x4: 'нет_такого', chicken: 'egg' };
  const e = PR.checkAlias(bad, CAT); ok(e.some(x => x.startsWith('цепочка: x1')) && e.some(x => x.startsWith('сам на себя: x3')) && e.some(x => x.startsWith('битая ссылка: x4')) && e.some(x => x.includes('занят живым продуктом: chicken')), 'проверка находит цепочку, петлю, битую ссылку, занятый ID: ' + e.join('; '));
  const cyc = clone(s); cyc.alias = { y1: 'y2', y2: 'y1' }; ok(PR.checkAlias(cyc, CAT).some(x => x.startsWith('цепочка')), 'цикл найден'); ok(['y1', 'y2'].includes(PR.canon(cyc, 'y1')), 'цикл не зависает'); }

// 7. Аккаунты не влияют друг на друга
{ const r = fresh(), f0 = J(r.accounts.afrd.state); PR.canonicalize(r.accounts.aold.state, CAT, { t: 1 }); eq(J(r.accounts.afrd.state), f0, 'второй аккаунт не изменился');
  const rep = PR.canonicalize(r.accounts.afrd.state, CAT, { t: 1 }); eq(rep.renamed.map(x => x.to), ['c_oats'], 'у второго своя нормализация'); eq(r.accounts.afrd.state.stock.items.c_oats.g, 1000, 'его запасы на месте'); }

// 8. Настоящие данные без дублей не меняются (тестовые данные seed)
{ const s = clone(Object.values(SEED.accounts)[0].state), b = J(s), rep = PR.canonicalize(s, CAT, { t: 1 }); ok(!rep.merged.length && !rep.renamed.length && J(s) === b, 'данные без старых ID не меняются') }
// необязательно: настоящая старая копия (только локально)
if (process.env.OLDBK) { const o = JSON.parse(fs.readFileSync(process.env.OLDBK, 'utf8')); const root = o.root || o;
  Object.values(root.accounts || { x: { state: root } }).forEach(a => { const s = clone(a.state), s0 = clone(s), rep = PR.canonicalize(s, CAT, { t: 1 });
    eq(PR.stockFacts(s), PR.stockFacts(s0, id => PR.canon(s, id)), 'копия: запасы'); console.log('  настоящая копия:', a.name, 'переименовано', rep.renamed.length, 'объединено', rep.merged.length, 'возможных дублей', PR.findDups(s, CAT).length) }) }

console.log(`OK: каталог продуктов, ${n} проверок`);
