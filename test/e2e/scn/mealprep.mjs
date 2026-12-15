// Этап 4 — Meal Prep: сессия готовки на выбранный день с несколькими блюдами, единый резерв (без двойного),
// «Готовлю» с фактическими граммами (использовано / из запасов / извне), контейнер по фактическому составу,
// частичное употребление, выброс, отмена, повторы, перезапуск, синхронизация, морозилка, копия и восстановление.
import fs from 'node:fs'; import { createRequire } from 'node:module'; import { CLOUD } from '../mockcloud.mjs';
const require = createRequire(import.meta.url);
const { build } = require('../../fixtures/legacy-recipes.js');
export default async a => {
  await a.send('Page.enable'); await a.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOUD });
  const SEED = JSON.parse(fs.readFileSync(process.env.SEED, 'utf8')), RAW = JSON.stringify(build(SEED));
  const ACT = (act, data = {}) => a.ev(`(()=>{const b=document.createElement("button"); b.dataset.act=${JSON.stringify(act)}; Object.assign(b.dataset,${JSON.stringify(data)}); document.body.appendChild(b); b.click(); b.remove()})()`);
  const J = async e => JSON.parse(await a.ev(`JSON.stringify(${e})`));
  const stockG = 'Object.fromEntries(Object.entries(ST().items).map(([k,v])=>[k,v.g]))';
  await a.go(); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await a.go();
  const today = await a.ev('isoToday()'), d1 = await a.ev('isoAdd(isoToday(),1)'), d2 = await a.ev('isoAdd(isoToday(),2)');

  // ===== 1. Срок хранения — по составу конкретного рецепта, а не одно правило на всё
  const keeps = await J(`(()=>{const k=d=>{const x=sesDishOf(d,3); return [d.id,prepKeep(x).days,prepKeep(x).why]};
    const rice=DISHDB.find(d=>d.prep&&d.items.some(([c])=>/рис(?![а-яё])/i.test(ruOf(srcOf(c)))));
    const fish=DISHDB.find(d=>d.prep&&d.items.some(([c])=>/лосос|тунец|треск/i.test(ruOf(srcOf(c))))&&!d.items.some(([c])=>/рис(?![а-яё])/i.test(ruOf(srcOf(c)))));
    const meat=DISHDB.find(d=>d.prep&&d.items.every(([c])=>!/рис(?![а-яё])|рыб|лосос|тунец|треск|кревет|фарш|яйц|творог|кварк|сливк|сметан|йогурт|молок|соус/i.test(ruOf(srcOf(c))+" "+d.name)));
    return [k(rice),k(fish),k(meat)]})()`);
  a.ok(keeps[0][1] === 1 && /рис/.test(keeps[0][2]) && keeps[1][1] === 2 && keeps[2][1] === 3, 'срок по составу рецепта: с рисом — 1 день, с рыбой — 2, остальное — 3 ' + JSON.stringify(keeps));

  // ===== 2. Сессия на завтра: два блюда
  const [dA, dB] = [keeps[2][0], keeps[1][0]];
  await a.ev(`(()=>{const d=DISHDB.find(x=>x.id==="${dA}"); d.items.forEach(([cid,g])=>{const pid=ownId(cid)||ensureProd(cid); stTakeP(pid,stG(pid),"Правка"); stPut(pid,g*3+40,"Покупка",isoAdd(isoToday(),6))}); commit(false)})()`);
  const N0 = await J('needAhead(7)'), F0 = await J(stockG), S0 = await J('shopNeed()');
  await a.ev('(()=>{mode="food";tab="stock";stView="home";render()})()');
  a.ok(/Запланировать готовку/.test(await a.ev('document.body.innerText')), 'на «Дома» — «Запланировать готовку»');
  await a.click('[data-act=ses_new]'); await a.sleep(50);
  const sid = await a.ev('PRP().ses.slice(-1)[0].id');
  await a.ev(`(()=>{const e=document.getElementById("spQ"); e.value=${JSON.stringify(await a.ev(`dishById("${dA}").name.slice(0,12)`))}; e.dispatchEvent(new Event("input",{bubbles:true}))})()`);
  a.ok(await a.ev(`!!document.querySelector('[data-act=ses_add][data-d="${dA}"]')`), 'поиск блюда в выборе');
  await a.click(`[data-act=ses_add][data-d="${dA}"]`); await ACT('ses_add', { id: sid, d: dB }); await a.sleep(50);
  await a.ev(`sheetSes("${sid}")`); await a.sleep(30);
  await a.click(`[data-act=ses_date][data-v="${d1}"]`);
  const ses = await J(`sesById("${sid}")`);
  a.ok(ses.date === d1 && ses.dishes.length === 2 && ses.dishes.every(d => d.n === 3 && !d.done && d.items.every(x => x[1])), 'сессия: завтра, два блюда по 3 порции, продукты определены');
  await a.ev(`sheetSes("${sid}")`); await a.shot('session', true);

  // ===== 3. Единый резерв: ингредиенты готовки — в резерве и в покупках, приёмы будущих порций — нет (без двойного)
  const chk = await J(`(()=>{const vt=prepVirt(), skip={}, ses=sesNeed(sesById("${sid}")); let slots=0;
    Object.entries(vt).forEach(([iso,o])=>Object.keys(o).forEach(k=>{slots++; const s=S.slots.find(x=>x.key===k); const v=mealOnDate(s,iso); if(iso===isoToday()&&S.eaten.done.includes(k)) return; (v&&!v.ready?v.items:[]).forEach(it=>skip[it.pid]=(skip[it.pid]||0)+num(it.g))}));
    return {slots,skip,ses,N1:needAhead(7)}})()`);
  a.ok(chk.slots === 6, `6 будущих порций заняли 6 обедов и ужинов (${chk.slots})`);
  const ids = [...new Set([...Object.keys(N0), ...Object.keys(chk.N1), ...Object.keys(chk.ses)])];
  const bad = ids.filter(id => Math.abs((chk.N1[id] || 0) - ((N0[id] || 0) - (chk.skip[id] || 0) + (chk.ses[id] || 0))) > 0.5);
  a.ok(!bad.length, 'резерв = меню − приёмы, которые займут порции, + ингредиенты готовки ' + JSON.stringify(bad.slice(0, 5)));
  const S1 = await J('shopNeed()'), sp = Object.keys(chk.ses)[0];
  a.ok(Object.keys(chk.ses).every(id => (S1[id] || 0) >= chk.ses[id] - 0.5 || (S0[id] || 0) - (chk.skip[id] || 0) + chk.ses[id] - (S1[id] || 0) < 0.5), 'ингредиенты готовки — в списке покупок');
  const gen = await J(`(()=>{const out={}; Object.keys(${JSON.stringify(chk.ses)}).forEach(id=>out[id]=[stFree(id),stG(id)]); return out})()`);
  a.ok(Object.entries(gen).every(([id, [f, g]]) => f <= Math.max(0, g - chk.ses[id]) + 0.1), '«Что приготовить» не считает отложенное под готовку свободным');
  await a.ev('(()=>{mode="food";tab="stock";stView="home";render()})()');
  a.ok(/Готовка/.test(await a.ev('document.body.innerText')) && await a.ev(`!!document.querySelector('[data-act=ses_open][data-id="${sid}"]')`), 'сессия видна на «Дома»');

  // ===== 4. «Готовлю»: положил больше, чем было, — из запасов сколько есть, остальное извне; вес и порции
  const main = await a.ev(`sesById("${sid}").dishes[0].items.map(x=>prepPid(x)).sort((x,y)=>stG(y)-stG(x))[0]`);
  await a.ev(`(()=>{stTakeP("${main}",stG("${main}"),"Правка"); stPut("${main}",200,"Покупка",isoAdd(isoToday(),4)); commit(false)})()`);
  const keyA = await a.ev(`sesById("${sid}").dishes[0].key`);
  await a.ev(`sheetSes("${sid}")`); await a.click(`[data-act=ses_cook][data-k="${keyA}"]`); await a.sleep(50);
  const ri = await a.ev(`ctx.ck.rows.findIndex(x=>x.pid==="${main}")`);
  await a.ev(`(()=>{const q=(k)=>document.querySelector('[data-ck="'+k+'"][data-i="${ri}"]'); q("use").value="300"; q("use").dispatchEvent(new Event("input",{bubbles:true}));
    document.getElementById("ckN").value="3"; document.getElementById("ckW").value="960"; document.getElementById("ckW").dispatchEvent(new Event("input",{bubbles:true}))})()`);
  a.ok(/из запасов 200 г · извне 100 г/.test(await a.ev(`document.getElementById("ckH${ri}").textContent`)), 'в форме видно: из запасов 200 г, извне 100 г');
  await a.shot('cookform', true);
  const before = await J(stockG), log0 = await a.ev('ST().log.length'), form = await J('ckRead()');
  const saved = await a.ev('JSON.stringify(ctx.ck)'), rd0 = await a.ev('RD().length');
  await a.click('[data-act=ck_ok]'); await a.sleep(50);
  const box = await J('RD().slice(-1)[0]'), cook = await J(`ST().log.filter(e=>e.op===${JSON.stringify(box.op)})`);
  const mrow = box.src.find(x => x[0] === main);
  a.ok(mrow && mrow[1] === 300 && mrow[2] === 200 && mrow[3] === 100, 'контейнер хранит: использовано 300, из запасов 200, извне 100');
  a.ok(await a.ev(`stG("${main}")`) === 0 && cook.find(e => e.pid === main).d === -200 && cook.find(e => e.pid === main).use === 300 && cook.find(e => e.pid === main).ext === 100, 'списано ровно 200 г; запись журнала показывает и использованное, и извне');
  const wantMac = await J(`(()=>{const m=sumItems(${JSON.stringify(form.rows.filter(x => x.use > 0).map(x => ({ pid: x.pid, g: x.use })))}); return m.map(v=>Math.round(v/3*10)/10)})()`);
  a.ok(box.mac.every((v, i) => Math.abs(v - wantMac[i]) <= 0.2) && box.n === 3 && box.n0 === 3 && box.w === 320, `КБЖУ порции — по фактически положенному (с внешними 100 г), вес порции 320 г: ${JSON.stringify(box.mac)}`);
  a.ok(box.items.find(x => x[0] === main)[1] === 100, 'состав порции: 300 г / 3');
  a.ok(cook.every(e => e.k === 'cook' && e.rd === box.id && e.ses === sid), 'записи «Приготовил» связаны с контейнером и сессией');
  a.ok(cook.every(e => form.rows.some(x => x.pid === e.pid && Math.abs(-e.d - x.stock) < 0.11)), 'из запасов списано столько, сколько указано, по каждому продукту');
  a.ok(await a.ev(`!!sesById("${sid}").dishes[0].done&&sesById("${sid}").dishes[0].done.rd===${JSON.stringify(box.id)}`), 'блюдо сессии отмечено приготовленным');
  a.ok(await a.ev('!!document.querySelector("#sheet")&&/320 г/.test(document.querySelector("#sheet").innerText)&&/извне/.test(document.querySelector("#sheet").innerText)'), 'после «Готово» открылся контейнер: вес порции и что было извне');
  await a.shot('container', true);
  // резерв снят: этого блюда больше нет в резерве, его порции — настоящий контейнер
  const after = await J(stockG);
  a.ok(Object.keys(before).every(id => Math.abs((before[id] - after[id]) - (form.rows.filter(x => x.pid === id).reduce((s, x) => s + x.stock, 0))) < 0.11), 'запасы уменьшились ровно на «из запасов»');
  a.ok(await a.ev(`prepOpen().length===1&&prepOpen()[0].d.dish==="${dB}"`), 'в резерве осталась только неприготовленная часть сессии');

  // ===== 5. Повторы: второе нажатие, та же форма ещё раз, перезапуск, синхронизация
  await a.ev(`(()=>{ctx={ck:${saved}}; ckDone(); ctx={ck:${saved}}; ckDone()})()`);
  a.ok(await a.ev('ST().log.length') === log0 + cook.length && await a.ev('RD().length') === rd0 + 1 && JSON.stringify(await J(stockG)) === JSON.stringify(after), 'повторное «Готово» по той же форме ничего не списывает и не создаёт');
  await ACT('ses_cook', { id: sid, k: keyA });
  a.ok(await a.ev('!ctx.ck'), 'приготовленное блюдо нельзя открыть на повторное приготовление');
  await a.ev('localStorage.setItem("mock_on","1")'); await a.go(); await a.sleep(500); await a.ev('arcSync()'); await a.go(); await a.sleep(400); await a.ev('arcSync()');
  a.ok(JSON.stringify(await J(stockG)) === JSON.stringify(after) && await a.ev('RD().length') === rd0 + 1 && await a.ev(`ST().log.filter(e=>e.op===${JSON.stringify(box.op)}).length`) === cook.length, 'перезапуски и синхронизация: ни двойного списания, ни лишних записей');

  // ===== 6. Употребление: «Съел» уменьшает порции контейнера, сырьё повторно не списывается
  const g6 = await J(stockG), l6 = await a.ev('ST().log.length');
  await ACT('rd_eat', { id: box.id, k: '' }); await ACT('rd_minus', { id: box.id });
  a.ok(await a.ev(`rdById(${JSON.stringify(box.id)}).n`) === 1 && JSON.stringify(await J(stockG)) === JSON.stringify(g6) && await a.ev('ST().log.length') === l6, 'съел одну, выбросил одну: осталась 1 порция, сырьё не тронуто');
  a.ok(await a.ev(`(S.extras[dateKey]||[]).some(x=>x.ready===${JSON.stringify(box.id)}&&Math.abs(x.kcal-${box.mac[0]})<0.5)`), 'съеденная порция — в дневнике с КБЖУ контейнера');

  // ===== 7. Отмена: вернётся 1/3 взятого из запасов; извне и съеденное — нет
  await a.ev(`sheetRd(${JSON.stringify(box.id)})`); await a.click('[data-act=rd_uncook_ask]'); await a.click('[data-act=rd_uncook]');
  const back = await J(`ST().log.filter(e=>e.op===${JSON.stringify(box.op)}&&e.k==="undo")`), g7 = await J(stockG);
  a.ok(back.length === cook.length && Math.abs(g7[main] - 200 / 3) < 0.2, `возвращено 1/3 взятого из запасов: ${g7[main]} г из 200 (внешние 100 г не возвращаются)`);
  a.ok(await a.ev(`rdUncook(${JSON.stringify(Object.assign({}, box, { n: 1 }))})`) === 0, 'повторная отмена невозможна');

  // ===== 8. Быстрая кнопка в карточке блюда — через ту же форму
  const dQ = await a.ev(`DISHDB.find(d=>d.prep&&d.id!=="${dA}"&&d.id!=="${dB}"&&d.items.length>=3).id`);
  await a.ev(`(()=>{dishById("${dQ}").items.forEach(([cid,g])=>stPut(ownId(cid)||ensureProd(cid),g*2+20,"Покупка")); commit(false)})()`);
  const g8 = await J(stockG), r8 = await a.ev('RD().length');
  await a.ev(`(()=>{prepN=2; sheetPrep(dishById("${dQ}"))})()`); await a.click('[data-act=prep_cooked]'); await a.sleep(50);
  a.ok(await a.ev('!!ctx.ck&&!!document.getElementById("ckN")') && await a.ev('RD().length') === r8 && JSON.stringify(await J(stockG)) === JSON.stringify(g8), 'быстрая кнопка открывает форму и ничего не списывает до подтверждения');
  await a.click('[data-act=ck_ok]'); await a.sleep(50);
  const q = await J('RD().slice(-1)[0]');
  a.ok(q.dish === dQ && q.n === 2 && await a.ev(`PRP().ses.some(s=>s.quick&&s.dishes.some(d=>d.done&&d.done.rd===${JSON.stringify(q.id)}))`), 'после подтверждения — контейнер на 2 порции, приготовление записано');
  a.ok(await a.ev(`ST().log.filter(e=>e.op===${JSON.stringify(q.op)}).every(e=>e.use>0&&e.ext===0)`) && !q.src.some(x => x[3] > 0), 'всё было дома — извне ничего');

  // ===== 9. Срок: изменённый пользователем запоминается для блюда; морозилка вручную, разморозка с датой
  const dK = keeps[0][0];
  await a.ev(`(()=>{const d=DISHDB.find(x=>x.id==="${dK}"); d.items.forEach(([cid,g])=>{stPut(ownId(cid)||ensureProd(cid),g*2+20,"Покупка")}); prepN=2; sheetPrep(d); commit(false)})()`);
  await a.click('[data-act=prep_cooked]'); await a.sleep(30);
  a.ok(await a.ev('document.getElementById("ckK").value') === '1', 'блюдо с рисом: по умолчанию 1 день');
  await a.ev('document.getElementById("ckK").value="2"'); await a.click('[data-act=ck_ok]'); await a.sleep(30);
  const k1 = await J('RD().slice(-1)[0]');
  a.ok(k1.exp === d2 && k1.keep === 2, 'пользователь поставил 2 дня — срок контейнера 2 дня');
  a.ok(await a.ev(`prepKeep(sesDishOf(dishById("${dK}"),2)).days`) === 2, 'для этого блюда в следующий раз предложится 2');
  await a.ev(`sheetRd(${JSON.stringify(k1.id)})`); await a.click('[data-act=rd_frz]');
  const fz = await J(`rdById(${JSON.stringify(k1.id)})`);
  a.ok(fz.frz === today && fz.exp === await a.ev('isoAdd(isoToday(),30)') && fz.fexp === d2, 'в морозилку: дата заморозки, срок 30 дней, прежний срок сохранён');
  await a.ev('render()');
  a.ok(await a.ev(`!Object.values(rdAlloc()).some(o=>Object.values(o).includes(${JSON.stringify(k1.id)}))`), 'замороженные порции не встают в меню');
  await a.ev(`sheetRd(${JSON.stringify(k1.id)})`); await a.click('[data-act=rd_thaw]');
  const th = await J(`rdById(${JSON.stringify(k1.id)})`);
  a.ok(th.thaw === today && th.exp === d1 && /Разморожено/.test(await a.ev('document.querySelector("#sheet").innerText')) && !await a.ev('!!document.querySelector("[data-act=rd_frz]")'), 'разморозил: дата разморозки, съесть за сутки, повторно заморозить нельзя');
  await a.ev(`sheetRd(${JSON.stringify(k1.id)})`); await a.shot('thawed', true);

  // ===== 10. Резервная копия и восстановление: сессии, контейнеры и связи на месте
  const snap = await a.ev('JSON.stringify({prep:S.prep,ready:ST().ready,stock:'+stockG+'})'), exp = await a.ev('exportText("all")');
  await a.ev('localStorage.clear()'); await a.go();
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(exp)}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  a.ok(await a.ev('JSON.stringify({prep:S.prep,ready:ST().ready,stock:'+stockG+'})') === snap, 'восстановление из копии: сессии, контейнеры, запасы — как были');
  a.ok(await a.ev(`rdUncook(${JSON.stringify(Object.assign({}, box, { n: 1 }))})`) === 0 && await a.ev(`!!sesDish(sesById("${sid}"),"${keyA}").done`), 'после восстановления повтор отмены и приготовления по-прежнему невозможен');
  // вторая половина сессии готовится как обычно
  const keyB = await a.ev(`sesById("${sid}").dishes[1].key`);
  await ACT('ses_cook', { id: sid, k: keyB }); await a.click('[data-act=ck_ok]'); await a.sleep(30);
  a.ok(await a.ev(`!!sesDish(sesById("${sid}"),"${keyB}").done&&prepOpen().length===0`), 'второе блюдо сессии приготовлено, в резерве готовки ничего не осталось');
  a.ok(await a.ev('Object.values(ST().items).every(it=>STOCK.check(it).length===0)'), 'все остатки сходятся с партиями');
};
