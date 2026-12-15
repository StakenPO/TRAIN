// Совместимость с прежней версией приложения (v50, этап 1) после перехода на схему 3 (единые рецепты).
// Прежняя сборка — по адресу /alt/ (run.mjs достаёт её из git), данные браузера общие; облако — подмена claude.use("db").
// Проверяются открытие, правки (в том числе своей версии блюда), сохранение, резервные копии в обе стороны и синхронизация.
import fs from 'node:fs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const CUR = +fs.readFileSync(new URL('../../../index.html', import.meta.url), 'utf8').match(/const SCHEMA=(\d+)/)[1]; // текущая схема данных
const { build } = require('../../fixtures/legacy-recipes.js');
const CLOUD = `(()=>{ if(!localStorage.getItem("mock_on")) return; const K="mock_cloud";
  window.claude={use:async n=>n==="db"?{doc:()=>({get:async()=>{const t=localStorage.getItem(K); return {exists:!!t,data:()=>JSON.parse(t)}},set:async v=>{localStorage.setItem(K,JSON.stringify(v))}})}:{id:async()=>"u-test"}}})()`;
export default async a => {
  if (!process.env.ALT_ROOT) throw new Error('нужна прежняя сборка: запускайте через run.mjs');
  await a.send('Page.enable'); await a.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOUD });
  const SEED = JSON.parse(fs.readFileSync(process.env.SEED, 'utf8')), RAW = JSON.stringify(build(SEED));
  const NEW = '', OLD = 'alt/';
  const PROD = `(st=>id=>PRODUCTS.own(st,id)||PRODUCTS.ownOrCat(st,id)||CATALOG.find(c=>c.id===PRODUCTS.canon(st,id)))`;
  const health = async label => {
    a.ok(await a.ev('typeof RCP!=="undefined"&&SCHEMA==='+CUR+''), label + ': новая версия');
    a.ok(await a.ev('migFail.length===0'), label + ': без ошибок миграции ' + await a.ev('JSON.stringify(migFail)'));
    a.ok(await a.ev('Object.values(ROOT.accounts).every(x=>x.state.schema==='+CUR+')'), label + ': схема 3');
    a.ok(await a.ev('Object.values(ROOT.accounts).every(x=>RCP.unresolved(DISHDB,x.state).every(r=>r.id==="z999"))'), label + ': ссылки на рецепты находят рецепт ' + await a.ev('JSON.stringify(Object.values(ROOT.accounts).map(x=>RCP.unresolved(DISHDB,x.state).map(r=>r.id)))'));
    a.ok(await a.ev(`Object.values(ROOT.accounts).every(x=>RCP.missingProducts(DISHDB,x.state,${PROD}(x.state)).length===0)`), label + ': ингредиенты находят продукты');
    a.ok(await a.ev('Object.values(ROOT.accounts).every(x=>PRODUCTS.checkAlias(x.state,CATALOG).length===0)'), label + ': таблица старых ID продуктов') };

  // 1. Новая версия обновила данные и сделала свою версию блюда → прежняя открывает, правит, сохраняет
  await a.go(NEW); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await a.go(NEW);
  await health('после обновления');
  await a.ev('(()=>{mode="food";tab="dishes";render(); sheetDbDish("z1")})()'); await a.sleep(100); await a.click('[data-act=rc_ver]');
  await a.ev(`(()=>{const c=document.getElementById("dCooked"); c.value="410"; c.dispatchEvent(new Event("input",{bubbles:true}))})()`); await a.click('[data-act=dsave]');
  const ver = await a.ev('RCP.versionsOf(S,"z1")[0].id'), meta = await a.ev('JSON.stringify(S.recMeta)');
  const z1 = await a.ev('JSON.stringify(DISHDB.find(d=>d.id==="z1"))'), verItems0 = await a.ev(`JSON.stringify(S.dishes.find(d=>d.id==="${ver}").items)`);
  const mig = await a.ev('localStorage.getItem("ration_v2")');
  await a.go(OLD);
  a.ok(await a.ev('typeof RCP==="undefined"&&SCHEMA===2'), 'прежняя версия v50');
  a.ok(await a.ev(`S.schema===${CUR}&&S.dishes.some(d=>d.id==="${ver}")&&!!dishById("my:${ver}")&&!!S.recMeta`), 'v50 открыла данные новой схемы, своя версия видна как своё блюдо');
  a.ok(await a.ev(`localStorage.getItem("ration_v2")===${JSON.stringify(mig)}`), 'v50 при открытии ничего не меняет в сохранённых данных');
  // правка своей версии в v50 через экран: открыть в списке своих блюд, сменить название и граммы, «Сохранить блюдо»
  // (редактор v50 собирает блюдо заново и о recMeta не знает)
  await a.ev('(()=>{mode="food";tab="dishes";render()})()'); await a.sleep(100);
  await a.click(`[data-act=dedit][data-id="${ver}"]`);
  a.ok(await a.ev(`editDish&&editDish.id==="${ver}"`), 'v50 открыла редактор своей версии');
  await a.ev(`(()=>{const n=document.getElementById("dName"); n.value="Моя овсянка"; n.dispatchEvent(new Event("input",{bubbles:true}));
    const g=document.querySelector(".dg"); g.value=String(+g.value+10); g.dispatchEvent(new Event("input",{bubbles:true}))})()`);
  await a.click('[data-act=dsave]'); await a.sleep(200);
  a.ok(await a.ev(`!editDish&&S.dishes.find(d=>d.id==="${ver}").name==="Моя овсянка"&&S.dishes.find(d=>d.id==="${ver}").items[0].g===${JSON.parse(verItems0)[0].g}+10`), 'v50 сохранила правку своей версии');
  a.ok(await a.ev(`JSON.parse(localStorage.getItem("ration_v2")).accounts.acook.state.dishes.find(d=>d.id==="${ver}").name`) === 'Моя овсянка', 'правка v50 записана в память телефона');
  // другие правки в прежней версии: новое своё блюдо, избранное, приготовить впрок, «Съел», покупка
  await a.ev(`(()=>{S.dishes.push({id:"dold",name:"Из старой версии",items:[{pid:"egg",g:120}],steps:"",m:"b",t:5}); S.favRec.push("my:${ver}","pm5");
    rdAdd("Паста впрок","pm1",2,[["penne",90],["chicken",150]]); stPut("chicken",500,"Покупка");
    const k=S.slots[0].key; if(!S.eaten.done.includes(k)){S.eaten.done.push(k); stockEatSlot(k)} commit(false)})()`);
  await a.sleep(300);
  const v50state = await a.ev('JSON.stringify(S)');
  a.ok(await a.ev(`S.schema===${CUR}&&JSON.stringify(S.recMeta)===${JSON.stringify(JSON.stringify(JSON.parse(meta)))}`), 'v50 сохранила сведения о рецептах (recMeta) без изменений');
  const exp50 = await a.ev('exportText()');
  await a.go(NEW); await health('после правок в v50');
  // партии запасов (этап 3) новая версия сводит с правками прежней — их сравниваем отдельно
  const noLots = `JSON.stringify(S,(k,v)=>k==="lots"?undefined:v)`;
  a.ok(await a.ev(`${noLots}===JSON.stringify(${v50state},(k,v)=>k==="lots"?undefined:v)`), 'новая версия открыла правки v50 как есть');
  a.ok(await a.ev('typeof STOCK==="undefined"||Object.values(ST().items).every(it=>STOCK.check(it).length===0)'), 'партии сведены с правками v50');
  a.ok(await a.ev(`(()=>{const r=RCP.find(DISHDB,S,"my:${ver}"); return r.name==="Моя овсянка"&&r.base==="z1"&&r.cookedG===410})()`), 'своя версия после правки в v50: связь с исходным и вес готовой порции на месте');
  a.ok(await a.ev(`JSON.stringify(S.recMeta)===${JSON.stringify(meta)}`), 'новая версия: recMeta байт в байт как до правки в v50');
  a.ok(await a.ev('JSON.stringify(DISHDB.find(d=>d.id==="z1"))') === z1, 'исходный рецепт z1 не изменился');
  a.ok(await a.ev(`(()=>{const v=RCP.find(DISHDB,S,"my:${ver}"), z=RCP.find(DISHDB,S,"z1"); return v.items[0][1]===z.items[0][1]+10&&recMac(dishById("my:${ver}"))[0]>recMac(z)[0]})()`), 'правка v50 есть только в своей версии, у исходного прежние граммы и КБЖУ');
  await a.ev('(()=>{sheetDbDish("z1")})()'); await a.sleep(100);
  a.ok(/Открыть мою версию «Моя овсянка»/.test(await a.ev('document.querySelector("[data-act=rc_ver]").innerText')), 'карточка исходного блюда ведёт на версию, исправленную в v50');
  await a.click('[data-act=rc_ver]');
  a.ok(await a.ev('document.getElementById("dCooked").value') === '410' && /Своя версия блюда «.+» из базы/.test(await a.ev('document.body.innerText')), 'редактор новой версии: вес готовой порции 410 г и связь с исходным');
  await a.click('[data-act=dback]');
  a.ok(await a.ev('RCP.find(DISHDB,S,"my:dold").name==="Из старой версии"&&S.favRec.includes("pm5")&&RD().some(b=>b.dish==="pm1")'), 'правки v50 на месте');
  // копии в обе стороны
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(exp50)}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  await health('копия из v50');
  const exp51 = await a.ev('exportText()');
  await a.go(OLD);
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(exp51)})})()`); await a.sleep(150);
  a.ok(/более новой версии/.test(await a.ev('document.getElementById("bkMsg").innerText')), 'v50 предупреждает о копии из новой версии');
  await a.ev('document.querySelector("#bkMsg [data-act=bkok]").click()'); await a.sleep(300);
  a.ok(await a.ev(`S.schema===${CUR}&&!!dishById("my:${ver}")&&S.recMeta["${ver}"].base==="z1"`), 'v50 загрузила копию новой версии');

  // 2. Синхронизация: новая ↔ прежняя
  await a.ev(`localStorage.clear(); localStorage.setItem("mock_on","1"); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`);
  await a.go(NEW); await a.sleep(800);
  a.ok(await a.ev('syncState') === 'saved' && await a.ev('JSON.parse(localStorage.getItem("mock_cloud")).accounts.acook.state.schema') === CUR, 'в облаке — данные новой схемы');
  const mig2 = await a.ev('localStorage.getItem("ration_v2")');
  await a.ev('(()=>{const c=localStorage.getItem("mock_cloud"); localStorage.clear(); localStorage.setItem("mock_on","1"); localStorage.setItem("mock_cloud",c)})()');
  await a.go(OLD); await a.sleep(800);
  a.ok(await a.ev('S.schema==='+CUR+'&&!!S.recMeta&&S.dishes.length===3'), 'v50 получила данные из облака');
  await a.ev('(()=>{S.dishes.push({id:"dsync",name:"Через облако",items:[{pid:"tuna",g:100}],steps:"",m:"l",t:5}); commit(false)})()'); await a.sleep(1200);
  await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(mig2)})`);
  await a.go(NEW); await a.sleep(800);
  a.ok(await a.ev('!!RCP.find(DISHDB,S,"my:dsync")'), 'новая версия получила правку v50 из облака');
  await health('после синхронизации с v50');
  // v50 со старыми данными (схема 2) новее облака → новая версия обновляет их и сохраняет копию
  await a.ev(`(()=>{const c=localStorage.getItem("mock_cloud"); localStorage.clear(); localStorage.setItem("mock_on","1"); localStorage.setItem("mock_cloud",c);
    const r=JSON.parse(${JSON.stringify(mig2)}); Object.values(r.accounts).forEach(x=>{x.state.schema=2; delete x.state.recMeta}); r.updatedAt=Date.now()+1e7; localStorage.setItem("ration_v2",JSON.stringify(r))})()`);
  await a.go(OLD); await a.sleep(800);
  a.ok(await a.ev('JSON.parse(localStorage.getItem("mock_cloud")).accounts.acook.state.schema') === 2, 'v50 отправила в облако данные схемы 2');
  await a.ev(`(()=>{const c=localStorage.getItem("mock_cloud"); localStorage.clear(); localStorage.setItem("mock_on","1"); localStorage.setItem("mock_cloud",c); localStorage.setItem("ration_v2", ${JSON.stringify(mig2)})})()`);
  await a.go(NEW); await a.sleep(800);
  await health('облако со схемой 2');
  a.ok(await a.ev('Object.keys(localStorage).some(k=>k.startsWith("ration_v2_before_schema'+CUR+'_")&&JSON.parse(localStorage.getItem(k)).src==="cloud")'), 'перед обновлением данных из облака — копия на телефоне');
  await a.ev('commit(false)'); await a.sleep(1200);
  a.ok(await a.ev('JSON.parse(localStorage.getItem("mock_cloud")).accounts.acook.state.schema') === CUR, 'в облако ушли обновлённые данные');
};
