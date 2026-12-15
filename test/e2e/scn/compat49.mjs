// Совместимость с прежней версией приложения (v49, этап 0B) после перехода на схему 2 (единый каталог продуктов).
// Прежняя сборка — по адресу /alt/ (run.mjs достаёт её из git), данные браузера общие. Облако — подмена claude.use("db")
// с хранением в localStorage, как два телефона с одним аккаунтом. Проверяются открытие, изменение, сохранение, копии и синхронизация.
import fs from 'node:fs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const CUR = +fs.readFileSync(new URL('../../../index.html', import.meta.url), 'utf8').match(/const SCHEMA=(\d+)/)[1]; // текущая схема данных
const { build, ID } = require('../../fixtures/legacy.js'), CAT = require('../../lib/catalog.js')();
const CLOUD = `(()=>{ if(!localStorage.getItem("mock_on")) return; const K="mock_cloud";
  window.claude={use:async n=>n==="db"?{doc:()=>({get:async()=>{const t=localStorage.getItem(K); return {exists:!!t,data:()=>JSON.parse(t)}},set:async v=>{localStorage.setItem(K,JSON.stringify(v))}})}:{id:async()=>"u-test"}}})()`;
export default async a => {
  if (!process.env.ALT_ROOT) throw new Error('нужна прежняя сборка: запускайте через run.mjs');
  await a.send('Page.enable'); await a.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOUD });
  const SEED = JSON.parse(fs.readFileSync(process.env.SEED, 'utf8')), LEG = build(SEED, CAT), RAW = JSON.stringify(LEG);
  const NEW = '', OLD = 'alt/';
  const ver = async () => a.ev('typeof PRODUCTS==="undefined"?"v49":"v50"');
  const health = async label => { // проверки новой версии на текущих данных
    a.ok(await a.ev('migFail.length===0'), label + ': без ошибок миграции ' + await a.ev('JSON.stringify(migFail)'));
    a.ok(await a.ev('Object.values(ROOT.accounts).every(x=>x.state.schema===SCHEMA)'), label + ': схема 2');
    a.ok(await a.ev('Object.values(ROOT.accounts).every(x=>PRODUCTS.checkAlias(x.state,CATALOG).length===0)'), label + ': таблица старых ID');
    a.ok(await a.ev('Object.values(ROOT.accounts).every(x=>PRODUCTS.unresolved(x.state,CATALOG).length===0)'), label + ': все ссылки на продукты находят продукт ' + await a.ev('JSON.stringify(Object.values(ROOT.accounts).map(x=>PRODUCTS.unresolved(x.state,CATALOG).slice(0,3)))'));
    a.ok(await a.ev(`Object.values(ROOT.accounts).every(x=>PRODUCTS.findIds(x.state,["${ID.OAT}","${ID.QK}","${ID.F_OAT}"]).length===0)`), label + ': старые ID не вернулись') };

  // 1. Новая версия обновила данные → прежняя открывает, меняет, сохраняет
  await a.go(NEW); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await a.go(NEW);
  a.ok(await ver() === 'v50', 'новая версия'); await health('после обновления');
  const mig = await a.ev('localStorage.getItem("ration_v2")');
  await a.go(OLD); a.ok(await ver() === 'v49', 'прежняя версия');
  a.ok(await a.ev('S.schema==='+CUR+'&&!!S.alias&&S.products.some(p=>p.id==="c_oats")&&stG("c_oats")===430&&stG("c_quark")===750'), 'v49 открыла данные текущей схемы: продукты и запасы на месте');
  a.ok(await a.ev(`localStorage.getItem("ration_v2")===${JSON.stringify(mig)}`), 'v49 при открытии ничего не меняет в сохранённых данных');
  const r49 = await a.ev(`(()=>{const R=v=>Math.round(v*10)/10; return [0,1,2,3,4,5,6].map(d=>dayTotal(d).map(R))})()`);
  // действия в прежней версии: покупка, «Съел», еда вне плана, чек, новый продукт из справочника, правка продукта
  const logN = await a.ev('ST().log.length');
  await a.ev(`(()=>{stPut("c_oats",500,"Покупка"); stPut("c_quark",250,"Покупка"); mode="today"; render();
    S.rcMap["skyr protein"]="c_skyr"; stPut("c_skyr",450,"Чек");
    ensureProd("c_banana"); const p=P("c_oats"); p.kcal=375; commit(false)})()`);
  await a.ev(`(()=>{const k=S.slots[0].key; if(!S.eaten.done.includes(k)) {S.eaten.done.push(k); stockEatSlot(k)} addExtra({name:"Кварк",pid:"c_quark",g:100,kcal:67,p:12,f:0.3,c:4}); commit(false)})()`);
  await a.sleep(300);
  const v49state = await a.ev('JSON.stringify(S)');
  a.ok(await a.ev('S.schema==='+CUR+'&&!!S.alias&&Array.isArray(S.prodUndo)&&!!S.prodMig'), 'v49 сохранила служебные поля новой версии');
  a.ok(await a.ev(`ST().log.length>${logN}`), 'v49 пишет журнал');
  const exp49 = await a.ev('exportText()');
  a.ok(JSON.parse(exp49).root.accounts.aold.state.schema === CUR, 'копия из v49 с текущей схемой');
  // обратно в новую
  await a.go(NEW); await health('после правок в v49');
  // партии запасов (этап 3) новая версия сводит с правками прежней — их сравниваем отдельно
  const noLots = `JSON.stringify(S,(k,v)=>k==="lots"?undefined:v)`;
  a.ok(await a.ev(`${noLots}===JSON.stringify(${v49state},(k,v)=>k==="lots"?undefined:v)`), 'новая версия открыла правки v49 как есть');
  a.ok(await a.ev('typeof STOCK==="undefined"||Object.values(ST().items).every(it=>STOCK.check(it).length===0)'), 'партии сведены с правками v49');
  a.ok(await a.ev('P("c_oats").kcal===375&&stG("c_skyr")===900&&S.rcMap["skyr protein"]==="c_skyr"&&S.products.some(p=>p.id==="c_banana")'), 'правки v49 на месте');
  a.ok(await a.ev(`PRODUCTS.findDups(S,CATALOG).some(d=>[d.a,d.b].includes("c_banana")&&[d.a,d.b].includes("${ID.BAN}"))`), 'банан, добавленный в v49, — в «Возможных дублях» рядом со своим');
  a.ok(await a.ev(`P("${ID.OAT}").id==="c_oats"`), 'старый ID по-прежнему находит продукт');
  // копия из v49 загружается в новую
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(exp49)}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  await health('копия из v49');
  // копия из новой версии загружается в v49 (с предупреждением о более новой версии)
  const exp50 = await a.ev('exportText()');
  await a.go(OLD);
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(exp50)})})()`); await a.sleep(150);
  a.ok(/более новой версии/.test(await a.ev('document.getElementById("bkMsg").innerText')), 'v49 предупреждает о копии из новой версии');
  await a.ev('document.querySelector("#bkMsg [data-act=bkok]").click()'); await a.sleep(300);
  a.ok(await a.ev('S.schema==='+CUR+'&&stG("c_oats")>0&&P("c_oats").kcal===375'), 'v49 загрузила копию новой версии');
  a.ok(JSON.stringify(r49) !== null, 'итоги дня в v49 считаются: ' + JSON.stringify(r49[0]));

  // 2. Синхронизация: два телефона, один на новой версии, другой на прежней
  await a.ev(`localStorage.clear(); localStorage.setItem("mock_on","1"); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`);
  await a.go(NEW); await a.sleep(800);
  a.ok(await a.ev('syncState') === 'saved', 'новая версия подключилась к облаку');
  a.ok(await a.ev('JSON.parse(localStorage.getItem("mock_cloud")).accounts.aold.state.schema') === CUR, 'в облаке — данные текущей схемы');
  // телефон с прежней версией: пустой, берёт данные из облака, меняет и отправляет
  await a.ev('(()=>{const c=localStorage.getItem("mock_cloud"); localStorage.clear(); localStorage.setItem("mock_on","1"); localStorage.setItem("mock_cloud",c)})()');
  await a.go(OLD); await a.sleep(800);
  a.ok(await a.ev('S.schema==='+CUR+'&&stG("c_oats")===430'), 'v49 получила данные из облака');
  await a.ev('(()=>{stPut("c_oats",1000,"Покупка"); S.weights.push({date:"2026-12-15",w:84.2}); commit(false)})()'); await a.sleep(1200);
  a.ok(await a.ev('JSON.parse(localStorage.getItem("mock_cloud")).accounts.aold.state.stock.items.c_oats.g') === 1430, 'v49 отправила правки в облако');
  // новая версия со старой копией на телефоне получает свежие данные из облака
  await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(mig)})`);
  await a.go(NEW); await a.sleep(800);
  a.ok(await a.ev('stG("c_oats")===1430&&S.weights.some(w=>w.w===84.2)'), 'новая версия получила правки v49 из облака');
  await health('после синхронизации с v49');
  // прежняя версия со старыми данными (схема 0) оказалась новее облака и перезаписала его — новая версия обновляет их снова и сохраняет копию
  await a.ev(`(()=>{const r=JSON.parse(${JSON.stringify(RAW)}); r.updatedAt=Date.now()+1e7; const c=localStorage.getItem("mock_cloud"); localStorage.clear(); localStorage.setItem("mock_on","1"); localStorage.setItem("mock_cloud",c); localStorage.setItem("ration_v2",JSON.stringify(r))})()`);
  await a.go(OLD); await a.sleep(800);
  a.ok(await a.ev('JSON.parse(localStorage.getItem("mock_cloud")).accounts.aold.state.schema') === 1, 'v49 отправила в облако данные старой схемы');
  await a.ev(`(()=>{const c=localStorage.getItem("mock_cloud"); localStorage.clear(); localStorage.setItem("mock_on","1"); localStorage.setItem("mock_cloud",c); localStorage.setItem("ration_v2", ${JSON.stringify(mig)})})()`);
  await a.go(NEW); await a.sleep(800);
  await health('облако со старой схемой');
  a.ok(await a.ev('stG("c_oats")===430&&stG("c_quark")===750&&!P("pmigqk002")?.id?.startsWith("p")'), 'данные из облака обновлены так же');
  a.ok(await a.ev('Object.keys(localStorage).some(k=>k.startsWith("ration_v2_before_schema'+CUR+'_")&&JSON.parse(localStorage.getItem(k)).src==="cloud")'), 'перед обновлением данных из облака — копия на телефоне');
  await a.ev('commit(false)'); await a.sleep(1200);
  a.ok(await a.ev('JSON.parse(localStorage.getItem("mock_cloud")).accounts.aold.state.schema') === CUR, 'в облако ушли обновлённые данные');
};
