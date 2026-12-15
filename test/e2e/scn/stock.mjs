// Этап 3: партии запасов и журнал движений в приложении.
// Миграция старых данных, несколько партий, FEFO, частичный расход, повтор операции, отмены (обратными записями),
// отмена покупки после частичного расхода, порча просроченной партии, резерв под меню и его освобождение, повторный чек,
// перезапуск, экспорт и импорт, изоляция аккаунтов. Проверяется каждая запись журнала.
import fs from 'node:fs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = require('../../fixtures/legacy-recipes.js');
export default async a => {
  const SEED = JSON.parse(fs.readFileSync(process.env.SEED, 'utf8')), LEG = build(SEED), RAW = JSON.stringify(LEG);
  // нажать кнопку действия так же, как в интерфейсе (общий обработчик кликов)
  const ACT = (act, data = {}) => a.ev(`(()=>{const b=document.createElement("button"); b.dataset.act=${JSON.stringify(act)}; Object.assign(b.dataset,${JSON.stringify(data)}); document.body.appendChild(b); b.click(); b.remove()})()`);
  const lots = pid => a.ev(`JSON.stringify((ST().items["${pid}"]||{lots:[]}).lots.map(l=>[l.id,l.g,l.exp]))`);
  const LOG = 'ST().log', last = n => a.ev(`JSON.stringify(${LOG}.slice(-${n}))`).then(JSON.parse);
  const allOk = () => a.ev('Object.values(ROOT.accounts).every(x=>Object.values(x.state.stock.items).every(it=>STOCK.check(it).length===0))');

  // 1. Миграция: «Повар» со схемы 0, «Друг» со схемы 2. Остатки, сроки, даты и журнал — как были
  await a.go(); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await a.go();
  a.ok(await a.ev('migFail.length===0&&SCHEMA===4&&Object.values(ROOT.accounts).every(x=>x.state.schema===4)'), 'миграция до схемы 4 без ошибок: ' + await a.ev('JSON.stringify(migFail)'));
  const before = await a.ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(${JSON.stringify(RAW)}).accounts).map(([k,v])=>{const s=fix(v.state), st=ROOT.accounts[k].state; return [k,PRODUCTS.stockFacts(s,id=>PRODUCTS.canon(st,id))]})))`);
  const after = await a.ev('JSON.stringify(Object.fromEntries(Object.entries(ROOT.accounts).map(([k,v])=>[k,PRODUCTS.stockFacts(v.state)])))');
  a.ok(before === after, 'остатки, сроки, даты и журнал по каждому продукту как до миграции');
  a.ok(await allOk(), 'у каждого продукта партии сходятся с остатком и сроком');
  a.ok(await a.ev('(()=>{const it=ST().items.chicken; return it.lots.length===1&&it.lots[0].g===600&&it.lots[0].exp==="2026-12-18"&&it.lots[0].in==="2026-12-10"&&it.lots[0].id==="l_chicken"})()'), 'запас стал одной партией с прежними количеством, датой и сроком');
  a.ok(await a.ev('ST().items.c_oats.lots[0].g===500&&!ST().items.precoat01'), 'запас своего продукта перешёл к продукту справочника (этап 1) и стал партией');
  a.ok(await a.ev('Object.keys(localStorage).some(k=>k.startsWith("ration_v2_before_schema4_"))'), 'копия до обновления');
  const m1 = await a.ev('commit(false), JSON.stringify(ROOT.accounts)'); await a.go();
  a.ok(m1 === await a.ev('JSON.stringify(ROOT.accounts)'), 'перезапуск ничего не меняет');
  const friend0 = await a.ev('JSON.stringify(ROOT.accounts.afrd)');

  // подготовка: сегодня в обед только курица, никаких меню на дни, контейнеров и плана из запасов
  const T = await a.ev('isoToday()'), D = k => a.ev(`isoAdd(isoToday(),${k})`);
  const [d1, d5, dm1] = [await D(1), await D(5), await D(-1)];
  await a.ev(`(()=>{S.dayMenus={}; S.mplan=null; ST().ready=[]; S.eaten={date:dateKey,done:[]}; ST().used={};
    const sl=S.slots.find(s=>s.key==="lunch"); sl.variants[vIdx(sl,todayIdx)].items=[{pid:"chicken",g:250}];
    stTakeP("chicken",stG("chicken"),"Правка"); commit(false)})()`);
  const L0 = await a.ev(`${LOG}.length`), G0 = JSON.parse(await a.ev('JSON.stringify({chicken:stG("chicken"),tvorog:stG("tvorog"),tuna:stG("tuna"),egg:stG("egg")})'));

  // 2. Несколько партий одного продукта
  await a.ev(`(()=>{stPut("chicken",300,"Покупка","${d5}"); stPut("chicken",200,"Покупка","${d1}"); commit(false)})()`);
  const P2 = JSON.parse(await lots('chicken'));
  a.ok(P2.length === 2 && await a.ev(`stG("chicken")===500&&ST().items.chicken.exp==="${d1}"`), 'две партии: всего 500 г, ближайший срок — у второй');
  const buyE = await last(2);
  a.ok(buyE.every(e => e.id && e.k === 'buy' && e.lots.length === 1 && e.lots[0][1] === e.d) && buyE.map(e => e.d).join() === '300,200', 'журнал: две покупки, каждая со своей партией');

  // 3. «Съел»: расход по FEFO из двух партий, частичное использование
  const need = await a.ev('Math.round(mealFor(S.slots.find(s=>s.key==="lunch"),todayIdx).items.find(i=>i.pid==="chicken").g*10)/10');
  a.ok(need > 200 && need < 500, 'в обед ' + need + ' г курицы: больше одной партии, меньше двух');
  await ACT('eat', { k: 'lunch' });
  const eatE = (await last(1))[0], P3 = JSON.parse(await lots('chicken'));
  a.ok(eatE.k === 'eat' && eatE.d === -need && eatE.why === 'Съел: ' + await a.ev('S.slots.find(s=>s.key==="lunch").name'), 'журнал: «Съел», −' + need + ' г');
  a.ok(eatE.lots.length === 2 && eatE.lots[0][0] === P2.find(l => l[2] === d1)[0] && eatE.lots[0][1] === -200 && eatE.lots[1][1] === Math.round((200 - need) * 10) / 10, 'сначала вся партия с ближайшим сроком, потом часть следующей');
  a.ok(P3.length === 1 && P3[0][2] === d5 && P3[0][1] === Math.round((500 - need) * 10) / 10, 'осталась часть партии с дальним сроком');
  // повторная обработка той же операции
  const s3 = await a.ev('JSON.stringify(S.stock)');
  await a.ev('(()=>{stockEatSlot("lunch"); stockEatSlot("lunch"); eatKey("lunch"); commit(false)})()'); await a.go();
  a.ok(await a.ev('JSON.stringify(S.stock)') === s3, 'повторная обработка «Съел» и перезапуск ничего не списывают повторно');
  // отмена «Съел»: обратная запись, продукт — в те же партии
  await ACT('eat', { k: 'lunch' });
  const unE = (await last(1))[0];
  a.ok(unE.k === 'undo' && unE.d === need && unE.rev === eatE.id && JSON.stringify(unE.lots) === JSON.stringify(eatE.lots.map(([l, g, e, i]) => [l, -g, e, i])), 'отмена: обратная запись со ссылкой на отменённую и теми же партиями');
  a.ok(await lots('chicken') === JSON.stringify(P2.slice().sort((x, y) => x[2] < y[2] ? -1 : 1)) || JSON.stringify(JSON.parse(await lots('chicken')).sort()) === JSON.stringify(P2.slice().sort()), 'партии вернулись с прежними ID и сроками');
  a.ok(await a.ev(`${LOG}.some(e=>e.id==="${eatE.id}")`), 'запись «Съел» осталась в журнале');
  // отмена через плашку «Отменить»: данные как были, журнал не теряет записей
  await a.ev('(()=>{mode="today";tab="today";render()})()');
  const s4 = await a.ev('JSON.stringify(ST().items)'), n4 = await a.ev(`${LOG}.length`);
  await ACT('eat', { k: 'lunch' }); await a.sleep(50);
  const eat2 = (await last(1))[0];
  a.ok(await a.ev('!!document.querySelector("#toast [data-act=undo]")'), 'плашка «Отменить»');
  await a.click('#toast [data-act=undo]');
  const after4 = await last(2);
  a.ok(await a.ev('JSON.stringify(ST().items)') === s4 && !(await a.ev('S.eaten.done.includes("lunch")')), 'после «Отменить» запасы как были');
  a.ok(await a.ev(`${LOG}.length`) === n4 + 2 && after4[0].id === eat2.id && after4[1].rev === eat2.id && after4[1].d === -eat2.d && after4[1].k === 'undo', 'журнал: «Съел» осталось, добавлена обратная запись');

  // 4. Отмена покупки после частичного расхода: съеденное не возвращается, другие партии не трогаются
  await a.ev(`(()=>{stTakeP("chicken",stG("chicken"),"Правка"); stPut("chicken",100,"Покупка","${d1}"); SH().bought={}; SH().lot={}; commit(false); mode="food"; tab="shop"; render()})()`);
  const old = JSON.parse(await lots('chicken'))[0];
  await ACT('sh_buy', { id: 'chicken' });
  const bE = (await last(1))[0], bought = await a.ev('num(SH().bought.chicken)'), bLot = await a.ev('SH().lot.chicken[0]');
  a.ok(bE.k === 'buy' && bE.d === bought && bought > 0 && bE.lots[0][0] === bLot && await a.ev(`SH().lot.chicken[1]==="${bE.id}"`), 'покупка в списке: новая партия ' + bought + ' г, связь с записью журнала');
  await ACT('eat', { k: 'lunch' });
  const e5 = (await last(1))[0];
  a.ok(e5.lots[0][0] === old[0] && e5.lots[0][1] === -100 && e5.lots[1][0] === bLot, 'съели: сначала старая партия (срок раньше), потом купленная');
  const usedFromNew = -e5.lots[1][1];
  await ACT('sh_buy', { id: 'chicken' });
  const ub = (await last(1))[0];
  a.ok(ub.why === 'Отмена покупки' && ub.k === 'undo' && ub.rev === bE.id && ub.d === -Math.round((bought - usedFromNew) * 10) / 10 && ub.lots[0][0] === bLot, 'отмена покупки забрала только остаток купленной партии: ' + ub.d);
  a.ok(await a.ev('stG("chicken")') === 0 && await a.ev(`${LOG}.some(e=>e.id==="${e5.id}")`), 'съеденное не восстановлено, запись «Съел» на месте');
  await ACT('sh_buy', { id: 'chicken' }); await ACT('sh_buy', { id: 'chicken' });
  a.ok(await a.ev('stG("chicken")') === 0, 'купил и сразу отменил — ноль');
  await ACT('eat', { k: 'lunch' }); // снять «Съел» — вернуть списанное в партии
  a.ok(await a.ev(`stG("chicken")===${Math.round((100 + usedFromNew) * 10) / 10}&&ST().items.chicken.lots.some(l=>l.id==="${old[0]}"&&l.exp==="${d1}")`), 'отмена «Съел» после отмены покупки: вернулось ровно съеденное, старая партия — со своим сроком');
  // «Купить всё» после отметки одного продукта — второй раз не покупает
  await a.ev('(()=>{SH().bought={}; SH().lot={}; commit(false)})()');
  await ACT('sh_buy', { id: 'chicken' }); const g1 = await a.ev('stG("chicken")');
  await ACT('sh_all'); a.ok(await a.ev('stG("chicken")') === g1, '«Купить всё» не покупает уже купленное повторно');

  // 5. Чек: повторная загрузка того же чека не кладёт продукты второй раз
  const RC = [{ pid: 'tuna', raw: 'Thunfisch Naturale', n: 2, g: 150, price: 3.58 }, { pid: 'egg', raw: 'Eier 10er', n: 1, g: 600, price: 2.99 }];
  const rcRun = async (again) => { await a.ev(`(()=>{sheetReceipt(); ctx.rc=${JSON.stringify(RC)}; rcShow(ctx.rc)})()`); await a.sleep(50); if (again) await ACT('rc_ok', { again: '1' }); else await a.click('[data-act=rc_ok]'); await a.sleep(50) };
  const t0 = await a.ev('stG("tuna")'), e0 = await a.ev('stG("egg")'), n5 = await a.ev(`${LOG}.length`);
  await rcRun(); a.ok(await a.ev('stG("tuna")') === t0 + 300 && await a.ev('stG("egg")') === e0 + 600 && await a.ev(`${LOG}.length`) === n5 + 2, 'чек загружен: две партии, две записи');
  await rcRun();
  a.ok(await a.ev('stG("tuna")') === t0 + 300 && await a.ev(`${LOG}.length`) === n5 + 2 && /уже загружен/.test(await a.ev('document.getElementById("rcDup").innerText')), 'тот же чек второй раз — предупреждение, ничего не добавлено');
  await ACT('rc_ok', { again: '1' }); a.ok(await a.ev('stG("tuna")') === t0 + 600, 'подтвердили «другая покупка» — добавлено');
  await a.ev('closeSheet()');

  // 6. Порча просроченной партии через карточку продукта
  await a.ev(`(()=>{stTakeP("tvorog",stG("tvorog"),"Правка"); stPut("tvorog",250,"Покупка","${dm1}"); stPut("tvorog",400,"Покупка","${d5}"); commit(false); sheetStock("tvorog",false)})()`); await a.sleep(50);
  const tv = JSON.parse(await lots('tvorog')), bad = tv.find(l => l[2] === dm1);
  await a.shot('lots', true);
  a.ok(await a.ev('document.querySelectorAll(".lotrow").length') === 2 && await a.ev(`document.querySelector('[data-lot="${bad[0]}"]').classList.contains("danger")`), 'в карточке две партии, просроченная выделена');
  a.ok(/просрочен/.test(await a.ev('document.querySelector(".lotrow").innerText')), 'видно, что партия просрочена');
  await a.click(`[data-lot="${bad[0]}"]`); await a.sleep(50);
  const sp = (await last(1))[0];
  a.ok(sp.k === 'spoil' && sp.why === 'Порча' && sp.d === -250 && JSON.stringify(sp.lots) === JSON.stringify([[bad[0], -250]]), 'журнал: «Порча» −250 г именно этой партии');
  a.ok(await a.ev(`stG("tvorog")===400&&ST().items.tvorog.exp==="${d5}"&&ST().items.tvorog.lots.length===1`), 'вторая партия цела, ближайший срок пересчитан');
  // срок партии меняется в карточке и сохраняется
  await a.ev(`(()=>{stPut("tvorog",100,"Покупка","${d1}"); commit(false); sheetStock("tvorog",false)})()`); await a.sleep(50);
  const lid = JSON.parse(await lots('tvorog')).find(l => l[2] === d1)[0];
  await a.ev(`(()=>{document.querySelector('[data-lotexp="${lid}"]').value="${d5}"})()`); await a.click('[data-act=st_save]');
  a.ok(await a.ev(`ST().items.tvorog.lots.find(l=>l.id==="${lid}").exp==="${d5}"&&stG("tvorog")===500`), 'срок партии изменён в карточке, количество то же');
  // увеличение в карточке — новая партия со сроком из поля
  await a.ev('sheetStock("tvorog",false)'); await a.sleep(30);
  await a.ev(`(()=>{document.getElementById("stQ").value=inUnit(P("tvorog"),600); document.getElementById("stExp").value="${d1}"})()`); await a.click('[data-act=st_save]');
  a.ok(await a.ev(`stG("tvorog")===600&&ST().items.tvorog.lots.some(l=>l.g===100&&l.exp==="${d1}")&&ST().items.tvorog.exp==="${d1}"`), 'добавили в карточке — новая партия со своим сроком');

  // 7. Резерв под меню: ничего не списывает, покупки — только недостающее; смена плана освобождает
  await a.ev('(()=>{stTakeP("chicken",stG("chicken"),"Правка"); stPut("chicken",500,"Покупка"); SH().bought={}; SH().lot={}; S.eaten.done=[]; ST().used={}; commit(false)})()');
  const n7 = await a.ev(`${LOG}.length`), need7 = await a.ev('needAhead(7).chicken||0');
  const rs = JSON.parse(await a.ev('JSON.stringify(STOCK.reserve(stG("chicken"),needAhead(7).chicken||0))'));
  a.ok(need7 > 500 && rs.res === 500 && rs.free === 0 && rs.short === Math.round((need7 - 500) * 10) / 10, 'резерв: всё под меню, не хватает ' + rs.short);
  a.ok(await a.ev(`Math.abs(shopState("chicken",needAhead(7).chicken).left-${need7 - 500}-stMin("chicken"))<0.2`), 'в покупках — только недостающее (имеющееся и резерв не учтены дважды)');
  await a.ev('sheetStock("chicken",false)'); await a.sleep(30);
  a.ok(/Под меню на 7 дней: .+свободного нет/.test(await a.ev('document.querySelector(".sheet,#sheet")?.innerText||document.body.innerText')), 'в карточке видно резерв');
  await a.ev('closeSheet()');
  // поменяли обед — резерв уменьшился, запас тот же, журнал без записей
  await a.ev('(()=>{const sl=S.slots.find(s=>s.key==="lunch"); S.slots.find(s=>s.key==="lunch").variants.forEach(v=>v.items=v.items.filter(i=>i.pid!=="chicken").concat(v.items.some(i=>i.pid==="chicken")?[{pid:"tuna",g:150}]:[])); commit(false)})()');
  const need8 = await a.ev('needAhead(7).chicken||0'), rs8 = JSON.parse(await a.ev('JSON.stringify(STOCK.reserve(stG("chicken"),needAhead(7).chicken||0))'));
  a.ok(need8 < need7 && rs8.res === Math.min(500, need8) && rs8.free === Math.round((500 - rs8.res) * 10) / 10, `смена плана освободила резерв: нужно ${need8} вместо ${need7}, свободно ${rs8.free}`);
  a.ok(await a.ev('stG("chicken")') === 500 && await a.ev(`${LOG}.length`) === n7, 'планирование ничего не списало и не записало в журнал');
  await a.ev('(()=>{mode="food";tab="stock";stView="home";render()})()');
  await a.shot('home', true);
  a.ok(await a.ev('document.body.innerText.includes(P("chicken").name.split(" (")[0])&&/свободно|всё под меню/.test(document.body.innerText)'), 'список запасов показывает резерв');

  // 8. Журнал целиком: у каждой новой записи ID, вид, партии; сумма движений = изменение остатка
  const J = JSON.parse(await a.ev(`JSON.stringify(${LOG}.slice(${L0}))`));
  a.ok(J.every(e => e.id && e.k && Array.isArray(e.lots) && Math.abs(e.lots.reduce((s, l) => s + l[1], 0) - e.d) < 0.11), 'каждая запись: ID, вид операции, партии на всю величину');
  a.ok(new Set(J.map(e => e.id)).size === J.length, 'ID записей не повторяются');
  a.ok(J.filter(e => e.rev).every(e => J.some(x => x.id === e.rev)), 'каждая обратная запись ссылается на существующую');
  for (const pid of ['chicken', 'tvorog', 'tuna', 'egg']) { const s0 = G0[pid], sumJ = J.filter(e => e.pid === pid).reduce((s, e) => s + e.d, 0);
    a.ok(Math.abs(s0 + sumJ - await a.ev(`stG("${pid}")`)) < 0.2, `${pid}: начальный остаток + движения журнала = остаток`) }
  a.ok(await allOk(), 'все записи запасов сходятся с партиями');

  // 9. Перезапуск, экспорт и импорт, изоляция аккаунтов
  const keep = 'JSON.stringify({i:ST().items,l:ST().log,sh:SH().lot})', k0 = await a.ev(keep);
  await a.go(); a.ok(await a.ev(keep) === k0, 'после перезапуска партии, журнал и связи покупок те же');
  a.ok(await a.ev('JSON.stringify(ROOT.accounts.afrd)') === friend0, 'второй аккаунт не изменился');
  const exp = await a.ev('exportText("all")'), one = await a.ev('exportText("one")');
  await a.ev('localStorage.clear()'); await a.go();
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(exp)}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  a.ok(await a.ev(keep) === k0 && await a.ev('JSON.stringify(ROOT.accounts.afrd)') === friend0, 'после экспорта и импорта всё то же');
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(one)}); document.querySelector("#bkMsg [data-act=bkok_add]").click()})()`); await a.sleep(300);
  a.ok(await a.ev('Object.keys(ROOT.accounts).length===3') && await a.ev(keep) === k0, 'аккаунт из копии добавлен с теми же партиями и журналом');
  await a.ev('(()=>{ROOT.active="afrd"; S=ROOT.accounts.afrd.state; stPut("chicken",777,"Покупка"); commit(false)})()');
  a.ok(await a.ev('Object.entries(ROOT.accounts).filter(([k])=>k!=="afrd").every(([,x])=>!(x.state.stock.items.chicken||{lots:[]}).lots.some(l=>l.g===777))'), 'покупка во втором аккаунте не попала в другие');
  a.ok(await allOk(), 'все аккаунты: партии сходятся');
};
