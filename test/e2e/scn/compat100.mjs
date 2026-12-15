// Совместимость этапа 4 (Meal Prep) с v1.0.0 (коммит 11334b6, кэш v54). Прежняя сборка — по адресу /alt/, данные браузера общие.
// Новая версия готовит (сессия, контейнер с фактическим составом, морозилка) → перезапуск → v1.0.0 открывает и меняет данные
// своими действиями → новая версия снова: новые поля на месте, правки v1.0.0 учтены. Плюс резервные копии в обе стороны.
import fs from 'node:fs'; import { CLOUD } from '../mockcloud.mjs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = require('../../fixtures/legacy-recipes.js');
export default async a => {
  if (!process.env.ALT_ROOT) throw new Error('нужна прежняя сборка: запускайте через run.mjs');
  await a.send('Page.enable'); await a.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOUD });
  const SEED = JSON.parse(fs.readFileSync(process.env.SEED, 'utf8')), RAW = JSON.stringify(build(SEED));
  const NEW = '', OLD = 'alt/';
  const ACT = (act, data = {}) => a.ev(`(()=>{const b=document.createElement("button"); b.dataset.act=${JSON.stringify(act)}; Object.assign(b.dataset,${JSON.stringify(data)}); document.body.appendChild(b); b.click(); b.remove()})()`);
  const J = async e => JSON.parse(await a.ev(`JSON.stringify(${e})`));
  const health = async label => {
    a.ok(await a.ev('typeof PREP!=="undefined"&&SCHEMA===4&&migFail.length===0'), label + ': новая версия без ошибок');
    a.ok(await a.ev('Object.values(ROOT.accounts).every(x=>Object.values(x.state.stock.items).every(it=>STOCK.check(it).length===0))'), label + ': партии сходятся с остатком') };
  const fill = id => a.ev(`(()=>{const d=dishById("${id}"); d.items.forEach(([cid,g])=>stPut(ownId(cid)||ensureProd(cid),g*3+30,"Покупка",isoAdd(isoToday(),6))); commit(false)})()`);

  // 1. Новая версия: сессия на завтра (не приготовлена), приготовленное блюдо с «извне», контейнер в морозилке
  await a.go(NEW); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await a.go(NEW); await health('после обновления');
  const [dA, dB, dC] = await J('DISHDB.filter(d=>d.prep&&d.items.length>=3).slice(0,3).map(d=>d.id)');
  await fill(dA); await fill(dC);
  await a.click('body'); await a.ev('(()=>{mode="food";tab="stock";stView="home";render()})()'); await a.click('[data-act=ses_new]');
  const sid = await a.ev('PRP().ses.slice(-1)[0].id');
  await ACT('ses_add', { id: sid, d: dA }); await ACT('ses_add', { id: sid, d: dB });
  await ACT('ses_date', { id: sid, v: await a.ev('isoAdd(isoToday(),1)') });
  const kA = await a.ev(`sesById("${sid}").dishes[0].key`);
  await ACT('ses_cook', { id: sid, k: kA });
  await a.ev('(()=>{const e=document.querySelector(\'[data-ck="use"][data-i="0"]\'); e.value=String(num(e.value)+100); document.getElementById("ckW").value="1200"})()');
  await a.click('[data-act=ck_ok]'); await a.sleep(50);
  const A = await J('RD().slice(-1)[0]');
  await a.ev(`(()=>{prepN=2; sheetPrep(dishById("${dC}"))})()`); await a.click('[data-act=prep_cooked]'); await a.click('[data-act=ck_ok]'); await a.sleep(50);
  let C = await J('RD().slice(-1)[0]'); await ACT('rd_frz', { id: C.id }); C = await J(`rdById(${JSON.stringify(C.id)})`);
  a.ok(A.src.some(x => x[3] > 0 && x[1] === x[2] + x[3]) && A.w === 400 && A.ses === sid && A.op && A.n0 === 3, 'контейнер с фактическим составом (часть извне), вес порции, сессия; морозилка ' + C.frz);
  const prep0 = await a.ev('JSON.stringify(S.prep)'), boxes0 = await J('ST().ready');
  await a.go(NEW);
  a.ok(await a.ev('JSON.stringify(S.prep)') === prep0 && JSON.stringify(await J('ST().ready')) === JSON.stringify(boxes0), 'после перезапуска новой версии всё на месте');
  const saved = await a.ev('localStorage.getItem("ration_v2")');

  // 2. v1.0.0 открывает и меняет данные своими действиями
  await a.go(OLD);
  a.ok(await a.ev('typeof PREP==="undefined"&&typeof STOCK!=="undefined"&&SCHEMA===4'), 'прежняя версия v1.0.0');
  a.ok(await a.ev(`localStorage.getItem("ration_v2")===${JSON.stringify(saved)}`), 'v1.0.0 при открытии ничего не меняет в сохранённых данных');
  a.ok(await a.ev(`JSON.stringify(S.prep)===${JSON.stringify(prep0)}`), 'v1.0.0 видит данные готовки как есть (не знает о них, но не трогает)');
  const oldAlloc = await a.ev(`Object.values(rdAlloc()).some(o=>Object.values(o).includes(${JSON.stringify(C.id)}))`);
  a.log('ограничение: v1.0.0 ставит порции из морозилки в меню —', oldAlloc);
  // съел порцию из контейнера, выбросил порцию, приготовил по-старому, купил продукт
  await a.ev(`(()=>{mode="food";tab="stock";render()})()`); await ACT('rd_eat', { id: A.id, k: '' }); await ACT('rd_minus', { id: A.id });
  await fill(dB); await a.ev(`(()=>{prepN=2; sheetPrep(dishById("${dB}"))})()`); await a.click('[data-act=prep_cooked]'); await a.sleep(50);
  const O = await J('RD().slice(-1)[0]');
  a.ok(O.dish === dB && O.n === 2 && !O.src, 'v1.0.0 приготовила по-своему (сразу, по рецепту)');
  await a.ev('(()=>{stPut("chicken",300,"Покупка"); commit(false)})()'); await a.sleep(200);
  const oldA = await J(`rdById(${JSON.stringify(A.id)})`), oldStock = await J('Object.fromEntries(Object.entries(ST().items).map(([k,v])=>[k,v.g]))');
  a.ok(oldA.n === 1 && JSON.stringify([oldA.src, oldA.w, oldA.ses, oldA.op, oldA.n0, oldA.keep]) === JSON.stringify([A.src, A.w, A.ses, A.op, A.n0, A.keep]), 'v1.0.0 после своих правок сохранила новые поля контейнера');
  a.ok(await a.ev(`JSON.stringify(S.prep)===${JSON.stringify(prep0)}`) && await a.ev(`!!rdById(${JSON.stringify(C.id)})&&rdById(${JSON.stringify(C.id)}).frz===${JSON.stringify(C.frz || null)}`), 'v1.0.0 после своих правок сохранила сессии и отметку морозилки');
  const expOld = await a.ev('exportText()');

  // 3. Снова новая версия
  await a.go(NEW); await health('после правок в v1.0.0');
  a.ok(await a.ev(`JSON.stringify(S.prep)===${JSON.stringify(prep0)}`), 'сессии и выбор сроков на месте');
  const nA = await J(`rdById(${JSON.stringify(A.id)})`);
  a.ok(nA.n === 1 && JSON.stringify(nA.src) === JSON.stringify(A.src) && nA.w === A.w, 'контейнер: съеденное в v1.0.0 учтено, фактический состав на месте');
  a.ok(JSON.stringify(await J('Object.fromEntries(Object.entries(ST().items).map(([k,v])=>[k,v.g]))')) === JSON.stringify(oldStock), 'запасы — как оставила v1.0.0');
  a.ok(await a.ev(`!!rdById(${JSON.stringify(O.id)})&&rdUncookCheck(rdById(${JSON.stringify(O.id)})).ok`), 'контейнер, приготовленный в v1.0.0, новая версия может отменить');
  a.ok(await a.ev(`rdFrozen(rdById(${JSON.stringify(C.id)}))&&!Object.values(rdAlloc()).some(o=>Object.values(o).includes(${JSON.stringify(C.id)}))`), 'контейнер в морозилке снова не в меню');
  a.ok(await a.ev(`prepOpen().length===1&&prepOpen()[0].d.dish==="${dB}"&&needAhead(7)[prepPid(prepOpen()[0].d.items[0])]>0`), 'незавершённая готовка по-прежнему в резерве');
  // отмена в новой версии: возврат по оставшейся 1 порции из 3
  const g0 = await J('Object.fromEntries(Object.entries(ST().items).map(([k,v])=>[k,v.g]))'), E = await J(`ST().log.filter(e=>e.op===${JSON.stringify(A.op)}&&e.k==="cook")`);
  await a.ev(`(()=>{rdUncook(rdById(${JSON.stringify(A.id)})); commit(false)})()`);
  const g1 = await J('Object.fromEntries(Object.entries(ST().items).map(([k,v])=>[k,v.g]))');
  a.ok(E.length > 0 && E.every(e => Math.abs((g1[e.pid] - g0[e.pid]) - (-e.d / 3)) < 0.11 * E.length), 'отмена после v1.0.0: вернулась 1/3 взятого из запасов');

  // 4. Копии в обе стороны
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(expOld)}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  await health('копия из v1.0.0');
  a.ok(await a.ev(`JSON.stringify(S.prep)===${JSON.stringify(prep0)}`) && await a.ev(`rdById(${JSON.stringify(A.id)}).n===1&&!!rdById(${JSON.stringify(A.id)}).src`), 'копия из v1.0.0: готовка и контейнеры с составом на месте');
  const expNew = await a.ev('exportText()');
  await a.go(OLD);
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(expNew)}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  a.ok(await a.ev(`JSON.stringify(S.prep)===${JSON.stringify(prep0)}`), 'v1.0.0 принимает копию новой версии и сохраняет данные готовки');
  const back = await a.ev('exportText()');
  await a.go(NEW);
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(back)}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  a.ok(await a.ev(`JSON.stringify(S.prep)===${JSON.stringify(prep0)}&&!!rdById(${JSON.stringify(A.id)}).src`), 'новая → v1.0.0 → новая через копии: ничего не потерялось');
};
