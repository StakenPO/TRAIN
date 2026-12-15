// Совместимость с прежней версией (v52, этап 2) после перехода на схему 4 (партии запасов).
// Прежняя сборка — по адресу /alt/ (run.mjs достаёт её из git), данные браузера общие; облако — подмена claude.use("db").
// Прежняя версия не знает партий: меняет только остаток и срок продукта и пишет журнал по-своему.
// Новая версия должна сохранить её правки, свести партии с остатком и не потерять журнал.
import fs from 'node:fs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = require('../../fixtures/legacy-recipes.js');
const CLOUD = `(()=>{ if(!localStorage.getItem("mock_on")) return; const K="mock_cloud";
  window.claude={use:async n=>n==="db"?{doc:()=>({get:async()=>{const t=localStorage.getItem(K); return {exists:!!t,data:()=>JSON.parse(t)}},set:async v=>{localStorage.setItem(K,JSON.stringify(v))}})}:{id:async()=>"u-test"}}})()`;
export default async a => {
  if (!process.env.ALT_ROOT) throw new Error('нужна прежняя сборка: запускайте через run.mjs');
  await a.send('Page.enable'); await a.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOUD });
  const SEED = JSON.parse(fs.readFileSync(process.env.SEED, 'utf8')), RAW = JSON.stringify(build(SEED));
  const NEW = '', OLD = 'alt/';
  const health = async label => {
    a.ok(await a.ev('typeof STOCK!=="undefined"&&SCHEMA===4&&migFail.length===0'), label + ': новая версия без ошибок ' + await a.ev('typeof migFail!=="undefined"?JSON.stringify(migFail):""'));
    a.ok(await a.ev('Object.values(ROOT.accounts).every(x=>x.state.schema===4)'), label + ': схема 4');
    a.ok(await a.ev('Object.values(ROOT.accounts).every(x=>Object.values(x.state.stock.items).every(it=>STOCK.check(it).length===0))'), label + ': партии сходятся с остатком и сроком ' +
      await a.ev('JSON.stringify(Object.values(ROOT.accounts).flatMap(x=>Object.entries(x.state.stock.items).map(([k,it])=>[k,STOCK.check(it)]).filter(e=>e[1].length)))'));
    a.ok(await a.ev('Object.values(ROOT.accounts).every(x=>PRODUCTS.checkAlias(x.state,CATALOG).length===0)'), label + ': таблица старых ID продуктов') };
  const amounts = 'JSON.stringify(Object.fromEntries(Object.entries(ST().items).map(([k,v])=>[k,[v.g,v.exp||null]])))';

  // 1. Новая версия: партии с разными сроками, покупка, «Съел»
  await a.go(NEW); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await a.go(NEW);
  await health('после обновления');
  const [d1, d5, d9] = [await a.ev('isoAdd(isoToday(),1)'), await a.ev('isoAdd(isoToday(),5)'), await a.ev('isoAdd(isoToday(),9)')];
  await a.ev(`(()=>{stTakeP("chicken",stG("chicken"),"Правка"); stPut("chicken",300,"Покупка","${d5}"); stPut("chicken",200,"Покупка","${d1}"); stPut("tvorog",400,"Покупка","${d5}"); commit(false)})()`);
  const lots0 = await a.ev('JSON.stringify(ST().items.chicken.lots)'), log0 = await a.ev('ST().log.length'), mig = await a.ev('localStorage.getItem("ration_v2")');

  // 2. Прежняя версия открывает данные схемы 4 и меняет запасы своими действиями
  await a.go(OLD);
  a.ok(await a.ev('typeof STOCK==="undefined"&&SCHEMA===3'), 'прежняя версия v52');
  a.ok(await a.ev(`S.schema===4&&stG("chicken")===500&&ST().items.chicken.exp==="${d1}"`), 'v52 видит остаток (сумму партий) и ближайший срок');
  a.ok(await a.ev(`localStorage.getItem("ration_v2")===${JSON.stringify(mig)}`), 'v52 при открытии ничего не меняет в сохранённых данных');
  await a.ev(`(()=>{stTake("chicken",250,"Съел: Обед"); stPut("tvorog",250,"Покупка"); const it=ST().items.tvorog; it.exp="${d9}";
    stPut("tuna",300,"Чек"); ST().items.tuna.exp="${d1}"; stSet("egg",0,"Проверка: нет"); commit(false)})()`); await a.sleep(200);
  const v52 = JSON.parse(await a.ev(amounts)), v52log = await a.ev('JSON.stringify(ST().log)');
  a.ok(await a.ev('S.schema===4&&ST().items.chicken.lots.length===2'), 'v52 сохранила партии нетронутыми (о них она не знает)');
  const exp52 = await a.ev('exportText()');

  // 3. Новая версия: правки v52 на месте, партии сведены
  await a.go(NEW); await health('после правок в v52');
  // срок курицы в v52 — прежний ближайший (${d1}); партию с этим сроком v52 съела, поэтому ближайший теперь ${d5}
  const want = JSON.stringify(Object.assign({}, v52, { chicken: [v52.chicken[0], d5] }));
  a.ok(v52.chicken[1] === d1 && await a.ev(amounts) === want, 'остатки и сроки — как оставила v52; у курицы ближайший срок — оставшейся партии: ' + await a.ev(amounts));
  a.ok(await a.ev(`JSON.stringify(ST().log)===${JSON.stringify(v52log)}`), 'журнал v52 сохранён как есть');
  a.ok(await a.ev(`(()=>{const L=ST().items.chicken.lots.slice().sort(STOCK.fefo); return L.length===1&&L[0].g===250&&L[0].exp==="${d5}"})()`), 'съеденное в v52 списано по FEFO: осталась партия с дальним сроком');
  a.ok(await a.ev(`(()=>{const L=ST().items.tvorog.lots; return L.length===2&&L.every(l=>l.exp==="${d9}")&&stG("tvorog")===650})()`), 'покупка в v52 стала новой партией; срок, поставленный в v52 на продукт, — на все его партии');
  a.ok(await a.ev(`ST().items.tuna.lots.length===1&&ST().items.tuna.lots[0].exp==="${d1}"&&ST().items.egg.lots.length===0`), 'новый продукт из v52 — одна партия со сроком; обнулённый — без партий');
  const s3 = await a.ev('commit(false), JSON.stringify(ROOT.accounts)'); await a.go(NEW);
  a.ok(await a.ev('JSON.stringify(ROOT.accounts)') === s3, 'после сверки повторный запуск ничего не меняет');
  // дальше в новой версии всё работает по партиям
  await a.ev('(()=>{stTakeP("chicken",100,"Съел: Обед"); commit(false)})()');
  a.ok(await a.ev('stG("chicken")===150&&ST().log.slice(-1)[0].lots.length===1'), 'после сверки расход идёт по партиям');

  // 4. Резервные копии в обе стороны
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(exp52)}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  await health('копия из v52'); a.ok(await a.ev(amounts) === want, 'копия из v52: остатки и сроки как в ней');
  const exp4 = await a.ev('exportText()');
  await a.go(OLD);
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(exp4)})})()`); await a.sleep(150);
  a.ok(/более новой версии/.test(await a.ev('document.getElementById("bkMsg").innerText')), 'v52 предупреждает о копии из новой версии');
  await a.ev('document.querySelector("#bkMsg [data-act=bkok]").click()'); await a.sleep(300);
  a.ok(await a.ev(`S.schema===4&&stG("chicken")===${v52.chicken[0]}&&!!ST().items.chicken.lots`), 'v52 загрузила копию новой версии, партии сохранились');

  // 5. Синхронизация через облако: новая ↔ прежняя
  await a.ev(`localStorage.clear(); localStorage.setItem("mock_on","1"); localStorage.setItem("ration_v2", ${JSON.stringify(mig)})`);
  await a.go(NEW); await a.sleep(800);
  a.ok(await a.ev('syncState') === 'saved' && await a.ev('JSON.parse(localStorage.getItem("mock_cloud")).accounts.acook.state.schema') === 4, 'в облаке — данные схемы 4');
  await a.ev('(()=>{const c=localStorage.getItem("mock_cloud"); localStorage.clear(); localStorage.setItem("mock_on","1"); localStorage.setItem("mock_cloud",c)})()');
  await a.go(OLD); await a.sleep(800);
  a.ok(await a.ev('S.schema===4&&stG("chicken")===500'), 'v52 получила данные из облака');
  await a.ev('(()=>{stTake("chicken",120,"Съел: Ужин"); commit(false)})()'); await a.sleep(1200);
  await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(mig)})`);
  await a.go(NEW); await a.sleep(800);
  await health('после синхронизации с v52');
  a.ok(await a.ev(`stG("chicken")===380&&ST().items.chicken.lots.length===2&&ST().items.chicken.lots.some(l=>l.g===80&&l.exp==="${d1}")`), 'правка v52 из облака: 120 г списаны с ближайшей партии');
  // облако со схемой 3 (v52 с данными до партий новее облака) → новая версия обновляет и сохраняет копию
  await a.ev(`(()=>{const c=localStorage.getItem("mock_cloud"); localStorage.clear(); localStorage.setItem("mock_on","1"); localStorage.setItem("mock_cloud",c);
    const r=JSON.parse(${JSON.stringify(mig)}); Object.values(r.accounts).forEach(x=>{x.state.schema=3; Object.values(x.state.stock.items).forEach(it=>delete it.lots)}); r.updatedAt=Date.now()+1e7; localStorage.setItem("ration_v2",JSON.stringify(r))})()`);
  await a.go(OLD); await a.sleep(800);
  a.ok(await a.ev('JSON.parse(localStorage.getItem("mock_cloud")).accounts.acook.state.schema') === 3, 'v52 отправила в облако данные схемы 3');
  await a.ev(`(()=>{const c=localStorage.getItem("mock_cloud"); localStorage.clear(); localStorage.setItem("mock_on","1"); localStorage.setItem("mock_cloud",c); localStorage.setItem("ration_v2", ${JSON.stringify(mig)})})()`);
  await a.go(NEW); await a.sleep(800);
  await health('облако со схемой 3');
  a.ok(await a.ev('Object.keys(localStorage).some(k=>k.startsWith("ration_v2_before_schema4_")&&JSON.parse(localStorage.getItem(k)).src==="cloud")'), 'перед обновлением данных из облака — копия на телефоне');
  a.ok(await a.ev('stG("chicken")===500&&ST().items.chicken.lots.length===1'), 'данные без партий: остаток стал одной партией');
  await a.ev('commit(false)'); await a.sleep(1200);
  a.ok(await a.ev('JSON.parse(localStorage.getItem("mock_cloud")).accounts.acook.state.schema') === 4, 'в облако ушли обновлённые данные');
};
