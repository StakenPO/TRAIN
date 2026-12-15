// Этап 3, доработки: архив журнала (больше 500 записей, два устройства через облако, повторная синхронизация, без связи,
// восстановление из копии), свободный остаток в «Что приготовить» и «Рацион из запасов», отмена приготовления
// (частичная, повторная), прибавка — всегда новая партия.
import fs from 'node:fs'; import { createRequire } from 'node:module'; import { CLOUD } from '../mockcloud.mjs';
const require = createRequire(import.meta.url);
const { build } = require('../../fixtures/legacy-recipes.js');
export default async a => {
  await a.send('Page.enable'); await a.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOUD });
  const SEED = JSON.parse(fs.readFileSync(process.env.SEED, 'utf8')), RAW = JSON.stringify(build(SEED));
  const ACT = (act, data = {}) => a.ev(`(()=>{const b=document.createElement("button"); b.dataset.act=${JSON.stringify(act)}; Object.assign(b.dataset,${JSON.stringify(data)}); document.body.appendChild(b); b.click(); b.remove()})()`);
  const H = 'stHistory()', ids = () => a.ev(`JSON.stringify(${H}.map(e=>e.id).sort())`);
  // облако: все записи архива по документам
  const cloudArc = () => a.ev(`(()=>{const out={}; for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i); if(k.startsWith("mock_doc:")&&!k.endsWith("arc_index")){const d=JSON.parse(localStorage.getItem(k)); (d.e||[]).forEach(x=>{(out[d.acc]=out[d.acc]||[]).push(x[0])})}} Object.values(out).forEach(L=>L.sort()); return JSON.stringify(out)})()`);
  const cloudCount = () => a.ev(`(()=>{let n=0; for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i); if(k.startsWith("mock_doc:")&&!k.endsWith("arc_index")) n+=(JSON.parse(localStorage.getItem(k)).e||[]).length} return n})()`);
  // устройства: своё хранилище телефона, общее облако (ключи mock_*)
  const dev = {}; let cur = null;
  const use = async name => { if (cur) dev[cur] = await a.ev('JSON.stringify(Object.fromEntries(Object.keys(localStorage).filter(k=>!k.startsWith("mock_")).map(k=>[k,localStorage.getItem(k)])))');
    await a.ev(`(()=>{Object.keys(localStorage).filter(k=>!k.startsWith("mock_")).forEach(k=>localStorage.removeItem(k)); const d=${JSON.stringify(dev[name] || '{}')}; Object.entries(JSON.parse(d)).forEach(([k,v])=>localStorage.setItem(k,v))})()`);
    cur = name; await a.go(); await a.sleep(400); await a.ev('arcSync()'); await a.sleep(50) };
  const settle = async () => { for (let i = 0; i < 40 && await a.ev('arcBusy||!!arcTimer&&false'); i++) await a.sleep(50); await a.ev('(async()=>{clearTimeout(arcTimer); await arcSync()})()'); await a.sleep(100) };
  const ops = (n, pid, why) => a.ev(`(()=>{for(let i=0;i<${n};i++){stPut("${pid}",10+i%5,"${why}"); stTakeP("${pid}",5,"Правка: тест")} commit(false)})()`);

  // ===== 1. Архив больше 500 записей (устройство A, без облака)
  await a.go(); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); cur = 'A'; await a.go();
  // записи прежней версии без ID два месяца назад
  await a.ev('(()=>{const t0=Date.now()-62*864e5; for(let i=0;i<30;i++) ST().log.unshift({t:t0+i*1000,pid:"rice",d:i%2?-20:20,why:i%2?"Съел: Обед":"Покупка"}); commit(false)})()');
  await ops(360, 'rice', 'Покупка'); // 720 записей
  const n1 = await a.ev(`${H}.length`), live = await a.ev('ST().log.length');
  a.ok(live === 500 && n1 >= 751, `рабочий журнал — 500 записей, вся история — ${n1}`);
  a.ok(await a.ev('Object.keys(arcLoad().acc[ROOT.active]).length') >= 2, 'архив разложен по месяцам');
  a.ok(await a.ev(`${H}.filter(e=>/^o/.test(e.id)&&e.pid==="rice").length`) >= 30, 'записи прежней версии получили постоянные ID и попали в архив');
  a.ok(await a.ev(`new Set(${H}.map(e=>e.id)).size===${H}.length`), 'дублей нет');
  const all1 = await ids(); await a.go();
  a.ok(await ids() === all1, 'после перезапуска история та же');
  await a.ev('(()=>{mode="food";tab="stock";stView="log";render()})()');
  a.ok(/Показать раньше/.test(await a.ev('document.body.innerText')), 'в «Истории» — «Показать раньше»');
  const rows0 = await a.ev('document.querySelectorAll(".lg-d ~ .row, .row.frow").length'); await a.click('[data-act=st_logmore]');
  a.ok(await a.ev('document.querySelectorAll(".row.frow").length') > rows0, '«Показать раньше» показывает старые записи');

  // ===== 2. Резервная копия: архив внутри, восстановление и импорт не теряют записей
  const expAll = await a.ev('exportText("all")'), expOne = await a.ev('exportText("one")');
  a.ok(JSON.parse(expAll).arc && Object.values(JSON.parse(expAll).arc)[0] && Object.values(Object.values(JSON.parse(expAll).arc)[0]).flat().length === n1, 'в копии — весь архив');
  await a.ev('localStorage.clear()'); await a.go();
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(expAll)}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  a.ok(await ids() === all1, 'восстановление на чистом телефоне: вся история на месте');
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(expOne)}); document.querySelector("#bkMsg [data-act=bkok_add]").click()})()`); await a.sleep(300);
  a.ok(await ids() === all1, 'аккаунт, добавленный из копии, получил всю историю');
  const old = JSON.parse(expAll); delete old.arc; await a.ev('(()=>{ROOT.active=Object.keys(ROOT.accounts)[0]; S=ROOT.accounts[ROOT.active].state; commit(false)})()');
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(JSON.stringify(old))}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  a.ok(await ids() === all1, 'копия без архива (прежние версии) архив не уменьшает');

  // ===== 3. Облако: два устройства, повторная синхронизация, без связи
  await a.ev('localStorage.setItem("mock_on","1")'); await a.go(); await a.sleep(500); await settle();
  const c1 = JSON.parse(await cloudArc())[await a.ev('ROOT.active')].length;
  a.ok(c1 === n1 && await a.ev('Object.keys(arcLoad().dirty).length') === 0, `всё отправлено в облако: ${c1} записей, к отправке ничего`);
  const all0 = await cloudArc(), sets1 = await a.ev('+localStorage.getItem("mock_sets")'); await settle(); await settle();
  a.ok(await a.ev('+localStorage.getItem("mock_sets")') === sets1 && await cloudArc() === all0 && Object.values(JSON.parse(all0)).every(L => new Set(L).size === L.length), 'повторная синхронизация ничего не пишет и не создаёт дублей');
  // устройство B: новый телефон
  await use('B'); await settle();
  a.ok(await ids() === all1, 'второй телефон получил всю историю из облака');
  await ops(20, 'rice', 'Покупка'); await settle();
  const allB = await ids();
  // A: офлайн-записи, потом связь
  await use('A'); await settle();
  a.ok(JSON.parse(await ids()).length === JSON.parse(allB).length, 'первый телефон получил записи второго');
  await a.ev('localStorage.setItem("mock_down","1")');
  await ops(15, 'rice', 'Покупка'); await a.ev('arcSync()'); await a.sleep(100);
  a.ok(await a.ev('Object.keys(arcLoad().dirty).length') > 0 && await a.ev('ST().log.length') === 500, 'без связи: приложение работает, новые записи ждут отправки');
  const offA = await ids(); await a.go(); await a.sleep(300);
  a.ok(await ids() === offA && await a.ev('Object.keys(arcLoad().dirty).length') > 0, 'без связи после перезапуска: записи и отметка «к отправке» сохранились');
  // B тем временем тоже без связи пишет своё (одновременная работа)
  await use('B'); await ops(12, 'rice', 'Чек'); const offB = await ids();
  await a.ev('localStorage.removeItem("mock_down")'); await settle();
  await use('A'); await settle();
  const union = [...new Set(JSON.parse(offA).concat(JSON.parse(offB)))].sort();
  a.ok(await ids() === JSON.stringify(union), `после связи на первом телефоне — записи обоих: ${union.length}`);
  await use('B'); await settle();
  a.ok(await ids() === JSON.stringify(union), 'второй телефон тоже получил всё');
  const acc0 = await a.ev('ROOT.active');
  a.ok(JSON.parse(await cloudArc())[acc0].length === union.length, 'в облаке — полный архив без дублей');
  // неполный архив на телефоне не заменяет полный в облаке
  const cc = await cloudCount();
  await a.ev('(()=>{const A=arcLoad(), acc=A.acc[ROOT.active]; const m=Object.keys(acc).sort().pop(); acc[m]=acc[m].slice(0,3); A.dirty[ROOT.active+"|"+m]=1; arcSave()})()');
  await settle();
  a.ok(await cloudCount() === cc && await ids() === JSON.stringify(union), 'урезанный архив на телефоне: облако не уменьшилось, телефон восстановил записи');
  await use('A');

  // ===== 4. Прибавка — всегда новая партия; старые партии и их сроки не меняются
  const [d1, d5, d9] = [await a.ev('isoAdd(isoToday(),1)'), await a.ev('isoAdd(isoToday(),5)'), await a.ev('isoAdd(isoToday(),9)')];
  await a.ev(`(()=>{stTakeP("tvorog",stG("tvorog"),"Правка"); stPut("tvorog",250,"Покупка","${d5}"); commit(false); sheetStock("tvorog",false)})()`); await a.sleep(50);
  const L1 = await a.ev('JSON.stringify(ST().items.tvorog.lots)');
  a.ok(await a.ev('document.querySelectorAll("[data-lotexp]").length') === 1 && await a.ev('document.getElementById("stExp").value') === '', 'одна партия: у неё своё поле срока, общее поле — только для добавленного и пустое');
  await a.ev(`(()=>{document.getElementById("stQ").value=inUnit(P("tvorog"),450); document.getElementById("stExp").value="${d9}"})()`); await a.click('[data-act=st_save]');
  a.ok(await a.ev(`(()=>{const L=ST().items.tvorog.lots, o=${L1}[0]; return L.length===2&&L.some(l=>l.id===o.id&&l.g===250&&l.exp==="${d5}")&&L.some(l=>l.id!==o.id&&l.g===200&&l.exp==="${d9}")})()`), 'добавили 200 г со сроком: новая партия с этим сроком, старая — прежняя (и срок, и количество)');
  await a.ev('sheetStock("tvorog",false)'); await a.sleep(30);
  await a.ev('(()=>{document.getElementById("stQ").value=inUnit(P("tvorog"),500)})()'); await a.click('[data-act=st_save]');
  a.ok(await a.ev(`(()=>{const L=ST().items.tvorog.lots; return L.length===3&&L.filter(l=>l.exp==="${d5}").length===1&&L.filter(l=>l.exp==="${d9}").length===1&&L.some(l=>l.g===50&&l.exp===null)})()`), 'добавили без срока: новая партия без срока, сроки старых не тронуты');
  await a.ev('(()=>{SH().bought={}; mode="food"; tab="shop"; render()})()'); await ACT('sh_step', { id: 'tvorog', d: '1' });
  a.ok(await a.ev(`(()=>{const L=ST().items.tvorog.lots; return L.length===4&&L.filter(l=>l.exp==="${d5}").length===1&&L.filter(l=>l.exp==="${d9}").length===1})()`), '«+» в покупках — тоже новая партия, старые не тронуты');

  // ===== 5. Свободный остаток: «Что приготовить» и «Рацион из запасов»
  await a.ev(`(()=>{S.dayMenus={}; S.mplan=null; ST().ready=[]; S.eaten={date:dateKey,done:[]}; ST().used={};
    S.slots.forEach(sl=>sl.variants.forEach(v=>v.items=v.items.filter(i=>i.pid!=="chicken")));
    const sl=S.slots.find(s=>s.key==="lunch"); sl.variants.forEach(v=>v.items.push({pid:"chicken",g:250}));
    stTakeP("chicken",stG("chicken"),"Правка"); stPut("chicken",1000,"Покупка"); commit(false)})()`);
  const need7 = await a.ev('needAhead(7).chicken'), fr = await a.ev('stFree("chicken")');
  a.ok(need7 >= 1700 && fr === 0, `курица: дома 1000 г, под меню ${need7} г — свободно 0`);
  const gen = 'JSON.parse(JSON.stringify((()=>{const c=genCands().find(c=>c.items.some(i=>i.pid==="chicken")); const ev=genEval(c,1); return ev.items.find(i=>i.pid==="chicken")})()))';
  const g0 = await a.ev(gen);
  a.ok(g0.have === 0 && g0.tot === 1000 && !g0.ok, '«Что приготовить»: курица под меню не считается свободной');
  await a.ev('(()=>{stPut("chicken",1000,"Покупка"); commit(false)})()');
  const g1 = await a.ev(gen), fr1 = await a.ev('stFree("chicken")');
  a.ok(g1.have === fr1 && fr1 === Math.round((2000 - need7) * 10) / 10 && g1.tot === 2000, `докупили: свободно ${fr1} из 2000`);
  await a.ev('(()=>{const c=genCands().find(c=>c.items.some(i=>i.pid==="chicken")); ctx={gen:{key:c.key,k:1,subs:{}}}; sheetGen()})()'); await a.sleep(50);
  await a.shot('gen', true);
  a.ok(/свободно .+ \(всего .+, остальное под меню\)/.test(await a.ev('document.querySelector("#sheet").innerText')), 'в карточке блюда видно и свободное, и общее количество');
  await a.ev('closeSheet()');
  // рацион из запасов на 2 дня: резерв этих дней заменяется планом, резерв дней 3–7 остаётся
  const reg = await a.ev('needRange(2,7).chicken'), fr2 = await a.ev('stFree("chicken",2)');
  a.ok(fr2 === Math.max(0, 2000 - reg) && fr2 > fr1, `для плана на 2 дня доступно ${fr2} г: 2000 − ${reg} (меню дней 3–7)`);
  const tot = await a.ev('(()=>{plDays=2; plStrict=true; S.mplan=buildPlan(2,true); commit(false); return S.mplan.days.flatMap(d=>d.meals).flatMap(m=>m.items).filter(i=>i.pid==="chicken").reduce((s,i)=>s+i.g,0)})()');
  a.ok(tot <= fr2 * 1.03 + 1, `план из запасов берёт курицы ${tot} г — не больше доступного ${fr2}`);
  await a.ev('(()=>{S.mplan.accepted=true; commit(false)})()');
  a.ok(await a.ev('stFree("chicken",2)') === fr2, 'принятый план не блокирует сам себя при пересборке');
  const al = JSON.parse(await a.ev('JSON.stringify(planAlloc().left)'));
  a.ok(al.chicken <= fr2 + 0.1, 'нехватка для принятого плана считается от доступного с учётом резерва остальных дней');
  await a.ev('(()=>{S.mplan=null; commit(false)})()');

  // ===== 6. Отмена приготовления: 3 порции, 1 съедена, 1 выброшена → вернётся 1/3
  const dish = await a.ev('DISHDB.find(d=>d.prep&&d.items.length>=3).id');
  await a.ev(`(()=>{const d=DISHDB.find(x=>x.id==="${dish}"); d.items.forEach(([cid,g])=>{const pid=ownId(cid)||ensureProd(cid); stPut(pid,g*3+50,"Покупка","${d5}")}); commit(false)})()`);
  const st0 = await a.ev('JSON.stringify(Object.fromEntries(Object.entries(ST().items).map(([k,v])=>[k,v.g])))');
  await a.ev(`(()=>{prepN=3; sheetPrep(dishById("${dish}"))})()`); await a.sleep(50); await a.click('[data-act=prep_cooked]'); await a.sleep(50); await a.click('[data-act=ck_ok]'); await a.sleep(50);
  const box = JSON.parse(await a.ev('JSON.stringify(RD().slice(-1)[0])'));
  const cook = JSON.parse(await a.ev(`JSON.stringify(ST().log.filter(e=>e.op==="${box.op}"))`));
  a.ok(box.op && box.n0 === 3 && box.n === 3 && cook.length >= 3 && cook.every(e => e.k === 'cook' && e.rd === box.id && e.lots.length), 'приготовление: записи журнала и контейнер связаны (op, контейнер, 3 порции)');
  await ACT('rd_eat', { id: box.id, k: '' }); await ACT('rd_minus', { id: box.id });
  a.ok(await a.ev(`rdById("${box.id}").n`) === 1, 'одну порцию съели, одну выбросили');
  await a.ev(`sheetRd("${box.id}")`); await a.sleep(30); await a.click('[data-act=rd_uncook_ask]');
  await a.shot('uncook', true);
  a.ok(/вернётся 33% продуктов — по оставшимся 1 из 3/.test(await a.ev('document.getElementById("rdUn").innerText')), 'перед отменой видно, сколько вернётся');
  await a.click('[data-act=rd_uncook]');
  const back = JSON.parse(await a.ev(`JSON.stringify(ST().log.filter(e=>e.op==="${box.op}"&&e.k==="undo"))`));
  a.ok(back.length === cook.length && cook.every(c => { const r = back.find(x => x.rev === c.id); return r && r.rd === box.id && Math.abs(r.d + c.d / 3) <= 0.1 * c.lots.length && r.lots.every(l => c.lots.some(k => k[0] === l[0])) }), 'на каждую запись «Приготовил» — обратная на 1/3, в те же партии, со связью с операцией и контейнером');
  a.ok(await a.ev(`ST().log.filter(e=>e.op==="${box.op}"&&e.k==="cook").length`) === cook.length, 'исходные записи «Приготовил» остались');
  const st1 = JSON.parse(await a.ev('JSON.stringify(Object.fromEntries(Object.entries(ST().items).map(([k,v])=>[k,v.g])))'));
  a.ok(cook.every(c => Math.abs(st1[c.pid] - (JSON.parse(st0)[c.pid] + c.d - c.d / 3)) < 0.2 + 0.1 * cook.length), 'в запасах: было − приготовлено + 1/3 (съеденное и выброшенное не вернулось)');
  a.ok(await a.ev(`!rdById("${box.id}")||rdById("${box.id}").n===0`), 'контейнер убран');
  const n6 = await a.ev('ST().log.length');
  a.ok(await a.ev(`rdUncook(${JSON.stringify(Object.assign({}, box, { n: 1 }))})`) === 0 && await a.ev('ST().log.length') === n6, 'повторная отмена (даже по старой копии контейнера) ничего не делает');
  a.ok(/уже отменено/.test(await a.ev(`rdUncookCheck(${JSON.stringify(Object.assign({}, box, { n: 1 }))}).why`)), 'и объясняет почему');
  await a.go(); a.ok(await a.ev(`rdUncook(${JSON.stringify(Object.assign({}, box, { n: 1 }))})`) === 0, 'после перезапуска — тоже');
  // всё съедено — отменять нечего; контейнер без связи с журналом — не отменяется
  await a.ev(`(()=>{prepN=2; sheetPrep(dishById("${dish}"))})()`); await a.click('[data-act=prep_cooked]'); await a.click('[data-act=ck_ok]');
  const b2 = JSON.parse(await a.ev('JSON.stringify(RD().slice(-1)[0])')); await ACT('rd_minus', { id: b2.id }); await ACT('rd_minus', { id: b2.id });
  a.ok(/возвращать нечего/.test(await a.ev(`rdUncookCheck(${JSON.stringify(Object.assign({}, b2, { n: 0 }))}).why`)), 'все порции съедены или выброшены — отменять нечего');
  a.ok(/до появления отмены/.test(await a.ev('rdUncookCheck({n:2}).why')), 'старый контейнер (без связи с журналом) не отменяется');
  // история и архив: отмена приготовления дошла и до архива
  a.ok(await a.ev(`arcLoad().acc[ROOT.active]&&Object.values(arcLoad().acc[ROOT.active]).flat().filter(x=>x[8]&&x[8].op==="${box.op}").length`) === cook.length * 2, 'в архиве — и приготовление, и его отмена');
  a.ok(await a.ev('Object.values(ST().items).every(it=>STOCK.check(it).length===0)'), 'все записи запасов сходятся с партиями');
};
