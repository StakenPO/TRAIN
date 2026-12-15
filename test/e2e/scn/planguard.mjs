// Этап 6.2, исправления: 1) прежние планировщики не забирают дни принятого плана недели;
// 2) отмена приготовления ручной готовки возвращает связь: приёмы плана не остаются пустыми.
import fs from 'node:fs'; import { createRequire } from 'node:module'; import { INV, CLOCK } from './weekplan.mjs';
const { build } = createRequire(import.meta.url)('../../fixtures/legacy-recipes.js');
export default async a => {
  await a.send('Page.enable'); await a.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK });
  const RAW = JSON.stringify(build(JSON.parse(fs.readFileSync(process.env.SEED, 'utf8'))));
  const ACT = (act, data = {}) => a.ev(`(()=>{const b=document.createElement("button"); b.dataset.act=${JSON.stringify(act)}; Object.assign(b.dataset,${JSON.stringify(data)}); document.body.appendChild(b); b.click(); b.remove()})()`);
  const J = async e => JSON.parse(await a.ev(`JSON.stringify(${e})`));
  const load = async () => { await a.go(); await a.ev(INV) };
  const reset = async () => { await a.go(); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(RAW)})`); await load(); await a.ev('(()=>{S.dayMenus={}; S.mplan=null; S.stock.ready=[]; S.prep={ses:[],keep:{}}; S.stock.items={}; commit(false)})()') };
  const inv = async w => { const e = await J('__inv()'); a.ok(!e.length, w + ': ' + e.slice(0, 4).join('; ')) };
  const accept = async (o = '{}') => { await a.ev(`window.D=wpDraft(${o})`); const r = await J('wpAccept(D)'); a.ok(r.ok, 'план принят ' + JSON.stringify(r)) };
  const ST = 'JSON.stringify([S.dayMenus,S.prep,S.wplan,S.stock,needAhead(7)])', txt = () => a.ev('document.querySelector("#sheetBody")?document.querySelector("#sheet").innerText:""');
  const has = sel => a.ev(`!!document.querySelector('#sheet ${sel}')`), wd = k => a.ev(`String(wdOf(isoAdd(isoToday(),${k})))`);

  // ===== 1. Все команды прежних планировщиков на днях плана
  await reset(); await accept(); await a.ev('(()=>{const c=wpCells().find(c=>c.iso===isoAdd(isoToday(),2)&&c.slot==="breakfast"); wpSetMeal(c.iso,c.slot,ALLDB.find(d=>d.m==="b"&&d.id!==c.m.dish))})()');
  const s0 = await a.ev(ST);
  for (const [act, data, nm] of [['dm_make', { d: await wd(2) }, 'Новое меню на день'], ['dm_make', { d: await wd(0) }, 'Новое меню на сегодня'], ['dm_reset', { d: await wd(2) }, 'Обычный рацион'], ['wk_build', { ok: '1' }, 'Меню на неделю'], ['wk_reset', {}, 'Вернуть мой рацион']]) {
    await a.ev('closeSheet()'); await ACT(act, data); await a.sleep(150); const t = await txt(); a.ok(await a.ev(ST) === s0, `«${nm}»: план, закреплённое, готовки и резерв не изменились`);
    a.ok(/занят/i.test(t) && /Ничего не изменено/.test(t) && await has('[data-act=close].btn') && await has('[data-act=wp_manage]'), `«${nm}»: объяснение и выбор — оставить или управлять планом`); a.ok(!await has('[data-free]'), `«${nm}»: свободных дней нет — не предлагаются`) }
  await a.shot('guard', false);
  // запрет на уровне записи: даже прямой вызов не меняет дни плана
  await a.ev('closeSheet()'); await a.ev('(()=>{buildWeek("var"); buildWeek("home",isoToday()); wkReset(); wkIsos().forEach(i=>{dmStore(i,{cost:0,meals:[]}); rdReplan(i,["lunch"])}); commit(false)})()'); a.ok(await a.ev(ST) === s0, 'прямой вызов прежних функций дни плана не меняет');
  // черновик старого меню открыт раньше, чем принят план
  await a.ev('wpCancel()'); await ACT('dm_make', { d: await wd(1) }); a.ok(await has('[data-act=dm_ok]'), 'без плана «Новое меню на день» работает как раньше'); await accept(); const s1 = await a.ev(ST); await ACT('dm_ok'); a.ok(await a.ev(ST) === s1 && /занят/i.test(await txt()), 'открытый раньше черновик дня план не перезаписывает');
  // «Оставить как есть», управление, отмена с подтверждением и возвратом
  await a.click('#sheet [data-act=close].btn'); a.ok(await a.ev(ST) === s1, '«Оставить как есть» ничего не меняет'); await ACT('dm_make', { d: await wd(1) }); await a.click('#sheet [data-act=wp_manage]'); a.ok(/Готовки плана/.test(await txt()) && await has('[data-act=ses_open]') && await a.ev(ST) === s1, 'управление планом: видны его готовки, данные прежние'); await a.shot('manage', false);
  await a.click('#sheet [data-act=wp_cancel_ask]'); a.ok(await a.ev(ST) === s1 && /закреплённые/.test(await txt()), 'отмена сначала спрашивает и называет последствия'); await a.click('#sheet [data-act=wp_cancel]'); a.ok(await a.ev('!S.wplan&&!wkIsos().some(i=>DM(i))'), 'план отменён'); await inv('план отменён'); await ACT('undo'); a.ok(await a.ev('!!S.wplan') && await a.ev('JSON.stringify([S.dayMenus,S.prep,S.wplan,needAhead(7)])') === JSON.stringify((x => [x[0], x[1], x[2], x[4]])(JSON.parse(s1))), '«Отменить» возвращает план, закреплённое, готовки и резерв'); await inv('план возвращён');
  // план кончается раньше недели: свободные дни доступны, дни плана — нет
  await a.ev('localStorage.setItem("__off","4")'); await load(); const P0 = 'JSON.stringify([wkIsos().filter(wpDay).map(i=>S.dayMenus[i]),S.prep,S.wplan])', p0 = await a.ev(P0); a.ok(await a.ev('wkIsos().filter(wpDay).length') === 3, 'в плане осталось 3 дня');
  await ACT('dm_make', { d: await wd(5) }); a.ok(await has('[data-act=dm_ok]'), 'свободный день: старое меню доступно'); await a.ev('closeSheet()'); await ACT('wk_build', { ok: '1' }); a.ok(/свободные дни: 4/.test(await txt()), 'предложены 4 свободных дня'); await a.click('#sheet [data-free]'); await a.sleep(900); a.ok(await a.ev(P0) === p0 && await a.ev('wkIsos().filter(i=>!wpDay(i)&&DM(i)).length') === 4, 'меню собрано только на свободные дни'); await inv('смешанная неделя'); await a.ev('closeSheet()');
  await ACT('wk_reset'); await a.click('#sheet [data-free]'); a.ok(await a.ev(P0) === p0 && await a.ev('!wkIsos().some(i=>!wpDay(i)&&DM(i))'), '«Вернуть мой рацион» — только свободные дни'); await inv('рацион в свободных днях'); await a.ev('localStorage.removeItem("__off")');
  // без плана прежние кнопки работают как раньше
  await reset(); await ACT('wk_build'); await a.sleep(900); a.ok(await a.ev('wkIsos().every(i=>DM(i))'), 'без плана «Меню на неделю» собирает 7 дней'); await ACT('wk_reset'); a.ok(await a.ev('!wkIsos().some(i=>DM(i))') && !/занят/i.test(await txt()), 'без плана «Вернуть мой рацион» работает');

  // ===== 2. Отмена приготовления ручной готовки
  const MAN = (n, day) => a.ev(`(()=>{const d=ALLDB.find(x=>x.prep&&prepKeep(sesDishOf(x,${n})).days===3); PRP().ses.push({id:"man",date:isoAdd(isoToday(),${day}),at:1,dishes:[Object.assign(sesDishOf(d,${n}),{key:"mk"})]}); sesById("man").dishes[0].items.forEach(z=>{if(!z[1]) z[1]=ensureProd(z[0]); stPut(z[1],z[2]*${n}*3,"Покупка")}); commit(false)})()`);
  const cook = async n => { await ACT('ses_cook', { id: 'man', k: 'mk' }); if (n) await a.type('#ckN', String(n)); await a.click('[data-act=ck_ok]'); await a.ev('closeSheet()'); return a.ev('sesById("man").dishes[0].done.rd') };
  const uncook = async id => { await a.ev(`sheetRd("${id}")`); await a.click('#sheet [data-act=rd_uncook_ask]'); const t = await txt(); await a.click('#sheet [data-act=rd_uncook]'); return t };
  const CELLS = 'JSON.stringify(wpCells().filter(c=>c.m.bind&&c.m.bind.ses==="man").map(c=>[c.id,c.m.dish,c.m.short||null,!!c.m.ready,c.m.items]))', G = 'JSON.stringify(Object.entries(__g()).sort())', N = 'JSON.stringify(Object.entries(needAhead(7)).map(([k,v])=>[k,Math.round(v)]).filter(x=>x[1]).sort())';
  for (const [nm, k] of [['ровно', 0], ['меньше', 1], ['больше', 5]]) { await reset(); await MAN(3, 0); await accept(); const c0 = await a.ev(CELLS), g0 = await a.ev(G), n0 = await a.ev(N), f0 = await a.ev('JSON.stringify(__fresh())'); a.ok(JSON.parse(c0).length === 3, nm + ': три порции в плане');
    const id = await cook(k), t = await uncook(id); a.ok(/приёмы в плане недели сохранятся/.test(t), nm + ': предупреждение говорит о плане'); a.ok(await a.ev(CELLS) === c0, nm + ': приёмы снова за готовкой, пустых нет'); a.ok(await a.ev(G) === g0, nm + ': продукты вернулись один раз'); a.ok(await a.ev(N) === n0, nm + ': резерв тот же, что до приготовления'); a.ok(await a.ev('JSON.stringify(__fresh())') === f0, nm + ': остальные блюда не изменились'); await inv(nm);
    await ACT('rd_uncook', { id }); a.ok(await a.ev(G) === g0, nm + ': вторая отмена ничего не добавляет'); await load(); a.ok(await a.ev(CELLS) === c0, nm + ': после перезапуска связь на месте'); const id2 = await cook(0); a.ok(id2 !== id && await a.ev('wpCells().filter(c=>c.m.bind&&c.m.bind.ses==="man").every(c=>c.m.ready)'), nm + ': можно приготовить снова'); await inv(nm + ', снова') }
  // часть съедена: возвращаются только оставшиеся приёмы
  { await reset(); await MAN(3, 0); await accept(); const id = await cook(0); await ACT('eat', { k: 'dinner' }); a.ok(await a.ev(`rdById("${id}").n`) === 2, 'одна порция съедена'); await uncook(id); a.ok(await a.ev('sesById("man").dishes[0].n') === 2 && await a.ev('wpCells().filter(c=>c.m.bind&&c.m.bind.ses==="man").every(c=>!c.m.short&&c.m.items.length)'), 'съедена одна — готовка открыта на две, приёмы не пусты'); a.ok(await a.ev('S.eaten.done.includes("dinner")&&dmMeal(isoToday(),"dinner").items.length>0'), 'съеденный ужин не тронут'); await inv('съедена одна') }
  // порция съедена вне плана: приёмы плана всё равно обеспечены, недостающее — в резерве
  { await reset(); await MAN(3, 0); await accept(); const id = await cook(0); await a.ev(`(()=>{rdEat("${id}",""); commit(false)})()`); await uncook(id); a.ok(await a.ev('wpCells().filter(c=>c.m.bind&&c.m.bind.ses==="man").every(c=>!c.m.short)'), 'съедено вне плана, отмена — приёмы плана не пусты'); await inv('вне плана и отмена') }
  // контейнер приготовлен до плана (с готовкой и без записи о ней)
  for (const lost of [false, true]) { const nm = lost ? 'запись о готовке удалена' : 'приготовлено до плана'; await reset(); await MAN(3, 0); const id = await cook(0); if (lost) await a.ev('(()=>{S.prep.ses=[]; commit(false)})()'); await accept(); const L = 'wpCells().filter(c=>c.m.ready).length', k = await a.ev(L); a.ok(k === 3, nm + ': контейнер в плане'); const ids = await a.ev('JSON.stringify(wpCells().filter(c=>c.m.ready).map(c=>c.id))');
    await uncook(id); a.ok(await a.ev('JSON.stringify(wpCells().filter(c=>c.m.bind&&!c.m.bind.rd&&wpOwn().every(({d})=>d.key!==c.m.bind.key)&&!c.m.short).map(c=>c.id))') === ids, nm + ': отмена — те же приёмы ждут готовку, пустых нет'); a.ok(await a.ev('!wpCells().some(c=>c.m.short)') && await a.ev('prepOpen().some(({d})=>!d.plan&&d.n===3)'), nm + ': готовка на 3 порции снова запланирована'); await inv(nm) }
  // план отменён или его нет: отмена приготовления — как раньше
  { await reset(); await MAN(3, 0); const id = await cook(0), t = await uncook(id); a.ok(!/плане недели/.test(t) && await a.ev('!!sesById("man").dishes[0].done'), 'без плана отмена приготовления работает как раньше'); await inv('без плана') }
};
