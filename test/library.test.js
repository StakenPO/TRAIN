// Этап 5.1: библиотека рецептов (library.js) и каталог (recipes.js). Запуск: node test/library.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const L = require('../library.js'), RC = require('../recipes.js'), MENU = require('../menu.js'), PREP = require('../prep.js'), CAT = require('./lib/catalog.js')();
let n = 0; const ok = (c, m) => { n++; assert.ok(c, m) }, eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m) };
const prod = id => CAT.find(c => c.id === id), low = s => s.trim().toLowerCase();
const LIB = L.DISHES.map(d => RC.libDish(d, L.PHOTOS[d.id])), BASE = MENU.DISHES.map(d => ({ id: d.id, m: d.m, name: d.name, t: d.t, bulk: d.bulk, items: d.it, prep: d.prep || null }));
const cats = L.CATS.map(c => c[0]);

// 1. Каждый рецепт полный: постоянный ID, раздел, приём, время, состав из справочника, шаги
eq(new Set(L.DISHES.map(d => d.id)).size, L.DISHES.length, 'ID не повторяются');
eq(new Set(L.DISHES.concat(MENU.DISHES).map(d => low(d.name))).size, L.DISHES.length + MENU.DISHES.length, 'названия не повторяются, в том числе с базой');
L.DISHES.forEach(d => {
  ok(/^lb_[a-z_]+$/.test(d.id), d.id + ': ID'); ok('blds'.includes(d.m) && cats.includes(d.cat), d.id + ': приём и раздел');
  ok(d.t >= 2 && d.t <= 120 && Number.isInteger(d.bulk) && d.bulk >= 0 && d.bulk <= 6, d.id + ': время и порции впрок');
  { const k = PREP.keepFor([d.name].concat(d.it.filter(x => x[1] > 5).map(([id]) => prod(id).name))).days; ok(k < 2 ? d.bulk === 0 : d.bulk <= k, `${d.id}: впрок на ${d.bulk}, а хранится ${k} дн.`) }
  ok(d.it.length >= 2 && d.it.every(([id, g]) => prod(id) && g >= 5 && g <= 400), d.id + ': все продукты есть в справочнике, граммы разумные');
  eq(new Set(d.it.map(x => x[0])).size, d.it.length, d.id + ': продукт не повторяется');
  ok(d.steps.length >= 2 && d.steps.every(s => s.length >= 12 && /[.!]$/.test(s)), d.id + ': шаги'); ok(d.extra.every(x => x && x.length < 60), d.id + ': несчитаемое');
  ok(!['kcal', 'p', 'f', 'c', 'mac'].some(k => k in d), d.id + ': КБЖУ не вписано руками');
});
// 2. КБЖУ — из справочника и в разумных пределах: калорийность сходится с белками, жирами и углеводами
LIB.forEach(d => { const m = RC.macros(RC.fromBase(d), prod), by = m[1] * 4 + m[2] * 9 + m[3] * 4;
  eq(m.map(Math.round), MENU.macOf(d.items, prod).map(Math.round), d.id + ': расчёт тот же, что у базы');
  ok(Math.abs(m[0] - by) <= m[0] * 0.12, `${d.id}: ${Math.round(m[0])} ккал и ${Math.round(by)} по БЖУ`);
  ok(d.m === 's' ? m[0] >= 100 && m[0] <= 400 : m[0] >= 350 && m[0] <= 800, `${d.id}: ${Math.round(m[0])} ккал на порцию`) });
// 3. Рядом с базой: нет одинаковых составов, все прежние рецепты разложены по разделам
eq(RC.dupReport(BASE.concat(LIB), { dishes: [] }, id => id).filter(x => /^lb_/.test(x.a) || /^lb_/.test(x.b)), [], 'составы не повторяют базу и друг друга');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), legacy = [...html.slice(html.indexOf('const RECIPES='), html.indexOf('const DSLOT=')).matchAll(/\{id:"([a-z]+_[a-z]+)",name:/g)].map(m => m[1]);
ok(legacy.length === 37, 'старых встроенных рецептов 37: ' + legacy.length); const known = MENU.DISHES.map(d => d.id).concat(legacy);
eq(known.filter(id => !cats.includes(L.CAT_OF[id])), [], 'у каждого прежнего рецепта есть раздел'); eq(Object.keys(L.CAT_OF).filter(id => !known.includes(id)), [], 'в таблице разделов нет лишних ID');
eq(L.MEAT.concat(L.FISH).filter(id => !prod(id)), [], 'списки мяса и рыбы — из справочника');
eq(CAT.filter(c => /курин|куриц|индей|говя|свин|ветчин|салями|пельмен|лосос|тунец|минтай|кревет|скумбр/i.test(c.name) && !L.MEAT.includes(c.id) && !L.FISH.includes(c.id)).map(c => c.id), [], 'ни один мясной или рыбный продукт не пропущен');
// 4. Фото — только с автором, источником и лицензией, файл лежит в репозитории
{ const free = /^(CC0( 1\.0)?|CC BY(-SA)? [1-4]\.\d( \w+)?|Public domain)$/, files = new Set(Object.values(L.PHOTOS).map(p => p.f)), dir = path.join(__dirname, '..', 'img', 'r');
  Object.entries(L.PHOTOS).forEach(([id, p]) => ok(free.test(p.lic) && /^img\/r\/[a-z0-9_]+\.webp$/.test(p.f), id + ': свободная лицензия и имя файла: ' + p.lic));
  { const cred = fs.readFileSync(path.join(__dirname, '..', 'img', 'CREDITS.md'), 'utf8'); ok(Object.values(L.PHOTOS).every(p => { const row = cred.split('\n').find(r => r.startsWith('| ' + p.f.slice(6) + ' |')); return row && row.includes('(' + p.src + ')') && row.includes('[' + p.lic + ']') }), 'CREDITS.md совпадает с PHOTOS');
    ok(Object.values(L.PHOTOS).every(p => /^https:\/\/www\.flickr\.com\/photos\/[^/]+\/\d+$/.test(p.src) && p.by.trim() && typeof p.title === 'string'), 'источник — страница снимка, автор и название есть'); eq(new Set(Object.values(L.PHOTOS).map(p => p.src)).size, files.size, 'один снимок — один файл'); }
  eq((fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter(f => !files.has('img/r/' + f)), [], 'лишних файлов фото нет'); ok([...files].every(f => fs.statSync(path.join(__dirname, '..', f)).size < 130e3), 'каждое фото легче 130 КБ');
  ok(Object.entries(L.COVERS).every(([c, id]) => (cats.includes(c) || c === 'prep') && L.PHOTOS[id]), 'обложки разделов — рецепты с фото'); }
Object.entries(L.PHOTOS).forEach(([id, p]) => ok(p.f && p.by && /^https:/.test(p.src) && p.lic && fs.existsSync(path.join(__dirname, '..', p.f)) && (known.includes(id) || L.DISHES.some(d => d.id === id)), id + ': фото'));
// 5. Модель: единый поиск по ID, своя версия, старые рецепты не изменились
{ const ALL = BASE.concat(LIB), s = { dishes: [], recMeta: {} }, x = RC.find(ALL, s, 'lb_dal_rice');
  ok(x.src === 'lib' && x.cat === 'bowl' && x.steps.length === 4 && x.serv === 1 && x.cookedG === null, 'рецепт библиотеки в единой модели'); eq(RC.find(ALL, s, 'r:lb_dal_rice').id, 'lb_dal_rice', 'ссылка r:');
  const v = RC.makeVersion(x, 'dv', id => id, x.steps.join('\n')); s.dishes.push(v.dish); s.recMeta.dv = v.meta; eq(RC.versionsOf(s, 'lb_dal_rice').length, 1, 'своя версия помнит исходный рецепт');
  eq(RC.macros(RC.find(ALL, s, 'my:dv'), prod), RC.macros(x, prod), 'КБЖУ своей версии то же'); ok(RC.fromBase(BASE[0]).steps === null && RC.fromBase(BASE[0]).src === 'base', 'рецепты базы — как раньше'); }
// 6. Метки и фильтры
{ const o = { prod, ident: id => id, meat: L.MEAT, fish: L.FISH, known: id => !!prod(id) };
  const rows = BASE.concat(LIB).map(d => { const rec = RC.fromBase(d); rec.cat = rec.cat || L.CAT_OF[d.id]; return { rec, mac: RC.macros(rec, prod), tags: RC.tagsOf(rec, o), text: low(d.name + ' ' + d.items.map(([id]) => prod(id).name).join(' ')), home: d.id === 'z1', fav: d.id === 'z2' } });
  const F = q => RC.filter(rows, q), idsOf = q => F(q).map(x => x.rec.id);
  eq(F({}).length, rows.length, 'без условий — всё, в том же порядке'); eq(L.CATS.reduce((t, [c]) => t + F({ cat: c }).length, 0), rows.length, 'разделы вместе дают весь каталог');
  ok(L.CATS.every(([c]) => F({ cat: c }).length > 0), 'пустых разделов нет'); ok(idsOf({ q: 'чечевиц тыкв' }).includes('lb_pumpkin_lentil_soup'), 'поиск по нескольким словам и продуктам'); eq(idsOf({ q: 'такогонет' }), [], 'ничего не нашлось');
  const nm = idsOf({ tags: ['nomeat'] }); ok(nm.includes('lb_dal_rice') && !nm.includes('lb_fish_soup') && !nm.includes('lb_cauli_cheese_bake') && !nm.includes('u21'), 'без мяса и рыбы: ветчина и пельмени не проходят');
  ok(F({ maxT: 15, minP: 30, maxK: 500 }).every(x => x.rec.t <= 15 && x.mac[1] >= 30 && x.mac[0] <= 500) && F({ maxT: 15 }).length > 10, 'время, белок, калории');
  ok(F({ m: 'm' }).every(x => 'ld'.includes(x.rec.m)) && F({ m: 'b' }).every(x => x.rec.m === 'b'), 'приём'); eq([idsOf({ home: true }), idsOf({ fav: true }), idsOf({ own: true })], [['z1'], ['z2'], []], 'дома, избранное, мои');
  ok(F({ maxF: 10, maxC: 40 }).length > 0 && F({ maxF: 10, maxC: 40 }).every(x => x.mac[2] <= 10 && x.mac[3] <= 40), 'жиры и углеводы'); eq(F({ prep: true }).length, 77, 'Meal prep');
  rows.forEach((x, i) => { x.miss = i % 4 === 3 ? null : i % 4 }); ok(F({ missMax: 1 }).every(x => x.miss !== null && x.miss <= 1) && F({ missMax: 1 }).length === Math.ceil(rows.length / 4) + Math.ceil((rows.length - 1) / 4), 'не хватает до N; неизвестное не проходит');
  ok(!RC.tagsOf({ t: 30, bulk: 0, items: [['мой', 100]] }, o).includes('nomeat'), 'неизвестный продукт — метки «без мяса» нет'); }
console.log(`OK: библиотека, ${n} проверок, новых рецептов ${L.DISHES.length}`);
