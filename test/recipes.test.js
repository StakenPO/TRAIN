// Этап 2: единые рецепты (recipes.js). Запуск: node test/recipes.test.js
// Здесь база — блюда menu.js в том виде, в каком их собирает приложение; полная база (со старыми встроенными рецептами) — в сценарии recipes.
const assert = require('assert'), fs = require('fs'), path = require('path');
const RC = require('../recipes.js'), PR = require('../products.js'), MENU = require('../menu.js'), CAT = require('./lib/catalog.js')();
const { build } = require('./fixtures/legacy-recipes.js');
const SEED = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'seed.json'), 'utf8'));
const clone = o => JSON.parse(JSON.stringify(o)), J = JSON.stringify;
let n = 0; const ok = (c, m) => { n++; assert.ok(c, m) }, eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m) };
const deepFreeze = o => { Object.values(o).forEach(v => v && typeof v === 'object' && deepFreeze(v)); return Object.freeze(o) };
const BASE = deepFreeze(MENU.DISHES.map(d => ({ id: d.id, m: d.m, name: d.name, t: d.t, bulk: d.bulk, items: d.it, tip: '', prep: d.prep || null })));
const prodOf = s => id => PR.own(s, id) || PR.ownOrCat(s, id) || CAT.find(c => c.id === PR.canon(s, id));
const st = () => build(SEED).accounts.acook.state;

// 1. Модель: КБЖУ каждого рецепта базы совпадает с расчётом menu.js; состав не меняется
{ const s = st(), P = prodOf(s); let worst = 0;
  BASE.forEach(d => { const r = RC.fromBase(d), a = RC.macros(r, P), b = MENU.macOf(d.items, id => CAT.find(c => c.id === id));
    worst = Math.max(worst, Math.abs(a[0] - b[0])); eq(r.items, d.items.map(([id, g]) => [id, +g]), 'состав ' + d.id) });
  ok(worst < 0.01, 'КБЖУ рецептов базы как в menu.js, расхождение ' + worst);
  const pm = RC.fromBase(BASE.find(d => d.prep)); ok(pm.cookedG > 0 && pm.src === 'base', 'у Meal prep известен вес готовой порции');
  ok(RC.fromBase(BASE.find(d => !d.prep)).cookedG === null, 'у остальных вес готовой порции пуст'); }

// 2. Свои рецепты: модель из прежнего формата, сведения — из recMeta
{ const s = st(), d3 = RC.find(BASE, s, 'my:d3');
  ok(d3 && d3.src === 'own' && d3.m === 'any' && d3.t === 20 && d3.serv === 1 && d3.base === null, 'своё блюдо без m и t — значения по умолчанию, как в приложении');
  s.recMeta = { d1: { base: 'z1', cookedG: 420, serv: 2 } }; const d1 = RC.find(BASE, s, 'my:d1');
  ok(d1.base === 'z1' && d1.cookedG === 420 && d1.serv === 2, 'сведения из recMeta');
  eq(RC.find(BASE, s, 'd:d1').id, 'my:d1', 'ссылка плана d:'); eq(RC.find(BASE, s, 'r:pm1').id, 'pm1', 'ссылка плана r:');
  ok(RC.find(BASE, s, 'rd:rdrec1').src === 'ready' && RC.find(BASE, s, 'hs:egg').dynamic, 'контейнер и блюдо из запасов');
  ok(RC.find(BASE, s, 'z999') === null && RC.find(BASE, s, 'my:nope') === null, 'несуществующие — null'); }

// 3. Ссылки на рецепты: все места хранения
{ const s = st(), r = RC.refs(s), where = r.map(x => x.where.replace(/\.\d+/g, '.#').replace(/^(dayMenus|plans)\.[^.]+/, '$1.*'));
  ['slots.#.variants.#.recipe', 'slots.#.variants.#.dish', 'plans.*', 'planUndo', 'dayMenus.*', 'mplan.days', 'mtpl', 'stock.ready', 'favRec', 'dislike'].forEach(k => ok(where.some(w => w.startsWith(k)), 'ссылки не найдены в ' + k));
  ok(!r.some(x => x.id.startsWith('v:')), 'ссылки на варианты рациона (v:) — не рецепты');
  eq(RC.unresolved(BASE, s).map(x => x.id), ['z999'], 'битая только z999 (была и до миграции)');
  // все ингредиенты всех рецептов находят продукт
  eq(RC.missingProducts(BASE, s, prodOf(s)), [], 'ингредиенты находят продукты'); }

// 4. Своя версия: исходный рецепт не меняется (база заморожена), версия — своё блюдо прежнего формата
{ const s = st(), z1 = RC.find(BASE, s, 'z1'), before = J(BASE);
  const v = RC.makeVersion(z1, 'dv1', id => id, 'шаг 1\nшаг 2');
  eq(Object.keys(v.dish).sort(), ['id', 'items', 'm', 'name', 'steps', 't'], 'формат своего блюда прежний');
  ok(v.dish.name === 'Моё: ' + z1.name && v.meta.base === 'z1', 'название и ссылка на исходное');
  eq(v.dish.items.map(i => [i.pid, i.g]), z1.items, 'состав скопирован');
  v.dish.items[0].g = 999; eq(J(BASE), before, 'правка копии не меняет базу');
  s.dishes.push(v.dish); s.recMeta = { dv1: v.meta };
  eq(RC.versionsOf(s, 'z1').map(d => d.id), ['dv1'], 'версия находится по исходному');
  ok(RC.refs(s).some(x => x.id === 'z1' && x.where === 'recMeta.dv1.base'), 'ссылка версии на исходное — среди ссылок');
  const pm = RC.find(BASE, s, BASE.find(d => d.prep).id), vp = RC.makeVersion(pm, 'dv2', id => id, '');
  ok(vp.meta.cookedG === pm.cookedG, 'вес готовой порции переходит в версию'); ok(vp.dish.m !== 'd', 'приём «ужин» — как «обед/ужин» в своих блюдах'); }

// 5. Дубли: только отчёт
{ const s = st(), ident = id => { const p = prodOf(s)(id); return p ? PR.ident(p, PR.catIndex(CAT)) || p.id : id };
  s.dishes.push({ id: 'dcopy', name: 'Копия', items: RC.fromBase(BASE[0]).items.map(([pid, g]) => ({ pid, g })) });
  const d = RC.dupReport(BASE, s, ident); ok(d.some(x => x.kind === 'own' && [x.a, x.b].includes('my:dcopy') && [x.a, x.b].includes(BASE[0].id)), 'своё блюдо с составом блюда базы найдено');
  ok(s.dishes.some(x => x.id === 'dcopy'), 'ничего не удалено');
  ok(RC.sameItems([['a', 100]], [['a', 109]], x => x) && !RC.sameItems([['a', 100]], [['a', 115]], x => x), 'граммы ±10%'); }

// 6. Аккаунты: одинаковый ID своего блюда в разных аккаунтах — разные рецепты
{ const r = build(SEED), a = RC.find(BASE, r.accounts.acook.state, 'my:d1'), b = RC.find(BASE, r.accounts.afrd.state, 'my:d1');
  ok(a.name !== b.name, 'my:d1 у каждого аккаунта своё'); }

console.log(`OK: рецепты, ${n} проверок, база ${BASE.length} блюд`);
