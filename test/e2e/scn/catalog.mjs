// Этап 1: единый каталог продуктов в приложении. Миграция старых данных (схема 0/1 → 2), импорт и экспорт, несколько аккаунтов,
// числа приложения до и после, откат через копию на телефоне.
import fs from 'node:fs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const CUR = +fs.readFileSync(new URL('../../../index.html', import.meta.url), 'utf8').match(/const SCHEMA=(\d+)/)[1]; // текущая схема данных
const { build, ID } = require('../../fixtures/legacy.js'), CAT = require('../../lib/catalog.js')();
export default async a => {
  const SEED = JSON.parse(fs.readFileSync(process.env.SEED, 'utf8')), LEG = build(SEED, CAT), RAW = JSON.stringify(LEG);
  // числа приложения на старых данных без миграции (чтобы сравнить)
  const NUMS = `(()=>{const R=v=>Math.round(v*10)/10; return {days:[0,1,2,3,4,5,6].map(d=>dayTotal(d).map(R)), shop:(()=>{const n=shopNeed(), o={}; Object.keys(n).forEach(id=>{const c=PRODUCTS.canon(window.__M||S,id); o[c]=R((o[c]||0)+n[id])}); return Object.keys(o).sort().map(k=>k+"="+o[k])})(),
    dishes:S.dishes.map(d=>sumItems(d.items).map(R)), stock:(()=>{const o={}; Object.keys(ST().items).forEach(id=>{const c=PRODUCTS.canon(window.__M||S,id); o[c]=R((o[c]||0)+stG(id))}); return Object.keys(o).sort().map(k=>k+":"+o[k])})()}})()`;
  const oldNums = async acc => a.ev(`(()=>{const keepR=ROOT, keepS=S; const st=fix(JSON.parse(${JSON.stringify(RAW)}).accounts.${acc}.state); window.__M=ROOT.accounts.${acc}.state; S=st;
    const out=${NUMS}; S=keepS; window.__M=null; return out})()`);

  // 1. Первый запуск на старых данных
  await a.go(); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await a.go();
  a.ok(await a.ev('migFail.length===0'), 'миграция без ошибок: ' + await a.ev('JSON.stringify(migFail)'));
  a.ok(await a.ev('Object.values(ROOT.accounts).every(x=>x.state.schema==='+CUR+')'), 'оба аккаунта на текущей схеме');
  const snapKey = await a.ev('Object.keys(localStorage).find(k=>k.startsWith("ration_v2_before_schema'+CUR+'_"))');
  a.ok(snapKey && await a.ev(`JSON.parse(localStorage.getItem(${JSON.stringify(snapKey)})).data===${JSON.stringify(RAW)}`), 'копия до обновления — байт в байт');
  const mig = await a.ev('JSON.stringify(S.prodMig)');
  a.ok(/"from":"pmigoat01","to":"c_oats"/.test(mig) && /"keep":"c_quark","drop":"pmigqk002"/.test(mig), 'переименование и автообъединение: ' + mig);
  a.ok(await a.ev(`!P("${ID.QK}")||P("${ID.QK}").id==="c_quark"`) && await a.ev(`P("${ID.OAT}").id==="c_oats"`), 'старые ID находят продукт');
  a.ok(await a.ev('PRODUCTS.checkAlias(S,CATALOG).length===0'), 'таблица старых ID без ошибок');
  a.ok(await a.ev(`PRODUCTS.findIds(S,["${ID.OAT}","${ID.QK}"]).length===0`), 'старые ID нигде не остались');
  // числа приложения те же
  const before = await oldNums('aold'), after = await a.ev(NUMS);
  for (const k of Object.keys(before)) a.ok(JSON.stringify(before[k]) === JSON.stringify(after[k]), `числа «${k}» изменились:\n      было  ${JSON.stringify(before[k]).slice(0, 400)}\n      стало ${JSON.stringify(after[k]).slice(0, 400)}`);
  a.ok(await a.ev('stG("c_oats")===430&&stG("c_quark")===750&&ST().items.c_quark.exp==="2026-12-20"&&ST().items.c_oats.min===200'), 'запасы: остатки, срок, минимум');
  a.ok(await a.ev(`ST().log.length===${LEG.accounts.aold.state.stock.log.length}`), 'журнал запасов полностью');
  a.ok(await a.ev('S.rcMap["koelln haferflocken"]==="c_oats"&&P("c_oats").code==="4000417020004"&&P("c_oats").price.eur===1.29'), 'чек, штрихкод и цена овсянки');
  a.ok(await a.ev('PRODUCTS.findDups(S,CATALOG).length') >= 4, 'неоднозначные остались в «Возможных дублях»');
  // второй аккаунт: своя нормализация, данные первого не задеты
  a.ok(await a.ev(`ROOT.accounts.afrd.state.products.some(p=>p.id==="c_oats"&&p.name==="Овсянка")&&ROOT.accounts.afrd.state.stock.items.c_oats.g===1000`), 'второй аккаунт обновлён отдельно');
  a.ok(await a.ev('ROOT.accounts.afrd.state.products.length') === LEG.accounts.afrd.state.products.length, 'у второго ничего не объединилось');

  // 2. Повторный запуск — без изменений
  await a.ev('commit(false)'); const st1 = await a.ev('JSON.stringify(ROOT.accounts)'); await a.go();
  a.ok(st1 === await a.ev('JSON.stringify(ROOT.accounts)'), 'повторный запуск ничего не меняет');

  // 3. Экспорт → импорт; копия одного аккаунта; старый файл
  const all = await a.ev('exportText("all")'), one = await a.ev('exportText("one")');
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(all)}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  a.ok(st1 === await a.ev('JSON.stringify(ROOT.accounts)'), 'экспорт → импорт: те же данные');
  const oldFile = JSON.stringify({ app: 'moy-racion', v: 2, exportedAt: '2026-11-11T10:00:00Z', root: LEG });
  await a.ev(`localStorage.clear()`); await a.go();
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(oldFile)}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  a.ok(await a.ev('migFail.length===0&&Object.values(ROOT.accounts).every(x=>x.state.schema==='+CUR+')'), 'старый файл v2 загружен и обновлён');
  // без отметок времени миграции (когда объединено) — остальное должно совпасть
  // то, что меняет миграция (меню на дни пересобирается при сохранении и зависит от даты — его не сравниваем;
  // продукты, которые подбор меню добавил сам, тоже); без отметок времени объединения
  const strip = `JSON.stringify(Object.fromEntries(Object.entries(ROOT.accounts).map(([k,v])=>{const s=v.state, ids=new Set(JSON.parse(${JSON.stringify(JSON.stringify(Object.fromEntries(Object.entries(LEG.accounts).map(([k, v]) => [k, v.state.products.map(p => p.id)]))))})[k]||[]);
    return [k,{products:s.products.filter(p=>ids.has(p.id)||ids.has(Object.keys(s.alias||{}).find(o=>s.alias[o]===p.id))),alias:s.alias,stock:Object.assign({},s.stock,{used:undefined}),rcMap:s.rcMap,shop:s.shop,slots:s.slots,dishes:s.dishes,extras:s.extras,mplan:s.mplan,mtpl:s.mtpl,plans:s.plans,noBuy:s.noBuy,pantry:s.pantry,weights:s.weights.length,schema:s.schema}]})),(k,v)=>k==="at"?undefined:v)`;
  const viaFile = await a.ev(strip);
  await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await a.go();
  a.ok(viaFile === await a.ev(strip), 'из старого файла — то же, что при обновлении на телефоне');
  // один аккаунт из старой копии — добавить к существующим; остальные не меняются
  const oneOld = JSON.stringify({ app: 'moy-racion', v: 2, root: { v: 2, active: 'aold', accounts: { aold: LEG.accounts.aold } } });
  const others = await a.ev('JSON.stringify(ROOT.accounts)');
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(oneOld)}); document.querySelector("#bkMsg [data-act=bkok_add]").click()})()`); await a.sleep(300);
  a.ok(await a.ev('Object.keys(ROOT.accounts).length===3&&S.schema==='+CUR+'&&P("c_oats").name==="Овсянка Kölln"&&migFail.length===0'), 'старый аккаунт добавлен и обновлён');
  a.ok(await a.ev(`JSON.stringify({aold:ROOT.accounts.aold,afrd:ROOT.accounts.afrd})`) === JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(others)).filter(([k]) => k !== '_'))), 'прежние аккаунты не изменились');

  // 4. Сбой проверки миграции: данные аккаунта остаются прежними
  const fail = await a.ev(`(()=>{const keep=PRODUCTS.stockFacts; PRODUCTS.stockFacts=(s,m)=>m?{x:1}:{y:2};
    const r=fixRoot(JSON.parse(${JSON.stringify(RAW)})); PRODUCTS.stockFacts=keep; const st=r.accounts.aold.state;
    return {schema:st.schema||0, oat:st.products.some(p=>p.id==="${ID.OAT}"), fail:migFail.slice()}})()`);
  a.ok(fail.schema === 0 && fail.oat && fail.fail.length === 2 && fail.fail.every(f => /каталог продуктов: запасы/.test(f)), 'ошибка проверки — данные не тронуты: ' + JSON.stringify(fail));
  await a.ev('migFail=[]');

  // 5. Откат: копия до обновления возвращается (и снова обновляется так же)
  await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await a.go();
  await a.ev('commit(false)'); const migrated = await a.ev(strip);
  await a.ev('(()=>{S.weights=[]; commit(false); mode="today";tab="goal";gPage="backup";render()})()'); await a.sleep(200);
  await a.ev('[...document.querySelectorAll("[data-act=snap_ask]")].find(b=>b.closest(".row,.cell,div").innerText.includes("до новой версии")).click()'); await a.sleep(100);
  await a.ev('document.querySelector("[data-act=snap_ok]").click()'); await a.sleep(300);
  a.ok(migrated === await a.ev(strip), 'после возврата данные как сразу после обновления (веса вернулись)');
  a.ok(await a.ev(`(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith("ration_v2_before_schema${CUR}_")); return JSON.parse(localStorage.getItem(k)).data===${JSON.stringify(RAW)}})()`), 'исходная копия по-прежнему на телефоне');

  // 6. Экран «Возможные дубли»: сравнение, объединение, разделение, «это разные продукты», привязка к справочнику
  await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await a.go();
  await a.ev('(()=>{mode="food";tab="products";render()})()'); await a.sleep(150);
  a.ok(/Возможные дубли: \d/.test(await a.ev('document.querySelector("[data-act=dup_open]")?.innerText||""')), 'на странице «Продукты» есть «Возможные дубли»');
  await a.click('[data-act=dup_open]'); await a.shot('dups', true);
  const pairs = await a.ev('[...document.querySelectorAll("[data-act=dup_pair]")].map(b=>b.innerText.replace(/\\n/g," · "))');
  a.log('пары:', pairs.join(' | '));
  a.ok(pairs.length >= 4 && pairs.some(p => /Один и тот же продукт справочника · расхождений/.test(p)) && pairs.some(p => /штрихкод/.test(p)) && pairs.some(p => /Похож на продукт справочника/.test(p)), 'все виды пар показаны с причиной');
  a.ok((await a.ev('[...document.querySelectorAll(".row .n")].map(x=>x.innerText).join("|")')).includes('←'), 'автообъединение при обновлении показано как «Объединённые»');
  // скир: расхождения видны
  await a.ev(`document.querySelector('[data-act=dup_pair][data-b="${ID.SK}"],[data-act=dup_pair][data-a="${ID.SK}"]').click()`); await a.sleep(200);
  const bad = await a.ev('[...document.querySelectorAll(".dup-r.bad .dup-l")].map(x=>x.innerText)');
  a.ok(['Название', 'КБЖУ', 'Своя цена', 'Дома'].every(l => bad.some(x => x.startsWith(l))) && !bad.some(x => x.startsWith('Штрихкод')), 'расхождения подсвечены (штрихкод есть только у одного — не расхождение): ' + bad.join(', '));
  await a.shot('pair', true);
  await a.ev('commit(false)'); const pre = await a.ev('JSON.stringify(S)');
  await a.ev(`document.querySelector('[data-act=dup_main][data-v="${ID.SK}"]').click()`); await a.sleep(100);
  await a.click('[data-act=dup_merge]');
  a.ok(await a.ev(`P("c_skyr").name==="Skyr Natur Milbona"&&P("c_skyr").kcal===66&&!S.products.some(p=>p.id==="${ID.SK}")&&stG("c_skyr")===1350&&ST().items.c_skyr.exp==="2026-12-22"`), 'объединено: значения выбранного, остатки сложены, срок ближайший');
  a.ok(await a.ev(`P("c_skyr").merged.some(m=>m.id==="c_skyr"&&m.price.eur===1.49&&m.stock.c_skyr.exp==="2026-12-22"&&m.stock["${ID.SK}"].exp==="2026-12-28")`), 'второй продукт и оба срока сохранены в истории');
  a.ok(await a.ev('Object.keys(localStorage).some(k=>k.startsWith("ration_v2_before_merge_"))'), 'перед объединением — копия на телефоне');
  a.ok(/Объединено/.test(await a.ev('document.getElementById("sheetBody").innerText')), 'сообщение об объединении');
  // карточка продукта показывает историю
  await a.ev('(()=>{closeSheet(); sheetProduct("c_skyr")})()'); await a.sleep(150);
  a.ok(/Объединён с: «/.test(await a.ev('document.getElementById("sheetBody").innerText')) && /Штрихкоды|4056489000011/.test(await a.ev('JSON.stringify(P("c_skyr"))')), 'в карточке продукта видно, с чем объединён');
  // разделить: всё как было, байт в байт (кроме записи об объединении)
  await a.ev('(()=>{closeSheet(); sheetDups()})()'); await a.sleep(100);
  const ui = await a.ev('S.prodUndo.length-1');
  await a.ev(`document.querySelector('[data-act=dup_undo][data-i="${ui}"]').click()`); await a.sleep(300);
  a.ok(await a.ev(`(()=>{const s=clone(S); s.prodUndo=JSON.parse(${JSON.stringify(pre)}).prodUndo; return JSON.stringify(s)})()`) === pre, 'разделение вернуло данные и все ссылки байт в байт');
  // разделить нельзя, если запасы этого продукта менялись после
  await a.ev(`(()=>{const pl=dupPlan("c_skyr","${ID.SK}",null); const u=PRODUCTS.merge(S,pl.keep,pl.drop,CATALOG,{}); S.prodUndo.push(u); stPut("c_skyr",100,"Покупка"); commit(false); sheetDups()})()`); await a.sleep(100);
  await a.ev(`document.querySelector('[data-act=dup_undo][data-i="${ui}"]').click()`); await a.sleep(200);
  a.ok(/менялись: запасы/.test(await a.ev('document.getElementById("dupMsg").innerText')) && await a.ev(`!S.products.some(p=>p.id==="${ID.SK}")`), 'после изменений разделение отказывает и объясняет почему, данные не тронуты');
  // «Это разные продукты»
  await a.ev(`(()=>{ctx={dup:{a:"${ID.PUD1}",b:"${ID.PUD2}",main:null}}; sheetDupPair()})()`); await a.sleep(100);
  await a.click('[data-act=dup_nd]');
  a.ok(await a.ev(`!dupList().some(d=>[d.a,d.b].includes("${ID.PUD1}"))&&S.products.some(p=>p.id==="${ID.PUD2}")`), '«Это разные продукты»: пара скрыта, ничего не объединено');
  // банан: привязать к справочнику
  await a.ev(`(()=>{ctx={dup:{a:"c_banana",b:"${ID.BAN}",main:null}}; sheetDupPair()})()`); await a.sleep(100);
  await a.shot('link', true);
  await a.click('[data-act=dup_merge]');
  a.ok(await a.ev(`P("c_banana")&&P("c_banana").catId==="c_banana"&&P("${ID.BAN}").id==="c_banana"&&PRODUCTS.checkAlias(S,CATALOG).length===0`), 'свой банан привязан к справочнику, старый ID ведёт на него');
  // сканер находит продукт по любому из штрихкодов
  await a.ev(`(()=>{const pl=dupPlan("${ID.DUMP1}","${ID.DUMP2}",null); P(pl.keep).code="4011111111116"; P(pl.drop).code="4022222222225"; PRODUCTS.merge(S,pl.keep,pl.drop,CATALOG,{}); commit(false)})()`);
  a.ok(await a.ev('S.products.filter(p=>PRODUCTS.codesOf(p).includes("4022222222225")).length===1&&S.products.filter(p=>PRODUCTS.codesOf(p).includes("4011111111116")).length===1'), 'оба штрихкода ведут на один продукт');
  // удаление продукта: старые ID, которые вели на него, убираются — битых ссылок в таблице нет
  await a.ev('(()=>{sheetProduct("c_banana")})()'); await a.sleep(100); await a.click('[data-act=delprod]'); await a.click('[data-act=delok]');
  a.ok(await a.ev(`!S.products.some(p=>p.id==="c_banana")&&!S.alias["${ID.BAN}"]&&PRODUCTS.checkAlias(S,CATALOG).length===0`), 'после удаления продукта таблица старых ID без битых ссылок');
  a.ok(await a.ev('document.documentElement.scrollWidth<=innerWidth'), 'без горизонтальной прокрутки');

  // 7. История объединения (обе записи запасов, сроки, журнал по исходным продуктам) переживает перезапуск, экспорт и импорт
  await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await a.go();
  const src = await a.ev(`JSON.stringify({k:ST().items.c_skyr, d:ST().items["${ID.SK}"]})`);
  await a.ev(`(()=>{mode="food";tab="products";render(); ctx={dup:{a:"c_skyr",b:"${ID.SK}",main:null}}; sheetDupPair()})()`); await a.sleep(100);
  await a.click('[data-act=dup_merge]');
  const H = `JSON.stringify({h:P("c_skyr").merged.slice(-1)[0].stock, log:ST().log.filter(l=>l.pid0==="${ID.SK}").map(l=>[l.t,l.d,l.why]), item:ST().items.c_skyr})`;
  const h0 = await a.ev(H), o = JSON.parse(src), h = JSON.parse(h0);
  a.ok(JSON.stringify(h.h) === JSON.stringify({ c_skyr: o.k, [ID.SK]: o.d }) && h.h.c_skyr.exp !== h.h[ID.SK].exp && h.log.length === 1, 'обе исходные записи запасов и журнал второго продукта сохранены');
  await a.go(); a.ok(await a.ev(H) === h0, 'после перезапуска то же');
  const exp = await a.ev('exportText("all")'); await a.ev('localStorage.clear()'); await a.go();
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(exp)}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  a.ok(await a.ev(H) === h0, 'после экспорта и импорта резервной копии то же');
};
