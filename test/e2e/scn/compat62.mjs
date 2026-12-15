// Совместимость этапа 6.3.1 со сборкой этапа 6.2 (a2a4c72, кэш v59): формат данных тот же, закрепления и пустые приёмы переживают обе стороны.
import fs from 'node:fs'; import { createRequire } from 'node:module'; import { INV } from './weekplan.mjs';
const { build } = createRequire(import.meta.url)('../../fixtures/legacy-recipes.js');
export default async a => {
  if (!process.env.ALT_ROOT) throw new Error('нужна прежняя сборка: запускайте через run.mjs');
  const RAW = JSON.stringify(build(JSON.parse(fs.readFileSync(process.env.SEED, 'utf8'))));
  const J = async e => JSON.parse(await a.ev(`JSON.stringify(${e})`)), inv = async w => { await a.ev(INV); const e = await J('__inv()'); a.ok(!e.length, w + ': ' + e.slice(0, 4).join('; ')) };
  const D = 'JSON.stringify([S.dayMenus,S.prep,S.wplan,S.stock])', views = async () => { for (const [m, t] of [['today', 'today'], ['food', 'day'], ['food', 'stock'], ['food', 'shop']]) await a.ev(`(()=>{mode="${m}";tab="${t}";render();commit(false)})()`) };
  // план составлен в прежней версии: одно блюдо закреплено, одно закреплённое осталось без порции
  await a.go('alt/'); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await a.go('alt/'); a.ok(await a.ev('typeof wpDraft==="function"&&typeof WEEK==="undefined"'), 'открыта прежняя версия v59');
  await a.ev('(()=>{wpAccept(wpDraft({})); const {s,d}=wpOwn().find(({d})=>d.got.length>1), [i,k]=d.got[d.got.length-1].split("|"); dmMeal(i,k).lock=true; const f=wpCells().find(c=>c.slot==="breakfast"&&c.iso>isoToday()); f.m.lock=true; window.K=[i,k,f.iso]; d.n=1; commit(false); saveLocal()})()');
  const [i, k, f] = await J('K'), LK = `JSON.stringify([dmMeal("${i}","${k}"),dmMeal("${f}","breakfast")].map(m=>[m.dish,m.name,m.k,!!m.lock,!!m.short]))`, d0 = await a.ev(D), l0 = await a.ev(LK); a.ok(JSON.parse(l0)[0][4] && JSON.parse(l0)[0][3], 'в v59 закреплённый приём пуст');
  await a.go(); await views(); a.ok(await a.ev(D) === d0, 'новая версия открывает план v59 без изменений данных'); await inv('после v59'); a.ok(await a.ev(`wpWeek().short.portions.some(x=>x.iso==="${i}"&&x.slot==="${k}"&&x.lock)`), 'пустой приём из v59 объяснён');
  await a.ev('window.P5=wpDraft({seed:5}); 0'); a.ok((await J('wpAccept(P5)')).error === 'hand' && await a.ev(LK) === l0, 'порций в готовке стало меньше: без подтверждения новый план не записан'); await a.ev('P5.lostOk=true'); a.ok((await J('wpAccept(P5)')).ok && await a.ev(LK) === l0, 'новый план поверх плана v59: закреплённое на месте'); await inv('новый план'); await a.ev('saveLocal()');
  // обратно: прежняя версия открывает, сохраняет, данные те же
  const d1 = await a.ev(D); await a.go('alt/'); await views(); a.ok(await a.ev('migFail.length===0') && await a.ev(D) === d1, 'v59 открывает и сохраняет данные новой версии без изменений'); await inv('в v59');
  await a.ev('(()=>{const bk=exportText("all"); localStorage.clear(); localStorage.setItem("__bk",bk)})()'); await a.go(); await a.ev('bkAsk(localStorage.getItem("__bk"))'); await a.ev('(()=>{const b=document.createElement("button"); b.dataset.act="bkok"; document.body.appendChild(b); b.click(); b.remove()})()'); await a.sleep(300); a.ok(await a.ev(LK) === l0, 'копия, сделанная в v59, восстанавливается с закреплёнными блюдами'); await inv('копия из v59');
};
