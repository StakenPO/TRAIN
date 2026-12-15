// Совместимость плана недели (этап 6.2) со сборкой этапа 6.1 (85c8c01, кэш v58): она не знает S.wplan и меток плана.
// План принят → прежняя версия открывает, сохраняет, готовит и ест → новая снова: данные целы, резерв и порции сходятся.
import fs from 'node:fs'; import { createRequire } from 'node:module';
const { build } = createRequire(import.meta.url)('../../fixtures/legacy-recipes.js');
export default async a => {
  if (!process.env.ALT_ROOT) throw new Error('нужна прежняя сборка: запускайте через run.mjs');
  const RAW = JSON.stringify(build(JSON.parse(fs.readFileSync(process.env.SEED, 'utf8'))));
  const ACT = (act, data = {}) => a.ev(`(()=>{const b=document.createElement("button"); b.dataset.act=${JSON.stringify(act)}; Object.assign(b.dataset,${JSON.stringify(data)}); document.body.appendChild(b); b.click(); b.remove()})()`);
  const J = async e => JSON.parse(await a.ev(`JSON.stringify(${e})`));
  const GOT = 'wpOwn().every(({d})=>d.got.length<=d.n&&wpCells().filter(c=>c.m.bind&&c.m.bind.key===d.key&&!c.m.short).length===d.got.length)';
  const HELD = 'RD().every(b=>(wpHeld()["rd|"+b.id]||0)<=Math.floor(b.n+1e-9))';
  await a.go(); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await a.go();
  const old = await J('[S.dayMenus,S.mplan,S.mtpl,S.slots,S.dishes,S.stock.items]'); await a.ev('window.D=wpDraft({})'); a.ok((await J('wpAccept(D)')).ok, 'план принят на прежних данных');
  a.ok(JSON.stringify(await J('[S.mplan,S.mtpl,S.slots,S.dishes,S.stock.items]')) === JSON.stringify(old.slice(1)), 'прежний план из запасов, шаблоны, рацион, блюда и запасы не изменены');
  const s0 = await J('[S.wplan,S.prep]');

  // прежняя версия только открывает данные: ничего не теряется
  await a.go('alt/'); a.ok(await a.ev('typeof wpDraft==="undefined"&&typeof LIBRARY!=="undefined"&&migFail.length===0'), 'прежняя версия v58 открыла данные без ошибок');
  for (const [m, t] of [['today', 'today'], ['food', 'day'], ['food', 'dishes'], ['food', 'stock'], ['food', 'shop']]) await a.ev(`(()=>{mode="${m}";tab="${t}";render()})()`);
  await a.go(); a.ok(JSON.stringify(await J('[S.wplan,S.prep]')) === JSON.stringify(s0), 'после просмотра в v58 план прежний');

  // прежняя версия сохраняет, готовит и отмечает съеденное
  await a.go('alt/'); const d0 = await J('(()=>{const s=PRP().ses.find(s=>s.date===isoToday())||PRP().ses[0]; return {sid:s.id,key:s.dishes[0].key,n:s.dishes[0].n}})()');
  await a.ev('(()=>{stPut("chicken",300,"Покупка"); commit(false)})()'); await ACT('ses_cook', { id: d0.sid, k: d0.key }); await a.click('[data-act=ck_ok]'); await a.ev('closeSheet()'); await ACT('eat', { k: 'breakfast' }); await a.sleep(200);
  const g0 = await J('[S.stock.items,S.stock.ready.map(b=>[b.id,b.n]),S.eaten.done]');
  await a.go(); await a.ev('commit(false)');
  a.ok(JSON.stringify(await J('[S.stock.items,S.stock.ready.map(b=>[b.id,b.n]),S.eaten.done]')) === JSON.stringify(g0), 'снова новая версия: запасы, контейнеры и съеденное из v58 на месте, повторного списания нет');
  a.ok(await a.ev(GOT) && await a.ev(HELD), 'порции, готовки и контейнеры сходятся');
  a.ok(await a.ev(`!!sesDish(sesById("${d0.sid}"),"${d0.key}").done`), 'приготовленное в v58 остаётся приготовленным');
  a.log('дней осталось в плане', await a.ev('wkIsos().filter(wpDay).length'));
  await a.ev('wpCancel()'); a.ok(await a.ev('!S.wplan&&!wpOwn().length'), 'план отменяется'); a.ok(await a.ev('wkIsos().every(i=>!DM(i)||!DM(i).plan||i===isoToday())'), 'меток плана не осталось');
};
