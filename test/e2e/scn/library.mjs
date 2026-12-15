// Этап 5.1: рецепты библиотеки в приложении — находятся и работают везде, где рецепт выбирают сами (каталог, поиск, рацион, готовка,
// избранное, своя версия), но не попадают в автоматический подбор: меню, «Что приготовить», рацион из запасов.
import fs from 'node:fs'; import { createRequire } from 'node:module';
const { build } = createRequire(import.meta.url)('../../fixtures/legacy-recipes.js');
export default async a => {
  const RAW = JSON.stringify(build(JSON.parse(fs.readFileSync(process.env.SEED, 'utf8'))));
  const ACT = (act, data = {}) => a.ev(`(()=>{const b=document.createElement("button"); b.dataset.act=${JSON.stringify(act)}; Object.assign(b.dataset,${JSON.stringify(data)}); document.body.appendChild(b); b.click(); b.remove()})()`);
  const J = async e => JSON.parse(await a.ev(`JSON.stringify(${e})`)), lib = '/^(r:)?lb_/', ID = 'lb_turkey_beans';
  await a.go(); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await a.go();

  // 1. Одна база: прежние 193 рецепта как были, библиотека рядом
  const N = await J('[DISHDB.length,LIBRARY.DISHES.length,ALLDB.length,new Set(ALLDB.map(d=>d.id)).size,new Set(ALLDB.map(d=>d.name.toLowerCase())).size]');
  a.ok(N[0] === 193 && N[2] === N[0] + N[1] && N[3] === N[2] && N[4] === N[2], 'база 193 + библиотека, ID и названия не повторяются: ' + N);
  a.ok(await a.ev('JSON.stringify(ALLDB.slice(0,DISHDB.length))===JSON.stringify(DISHDB)'), 'прежние рецепты не изменились');
  a.ok(await a.ev('ALLDB.every(d=>LIBRARY.CATS.some(c=>c[0]===catOfRec(d.id)))'), 'у каждого рецепта есть раздел');
  a.ok(await a.ev('LIBRARY.DISHES.every(d=>d.it.every(([c])=>srcOf(c))&&recMac(dishById(d.id))[0]>0&&cookInfo({recipe:d.id,name:d.name}).steps.length>=2)'), 'состав, КБЖУ и шаги находятся у каждого');

  // 2. Автоподбор их не видит — даже когда дома есть всё для рецептов библиотеки
  await a.ev('(()=>{LIBRARY.DISHES.forEach(d=>d.it.forEach(([c,g])=>stPut(ownId(c)||ensureProd(c),g*5,"Покупка"))); commit(false)})()');
  a.ok(await a.ev(`!allDishes().some(d=>${lib}.test(d.id))&&!S.slots.some(s=>recipesFor(s.key).some(d=>${lib}.test(d.id)))`), 'подбор меню и замен — без библиотеки');
  a.ok(await a.ev(`genCands().length>50&&!genCands().some(c=>${lib}.test(c.key))&&!S.slots.some(s=>slotCands(s.key).some(c=>${lib}.test(c.id)))`), '«Что приготовить» и рацион из запасов — без библиотеки');
  a.ok(await a.ev(`!JSON.stringify(buildPlan(3,false)).includes("lb_")`), 'собранный план на 3 дня — без библиотеки');

  // 3. Каталог и поиск
  await a.ev('(()=>{mode="food";tab="dishes";dbMeal="all";dbQ="";LB=LB0();lbLim=999;render()})()');
  a.ok(await a.ev('document.querySelectorAll(\'.dcard:not([data-id^="my:"])[data-act=db_open]\').length===ALLDB.filter(dishOk).length'), 'в «Блюдах» — вся база и библиотека');
  await a.click(`[data-act=db_open][data-id="${ID}"]`); await a.sleep(150);
  a.ok(/Индейка с фасолью/.test(await a.ev('document.querySelector("#sheet").innerText')), 'карточка рецепта открывается'); await a.shot('card', false);
  await ACT('cook_db', { id: ID }); await a.sleep(100);
  a.ok(await a.ev(`document.querySelectorAll("#sheet ol.steps li").length===dishById("${ID}").steps.length`), '«Как готовить» — шаги рецепта'); await a.shot('steps', false);

  // 4. Рацион, избранное, своя версия
  const si = await a.ev('S.slots.findIndex(s=>s.key==="lunch")'); await ACT('db_put', { id: ID, s: String(si) });
  a.ok((await a.ev('JSON.stringify(S.slots)+JSON.stringify(S.dayMenus)')).includes(ID), 'рецепт ставится в рацион вручную');
  await ACT('prep_fav', { id: ID }); a.ok(await a.ev(`S.favRec.includes("${ID}")`), 'избранное'); await a.ev('closeSheet()');
  await ACT('rc_ver', { id: ID }); await a.sleep(100);
  a.ok(await a.ev(`(()=>{const v=RCP.versionsOf(S,"${ID}")[0]; return !!v&&v.steps.split("\\n").length===dishById("${ID}").steps.length&&Math.abs(sumItems(v.items)[0]-recMac(dishById("${ID}"))[0])<1})()`), 'своя версия: состав, шаги и КБЖУ исходного рецепта');
  await a.ev('(()=>{editDish=null;render()})()');

  // 5. Meal Prep: форма «Готовлю» → запасы, контейнер, отмена
  const it = await J(`dishById("${ID}").items.map(([c,g])=>[ownId(c),g])`), g0 = await J('Object.fromEntries(Object.entries(ST().items).map(([k,v])=>[k,v.g]))');
  await a.ev(`(()=>{prepN=3; sheetPrep(dishById("${ID}"))})()`); await a.click('[data-act=prep_cooked]'); await a.sleep(50); await a.click('[data-act=ck_ok]'); await a.sleep(100);
  const b = await J('RD().slice(-1)[0]'), g1 = await J('Object.fromEntries(Object.entries(ST().items).map(([k,v])=>[k,v.g]))'), m = await J(`recMac(dishById("${ID}"))`);
  a.ok(b.dish === ID && b.n === 3 && Math.abs(b.mac[0] - m[0]) < 3 && it.every(([p, g]) => Math.abs(g0[p] - g1[p] - g * 3) < 0.2), 'приготовлено 3 порции: списано сырьё, КБЖУ контейнера — как у рецепта');
  await a.ev(`(()=>{rdUncook(rdById("${b.id}")); commit(false)})()`);
  a.ok(JSON.stringify(await J('Object.fromEntries(Object.entries(ST().items).map(([k,v])=>[k,v.g]))')) === JSON.stringify(g0), 'отмена вернула всё');

  // 6. Перезапуск и резервная копия
  const ref = 'JSON.stringify([S.favRec,S.recMeta,S.dishes,S.slots,S.dayMenus,S.prep])', r0 = await a.ev(ref); await a.go(); a.ok(await a.ev(ref) === r0, 'после перезапуска всё на месте');
  const u0 = await J('RCP.unresolved(ALLDB,S).map(x=>x.id)'); a.ok(!u0.some(id => /lb_/.test(id)), 'все ссылки на библиотеку находят рецепт');
  const exp = await a.ev('exportText("all")'); await a.ev('localStorage.clear()'); await a.go();
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(exp)}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  a.ok(await a.ev(ref) === r0, 'копия и восстановление — без потерь');
};
