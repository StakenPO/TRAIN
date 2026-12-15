// Совместимость библиотеки рецептов (этап 5.1) со сборкой этапа 4 (190e800, кэш v55): она не знает рецептов lb_…
// Новая версия ссылается на них отовсюду → прежняя открывает и правит данные → новая снова: ссылки и данные на месте.
import fs from 'node:fs'; import { createRequire } from 'node:module';
const { build } = createRequire(import.meta.url)('../../fixtures/legacy-recipes.js');
export default async a => {
  if (!process.env.ALT_ROOT) throw new Error('нужна прежняя сборка: запускайте через run.mjs');
  const RAW = JSON.stringify(build(JSON.parse(fs.readFileSync(process.env.SEED, 'utf8')))), ID = 'lb_turkey_beans', ID2 = 'lb_dal_rice';
  const ACT = (act, data = {}) => a.ev(`(()=>{const b=document.createElement("button"); b.dataset.act=${JSON.stringify(act)}; Object.assign(b.dataset,${JSON.stringify(data)}); document.body.appendChild(b); b.click(); b.remove()})()`);
  const J = async e => JSON.parse(await a.ev(`JSON.stringify(${e})`));
  await a.go(); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await a.go();
  await ACT('db_put', { id: ID, s: String(await a.ev('S.slots.findIndex(s=>s.key==="lunch")')) }); await ACT('prep_fav', { id: ID }); await a.ev('closeSheet()');
  await ACT('rc_ver', { id: ID }); await a.ev('(()=>{editDish=null;render()})()');
  await ACT('ses_new'); const sid = await a.ev('PRP().ses.slice(-1)[0].id'); await ACT('ses_add', { id: sid, d: ID2 });
  await a.ev(`(()=>{prepN=2; sheetPrep(dishById("${ID}"))})()`); await a.click('[data-act=prep_cooked]'); await a.click('[data-act=ck_ok]'); await a.sleep(100);
  const box = await a.ev('RD().slice(-1)[0].id'), REF = `[S.favRec,S.recMeta,S.dishes,S.prep,rdById("${box}").dish,rdById("${box}").items,rdById("${box}").mac]`, r0 = JSON.stringify(await J(REF)), u0 = await J('RCP.unresolved(ALLDB,S)');

  await a.go('alt/');
  a.ok(await a.ev('typeof LIBRARY==="undefined"&&typeof PREP!=="undefined"&&migFail.length===0'), 'прежняя версия v55 открыла данные без ошибок');
  a.ok(JSON.stringify(await J(REF)) === r0, 'v55 видит избранное, свою версию, сессию и контейнер как есть');
  for (const [m, t] of [['today', 'today'], ['food', 'day'], ['food', 'dishes'], ['food', 'stock'], ['food', 'shop']]) await a.ev(`(()=>{mode="${m}";tab="${t}";render()})()`);
  await a.ev(`(()=>{mode="food";tab="stock";stView="home";render(); sheetSes("${sid}"); sheetRd("${box}"); closeSheet()})()`);
  await ACT('rd_eat', { id: box, k: '' }); await a.ev('(()=>{stPut("chicken",300,"Покупка"); commit(false)})()'); await a.sleep(200);
  a.ok(await a.ev(`rdById("${box}").n`) === 1, 'v55: порция съедена, все экраны открываются');

  await a.go();
  a.ok(JSON.stringify(await J(REF)) === r0 && await a.ev(`rdById("${box}").n`) === 1, 'снова новая версия: ссылки на месте, съеденное в v55 учтено');
  a.ok(!u0.some(x => /lb_/.test(x.id)) && JSON.stringify(await J('RCP.unresolved(ALLDB,S)')) === JSON.stringify(u0), 'ссылки на рецепты находятся, новых битых нет');
  a.ok(await a.ev(`prepOpen().length===1&&prepOpen()[0].d.dish==="${ID2}"`), 'сессия готовки с рецептом библиотеки продолжается');
};
