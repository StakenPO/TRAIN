// Этап 2: единые рецепты в приложении. Миграция старых данных (схемы 0 и 2 → 3), КБЖУ и ссылки до и после,
// своя версия блюда из базы через экран, правка своего блюда, перезапуск, экспорт и импорт, изоляция аккаунтов, удаление, отчёт о дублях.
import fs from 'node:fs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build } = require('../../fixtures/legacy-recipes.js');
export default async a => {
  const SEED = JSON.parse(fs.readFileSync(process.env.SEED, 'utf8')), LEG = build(SEED), RAW = JSON.stringify(LEG);
  const PROD = `(st=>id=>PRODUCTS.own(st,id)||PRODUCTS.ownOrCat(st,id)||CATALOG.find(c=>c.id===PRODUCTS.canon(st,id)))`;
  // КБЖУ рецептов и ссылки на старых данных без миграции (fix — как при загрузке) и на текущих
  const OLDF = acc => `(()=>{const st=fix(JSON.parse(${JSON.stringify(RAW)}).accounts.${acc}.state); return {f:RCP.facts(DISHDB,st,${PROD}(st)), u:RCP.unresolved(DISHDB,st).map(x=>x.id)}})()`;
  const NOWF = acc => `(()=>{const st=ROOT.accounts.${acc}.state; return {f:RCP.facts(DISHDB,st,${PROD}(st)), u:RCP.unresolved(DISHDB,st).map(x=>x.id)}})()`;
  const base0 = await (async () => { await a.go(); return a.ev('JSON.stringify({db:DISHDB,menu:MENU.DISHES})') })();

  // 1. Миграция старых данных: «Повар» со схемы 0 (через каталог продуктов), «Друг» со схемы 2
  await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await a.go();
  a.ok(await a.ev('migFail.length===0'), 'миграция без ошибок: ' + await a.ev('JSON.stringify(migFail)'));
  a.ok(await a.ev('Object.values(ROOT.accounts).every(x=>x.state.schema===SCHEMA&&x.state.recMeta&&typeof x.state.recMeta==="object")'), 'оба аккаунта на текущей схеме');
  a.ok(await a.ev('Object.keys(localStorage).some(k=>k.startsWith("ration_v2_before_schema"+SCHEMA+"_"))'), 'копия до обновления');
  a.ok(await a.ev('ROOT.accounts.acook.state.products.some(p=>p.id==="c_oats")&&ROOT.accounts.acook.state.dishes.find(d=>d.id==="d3").items[0].pid==="c_oats"'), 'шаг каталога продуктов тоже прошёл (схема 0 → 3)');
  for (const acc of ['acook', 'afrd']) {
    const o = await a.ev(OLDF(acc)), n = await a.ev(NOWF(acc));
    const keys = Object.keys(o.f), diff = keys.filter(k => JSON.stringify(o.f[k]) !== JSON.stringify(n.f[k]));
    a.log(acc, "рецептов", keys.length, "битых", n.u.length);
    a.ok(keys.length >= 190 && !diff.length && Object.keys(n.f).length === keys.length, `${acc}: КБЖУ всех ${keys.length} рецептов до и после совпадают${diff.length ? ': ' + diff.slice(0, 5).join(', ') : ''}`);
    a.ok(JSON.stringify(o.u) === JSON.stringify(n.u), `${acc}: битые ссылки на рецепты те же, что были: ${JSON.stringify(n.u)}`);
  }
  a.ok(JSON.stringify((await a.ev(NOWF('acook'))).u) === '["z999"]', 'единственная битая ссылка — z999, она была и до миграции');
  a.ok(await a.ev(`Object.values(ROOT.accounts).every(x=>RCP.missingProducts(DISHDB,x.state,${PROD}(x.state)).length===0)`), 'все ингредиенты всех рецептов находят продукт');
  a.ok(await a.ev(`JSON.stringify({db:DISHDB,menu:MENU.DISHES})`) === base0, 'база рецептов не изменилась');
  const dishesBefore = JSON.stringify(LEG.accounts.afrd.state.dishes);
  a.ok(await a.ev('JSON.stringify(ROOT.accounts.afrd.state.dishes)') === dishesBefore, 'свои блюда не переписаны');
  // числа рациона те же
  const days = `[0,1,2,3,4,5,6].map(d=>dayTotal(d).map(v=>Math.round(v*10)/10))`;
  const d0 = await a.ev(`(()=>{const k=S; S=fix(JSON.parse(${JSON.stringify(RAW)}).accounts.acook.state); S.alias=ROOT.accounts.acook.state.alias; const o=${days}; S=k; return o})()`);
  a.ok(JSON.stringify(d0) === JSON.stringify(await a.ev(days)), 'итоги дней рациона те же');
  const st1 = await a.ev('commit(false), JSON.stringify(ROOT.accounts)'); await a.go();
  a.ok(st1 === await a.ev('JSON.stringify(ROOT.accounts)'), 'повторный запуск ничего не меняет');

  // 2. Своя версия блюда из базы через экран
  const z1 = await a.ev('JSON.stringify(DISHDB.find(d=>d.id==="z1"))');
  await a.ev('(()=>{mode="food";tab="dishes";render(); sheetDbDish("z1")})()'); await a.sleep(150);
  const pmId = await a.ev('DISHDB.find(d=>d.prep&&d.prep.portion).id');
  await a.ev(`sheetDbDish("${pmId}")`); await a.sleep(100);
  a.ok(/готовая ≈ \d+ г/.test(await a.ev('document.querySelector(".sheet")?.innerText||document.body.innerText')), 'в карточке Meal prep — вес готовой порции');
  await a.ev('closeSheet(); sheetDbDish("z1")'); await a.sleep(100);
  a.ok(!/готовая ≈/.test(await a.ev('document.body.innerText')), 'где вес неизвестен — не показывается');
  a.ok(/Сделать свою версию/.test(await a.ev('document.querySelector("[data-act=rc_ver]")?.innerText||""')), 'в карточке блюда базы — «Сделать свою версию»');
  await a.shot('base', true);
  await a.click('[data-act=rc_ver]');
  const ver = await a.ev('editDish&&editDish.id');
  a.ok(ver && await a.ev('editDish.name').then(n => n.startsWith('Моё: ')), 'открылся редактор своей версии');
  a.ok(/Своя версия блюда «.+» из базы/.test(await a.ev('document.body.innerText')), 'в редакторе видно, от какого блюда версия');
  a.ok(await a.ev(`S.recMeta["${ver}"].base==="z1"&&RCP.versionsOf(S,"z1").length===1`), 'версия связана с исходным');
  a.ok(await a.ev(`(()=>{const v=S.dishes.find(d=>d.id==="${ver}"), z=DISHDB.find(d=>d.id==="z1"); return v.items.length===z.items.length&&v.items.every((it,i)=>it.g===z.items[i][1]&&findOwn(z.items[i][0])===P(it.pid))})()`), 'состав скопирован с теми же граммами и продуктами');
  a.ok(/Обжарить|Залейте|Смешайте|[А-Я]/.test(await a.ev('editDish.steps')), 'шаги приготовления скопированы');
  // правка версии: граммы, вес готовой порции, сохранить
  await a.ev(`(()=>{const i=document.querySelector(".dg"); i.value=String(+i.value+40); i.dispatchEvent(new Event("input",{bubbles:true})); const c=document.getElementById("dCooked"); c.value="420"; c.dispatchEvent(new Event("input",{bubbles:true}))})()`);
  await a.shot('edit', true);
  await a.click('[data-act=dsave]');
  a.ok(await a.ev(`S.dishes.find(d=>d.id==="${ver}").items[0].g===DISHDB.find(d=>d.id==="z1").items[0][1]+40&&S.recMeta["${ver}"].cookedG===420`), 'версия сохранена с новыми граммами и весом готовой порции');
  a.ok(await a.ev('JSON.stringify(DISHDB.find(d=>d.id==="z1"))') === z1 && await a.ev(`JSON.stringify({db:DISHDB,menu:MENU.DISHES})`) === base0, 'исходный рецепт и вся база не изменились');
  a.ok(await a.ev(`(()=>{const v=dishById("my:${ver}"), z=dishById("z1"); return recMac(v)[0]>recMac(z)[0]&&RCP.find(DISHDB,S,"my:${ver}").cookedG===420})()`), 'КБЖУ версии свои, исходного — прежние');
  // повторно: открывается та же версия, новая не создаётся
  await a.ev('(()=>{sheetDbDish("z1")})()'); await a.sleep(100);
  a.ok(/Открыть мою версию/.test(await a.ev('document.querySelector("[data-act=rc_ver]").innerText')), 'карточка показывает, что версия уже есть');
  await a.click('[data-act=rc_ver]');
  a.ok(await a.ev(`editDish.id==="${ver}"&&RCP.versionsOf(S,"z1").length===1`), 'открылась та же версия, вторая не создана');
  await a.click('[data-act=dback]');
  // правка обычного своего блюда сохраняет его сведения
  await a.ev(`(()=>{editDish=clone(S.dishes.find(d=>d.id==="d1")); render()})()`); await a.sleep(100);
  await a.ev(`(()=>{const c=document.getElementById("dCooked"); c.value="380"; c.dispatchEvent(new Event("input",{bubbles:true}))})()`); await a.click('[data-act=dsave]');
  a.ok(await a.ev('S.recMeta.d1.cookedG===380&&S.dishes.find(d=>d.id==="d1").name==="Курица с рисом по-моему"&&!("cookedG" in S.dishes.find(d=>d.id==="d1"))'), 'своё блюдо: вес готовой порции в сведениях, само блюдо в прежнем формате');

  // 3. Перезапуск, экспорт и импорт
  const keep = `JSON.stringify({d:S.dishes,m:S.recMeta,f:S.favRec,x:S.dislike})`, k0 = await a.ev(keep);
  await a.go(); a.ok(await a.ev(keep) === k0, 'после перезапуска то же');
  const exp = await a.ev('exportText("all")'); await a.ev('localStorage.clear()'); await a.go();
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(exp)}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  a.ok(await a.ev(keep) === k0, 'после экспорта и импорта то же');
  const one = await a.ev('exportText("one")'); // для шага 6

  // 4. Изоляция аккаунтов
  const cook = await a.ev('JSON.stringify(ROOT.accounts.acook)');
  await a.ev('(()=>{ROOT.active="afrd"; S=ROOT.accounts.afrd.state; commit(false); mode="food";tab="dishes";render()})()');
  a.ok(await a.ev('RCP.versionsOf(S,"z1").length===0&&RCP.find(DISHDB,S,"my:d1").name==="Салат друга"'), 'у второго аккаунта нет чужой версии, my:d1 — своё');
  await a.ev('(()=>{sheetDbDish("z1")})()'); await a.sleep(100); await a.click('[data-act=rc_ver]'); await a.click('[data-act=dsave]');
  a.ok(await a.ev('RCP.versionsOf(S,"z1").length===1'), 'второй аккаунт сделал свою версию');
  a.ok(await a.ev('JSON.stringify(ROOT.accounts.acook)') === cook, 'данные первого аккаунта не изменились');
  await a.ev('(()=>{ROOT.active="acook"; S=ROOT.accounts.acook.state; commit(false)})()');

  // 5. Удаление своего блюда: ссылки на него убираются, сами варианты рациона остаются
  await a.ev('(()=>{S.favRec.push("my:d1"); mode="food";tab="dishes"; editDish=clone(S.dishes.find(d=>d.id==="d1")); render()})()'); await a.sleep(100);
  const variants = await a.ev('S.slots.reduce((n,s)=>n+s.variants.length,0)');
  await a.click('[data-act=ddel]'); await a.click('[data-act=ddelok]');
  a.ok(await a.ev('!S.dishes.some(d=>d.id==="d1")&&!S.favRec.includes("my:d1")&&!S.recMeta.d1&&!S.slots.some(s=>s.variants.some(v=>v.dish==="d1"))'), 'удалено: избранное, сведения и связь вариантов убраны');
  a.ok(await a.ev('S.slots.reduce((n,s)=>n+s.variants.length,0)') === variants, 'варианты рациона на месте');
  // история: прошедшее дневное меню, план и шаблон из запасов, контейнер готовой еды — со ссылками на удаляемое блюдо d2
  const past = await a.ev('isoAdd(isoToday(),-1)');
  await a.ev(`(()=>{S.dayMenus["${past}"]={created:Date.now(),cost:1,meals:[{slot:"breakfast",dish:"my:d2",name:"Омлет",cost:1,items:[{pid:"egg",g:180}]},{slot:"lunch",dish:"z1",name:"Овсянка",cost:1,items:[{pid:"tvorog",g:150}]}]};
    RD().push({id:"rdhist",name:"Омлет впрок",dish:"my:d2",n:2,items:[["egg",180]],mac:[0,0,0,0],made:isoToday(),exp:isoAdd(isoToday(),2),skip:[]}); commit(false)})()`);
  a.ok(await a.ev('JSON.stringify(RCP.refs(S).filter(x=>x.id==="my:d2"||x.id==="d:d2").map(x=>x.where.split(".")[0]).sort())') === '["dayMenus","dislike","mtpl","stock"]', 'до удаления на d2 ссылаются меню, шаблон, контейнер, «не нравится»');
  const hist = `JSON.stringify({m:S.dayMenus["${past}"].meals.map(m=>[m.name,m.items]), t:S.mtpl.map(t=>t.days.map(d=>d.meals.map(m=>[m.name,m.items]))), p:S.mplan.days.map(d=>d.meals.map(m=>[m.name,m.src,m.items])), r:RD().map(b=>[b.name,b.n,b.items])})`;
  const h0 = await a.ev(hist);
  await a.ev('(()=>{mode="food";tab="dishes"; editDish=clone(S.dishes.find(d=>d.id==="d2")); render()})()'); await a.sleep(100);
  await a.click('[data-act=ddel]'); await a.click('[data-act=ddelok]');
  a.ok(await a.ev('JSON.stringify(RCP.unresolved(DISHDB,S).map(x=>x.id))') === '["z999"]', 'после удаления неразрешимых ссылок нет (z999 была битой до миграции): ' + await a.ev('JSON.stringify(RCP.unresolved(DISHDB,S))'));
  a.ok(await a.ev(hist) === h0, 'история не изменилась: названия, состав и количество в меню, плане, шаблоне и контейнерах');
  a.ok(await a.ev(`S.dayMenus["${past}"].meals[0].dish===null&&RD().find(b=>b.id==="rdhist").dish===null&&S.mtpl[0].days[0].meals[0].cid===null&&S.mplan.days[0].meals[0].cid===null`), 'ссылки на удалённые блюда обнулены, другие ссылки на месте');
  a.ok(await a.ev(`S.dayMenus["${past}"].meals[1].dish==="z1"&&S.mplan.days[0].meals[1].cid==="r:pm1"`), 'ссылки на существующие рецепты не тронуты');
  a.ok(await a.ev('(()=>{mode="food"; tab="stock"; stView="home"; render(); const t=document.body.innerText; return t.includes("Омлет впрок")})()'), 'контейнер готовой еды показывается');
  a.ok(await a.ev('viewPlan().includes("Шаблон")&&(()=>{const c=cookInfo({name:"Омлет",recipe:null}); return Array.isArray(c.steps)})()'), 'экран плана и «Как готовить» по записи истории работают');
  a.ok(await a.ev(`(()=>{try{dmBuild(todayIdx,dmAsLock("${past}")); return true}catch(e){return false}})()`), 'подбор меню с историей без ошибок');
  await a.go(); a.ok(await a.ev(hist) === h0 && await a.ev('RCP.unresolved(DISHDB,S).length') === 1, 'после перезапуска история та же');

  // 6. Импорт старой копии v2 и одного аккаунта в другой телефон
  const oldFile = JSON.stringify({ app: 'moy-racion', v: 2, root: LEG });
  await a.ev('localStorage.clear()'); await a.go();
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(oldFile)}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  a.ok(await a.ev('migFail.length===0&&Object.values(ROOT.accounts).every(x=>x.state.schema===SCHEMA)&&RCP.find(DISHDB,S,"my:d3").items[0][0]==="c_oats"'), 'старая копия v2 загружена и обновлена');
  const accs = await a.ev('JSON.stringify(ROOT.accounts)');
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(one)}); document.querySelector("#bkMsg [data-act=bkok_add]").click()})()`); await a.sleep(300);
  a.ok(await a.ev('Object.keys(ROOT.accounts).length===3&&RCP.versionsOf(S,"z1").length===1&&S.recMeta[RCP.versionsOf(S,"z1")[0].id].cookedG===420'), 'аккаунт из копии добавлен со своей версией и сведениями');
  a.ok(await a.ev(`JSON.stringify({acook:ROOT.accounts.acook,afrd:ROOT.accounts.afrd})`) === accs, 'прежние аккаунты не изменились');

  // 7. Дубли рецептов: только отчёт, ничего не скрыто
  const rep = await a.ev(`(()=>{const ci=PRODUCTS.catIndex(CATALOG), id=x=>{const p=findOwn(x)||CATALOG.find(c=>c.id===x); return p?PRODUCTS.ident(p,ci)||p.id:x}; const d=RCP.dupReport(DISHDB,S,id); return {n:d.length, kinds:d.reduce((o,x)=>(o[x.kind]=(o[x.kind]||0)+1,o),{}), list:d.map(x=>x.names.join(" = ")), db:DISHDB.length}})()`);
  a.log('дубли рецептов:', JSON.stringify(rep.kinds), rep.list.join(' | '));
  a.ok(rep.db === JSON.parse(base0).db.length, 'база не уменьшилась');
};
