// Новая версия (new.html): анкета, правка дня, план из выбранных блюд, покупки, ширина экранов, общие данные с прежней версией
export default async a => { const { ev, send, sleep } = a, ok = (c, m) => a.ok(c, m);
  const js = e => ev(`(()=>{${e}})()`), cl = s => a.click(s), hash = () => ev('location.hash');
  const wait = async (e, n = 80) => { for (let i = 0; i < n; i++) { if (await ev(e)) return true; await sleep(250) } return false };
  const boot = async (p = 'new.html') => { await a.go(p); ok(await wait('document.documentElement.classList.contains("ready")'), 'страница не запустилась: ' + p) };
  const go = async (p, s) => { await js(`${s || ''};APP.go(${JSON.stringify(p)})`); await sleep(250) };

  const diff = (x, y, p = '') => { if (JSON.stringify(x) === JSON.stringify(y)) return []; if (!x || !y || typeof x !== 'object' || typeof y !== 'object') return [p + ': ' + JSON.stringify(x) + ' → ' + JSON.stringify(y)]; return [...new Set([...Object.keys(x), ...Object.keys(y)])].flatMap(k => diff(x[k], y[k], p + '/' + k)) };

  // 1. Анкета
  await boot(); ok(await ev('!!S.onboard') && !!await ev('!!document.querySelector(".wl")'), 'нет экрана приветствия');
  await cl('[data-n=ob][data-v="1"]'); await cl('[data-n=obnext]'); await cl('[data-n=obnext]'); ok(await ev('/цель/i.test(document.getElementById("obErr").textContent)'), 'без цели пускает дальше');
  await cl('[data-n=obgoal][data-v=maintain]'); await cl('[data-n=obnext]'); await a.type('#obAge', '5'); await cl('[data-n=obnext]'); ok(await ev('!!document.querySelector("#obErr .w")'), 'неверный возраст принят');
  for (const [k, v] of [['obAge', '31'], ['obH', '176'], ['obW', '74,5']]) await a.type('#' + k, v);
  await cl('[data-n=obnext]'); await cl('[data-n=obnext]'); const k0 = await ev('targets().kcal'); await cl('[data-n=obk][data-d="1"]'); ok(await ev('targets().kcal') > k0 && await ev('targets().kcal') - k0 <= 75, 'калории не правятся шагом');
  await cl('[data-n=obauto]'); ok(await ev('targets().kcal') === k0, 'расчётная норма не вернулась'); await cl('[data-n=obnext]'); await cl('[data-n=obstart][data-v=blank]'); await cl('[data-n=obnext]');
  ok(await ev('!S.onboard && S.weights.length===1 && S.profile.weight===74.5') && await hash() === '#/library', 'анкета завершилась неверно');

  // 2. Блюдо из библиотеки в рацион завтра; повторяющийся рацион не меняется
  const base = await ev('JSON.stringify([S.slots,S.schedule])'), T1 = await ev('isoAdd(isoToday(),1)'), T2 = await ev('isoAdd(isoToday(),2)');
  await cl('[data-n=dish]'); ok(/^#\/dish\//.test(await hash()), 'страница блюда не открылась'); await cl('.fix [data-n=add]'); await cl(`[data-n=addday][data-iso="${T1}"]`); await cl('[data-n=addto][data-k=breakfast]');
  ok(await ev(`!!DM("${T1}")&&dmMeal("${T1}","breakfast").items.length>0&&DM("${T1}").man===true`), 'блюдо не записалось в день'); ok(await ev('JSON.stringify([S.slots,S.schedule])') === base, 'изменился повторяющийся рацион');
  const kc = await ev(`CORE.day("${T1}").meals[0].mac[0]`); await go('ration', `APP.U.span=1;APP.U.date="${T1}"`); await cl('.ml-b[data-k=breakfast]'); const g0 = await ev(`dmMeal("${T1}","breakfast").items.map(i=>i.g)`);
  await cl('[data-n=mk][data-d="1"]'); await cl('[data-n=mk][data-d="1"]'); await cl('[data-n=msave]'); const g1 = await ev(`dmMeal("${T1}","breakfast").items.map(i=>i.g)`);
  ok(g1.length === g0.length && g1.every((x, i) => x >= g0[i]) && await ev(`CORE.day("${T1}").meals[0].mac[0]`) > kc, 'порция не увеличилась целиком');
  await cl('.ml-b[data-k=breakfast]'); await js(`const i=document.querySelector('input[data-g="0"]'); i.value="77"; i.dispatchEvent(new Event("change",{bubbles:true}))`); await cl('[data-n=msave]'); ok(await ev(`dmMeal("${T1}","breakfast").items[0].g`) === 77, 'граммы не сохранились');
  await cl('[data-act=undo]'); ok(await ev(`dmMeal("${T1}","breakfast").items[0].g`) === g1[0], '«Отменить» не вернуло граммы');
  // поменять местами, убрать, отдельный продукт
  const nm = await ev(`dmMeal("${T1}","breakfast").name`); await js(`CORE.swap(["${T1}","breakfast"],["${T2}","dinner"])`); ok(await ev(`dmMeal("${T2}","dinner").name`) === nm && await ev(`CORE.day("${T1}").meals[0].empty`), 'обмен между днями не сработал');
  await js(`CORE.clear("${T2}","dinner")`); ok(await ev(`CORE.day("${T2}").meals.find(m=>m.slot==="dinner").off`), 'приём не убран'); await js(`CORE.resetDay("${T2}")`); ok(await ev(`!DM("${T2}")`), 'обычный рацион не вернулся');

  // 3. Сегодня: съел, вне плана, съеденное не меняется
  await js(`const t=isoToday(), d=CORE.recs().find(d=>dishFits(d,"breakfast")); CORE.setDish(t,"breakfast",d,1)`); await go('home'); await cl('.okb[data-k=breakfast]'); const f = await ev('factToday()[0]'); ok(f > 0 && Math.abs(f - await ev('CORE.day(isoToday()).meals[0].mac[0]')) < 1, 'съеденное не посчитано');
  ok(await ev('CORE.clear(isoToday(),"breakfast").error') === 'fixed', 'съеденный приём можно изменить'); await js('CORE.eatDish(ALLDB[5],1)'); ok(await ev('factToday()[0]') > f, 'еда вне плана не добавилась'); await cl('.okb[data-k=breakfast]'); ok(await ev('S.eaten.done.length') === 0, 'отметка не снимается');

  // 4. План на неделю из выбранных блюд
  const pick = await ev('CORE.batchable().filter(d=>CORE.keepOf(d)>=3&&!d.own).slice(0,3).map(d=>d.id)'); ok(pick.length === 3, 'мало блюд на заготовку'); await go('plan', `APP.U.plan=null`);
  await js(`APP.U.plan.pick=${JSON.stringify(pick)};APP.paint()`); await cl('[data-n=build]'); ok(await wait('wvD&&!wvD.busy', 160), 'подбор не закончился'); ok(await ev('!!wvD.p'), 'план не собран'); await sleep(300);
  const main = await ev('wvD.p.cooks.map(c=>c.dish)'); ok(main.length > 0 && main.every(d => pick.includes(d)), 'в готовке не те блюда: ' + main); await cl('[data-act=wd_accept]'); await sleep(300); if (await ev('!!wvD')) { const b = '#sheetBody [data-act=wd_accept]'; if (await ev(`!!document.querySelector('${b}')`)) await cl(b) } await sleep(700);
  ok(await ev('!!WP()') && await hash() === '#/ration' && await ev('APP.U.span') === 7, 'план не принят');
  ok(await ev(`CORE.week().days.flatMap(d=>d.meals).filter(m=>(m.slot==="lunch"||m.slot==="dinner")&&m.dish&&!m.eaten).every(m=>${JSON.stringify(pick)}.includes(m.dish))`), 'в обедах и ужинах чужие блюда');
  // правка дня плана: обмен приёмов из готовки не теряет порции
  const P = await ev('S.prep.ses.flatMap(s=>s.dishes.filter(d=>d.plan).map(d=>[d.key,num(d.n)])).sort()'); const cell = await ev(`(()=>{const L=CORE.week().days.filter(d=>d.iso>isoToday()).flatMap(d=>d.meals.filter(m=>m.from==="cook").map(m=>[d.iso,m.slot,m.name])); const x=L[0], y=L.find(z=>z[2]!==x[2]); return y?[x,y]:null})()`);
  if (cell) { const x = await ev(`CORE.swap(${JSON.stringify(cell[0].slice(0, 2))},${JSON.stringify(cell[1].slice(0, 2))})`); ok(x.ok || x.error === 'lock', 'обмен в плане: ' + JSON.stringify(x)); if (x.ok) { ok(await ev('S.prep.ses.flatMap(s=>s.dishes.filter(d=>d.plan).map(d=>[d.key,num(d.n)])).sort().join()') === P.join(), 'обмен изменил число порций'); ok(await ev('S.prep.ses.flatMap(s=>s.dishes.filter(d=>d.plan&&!d.done).flatMap(d=>(d.got||[]).map(z=>{const [i,k]=z.split("|"), m=dmMeal(i,k); return m&&m.bind&&m.bind.key===d.key}))).every(Boolean)'), 'приёмы и готовка разошлись') } }
  const set = await ev(`(()=>{const iso=isoAdd(isoToday(),3), d=CORE.recs().find(d=>dishFits(d,"breakfast")), x=CORE.setDish(iso,"breakfast",d,1.2), m=dmMeal(iso,"breakfast"); return [x.ok,m.name===d.name,!!m.lock,m.k]})()`); ok(set.join() === 'true,true,true,1.2', 'замена в дне плана: ' + set);

  // 5. Покупки: куплено → дома → вернуть
  await go('shop'); const n = await ev('CORE.shop().n'); ok(n > 0, 'список покупок пуст'); const id = await ev('CORE.shop().buy[0].L[0].id'); await cl(`.cb[data-id="${id}"]`); ok(await ev('CORE.shop().n') === n - 1 && await ev(`CORE.fresh("${id}")`) > 0, 'покупка не попала в запасы'); await js(`CORE.unbuy("${id}")`); ok(await ev('CORE.shop().n') === n && await ev(`CORE.fresh("${id}")`) < 1, 'отмена покупки');
  await js(`CORE.buy("${id}"); const it=ST().items["${id}"]; it.lots.forEach(l=>{l.exp=isoAdd(isoToday(),-1)}); it.exp=isoAdd(isoToday(),-1); commit()`); ok(await ev(`CORE.shop().buy.some(d=>d.L.some(x=>x.id==="${id}"))`), 'просроченное считается запасом');

  // 6. Ширина: ничего не выходит за край, кнопки не меньше 36 px
  const R = ['home', 'ration', 'library', 'dish/' + pick[0], 'plan', 'shop', 'cook', 'progress', 'profile', 'credits', 'x/stock', 'x/products', 'x/goal/body', 'x/goal/goal', 'x/goal/food', 'x/goal/calc', 'x/goal/backup', 'x/goal/remind', 'x/goal/acc', 'x/weight', 'x/calendar', 'x/photos', 'x/program', 'x/history'];
  const bad = `(()=>{const w=innerWidth, L=[...document.querySelectorAll("#app *,#nav *")].filter(e=>{if(e.closest(".cps,.hro,svg,.chf,.seg-s,[style*=overflow]")) return false; const b=e.getBoundingClientRect(); if(!b.width||!b.height) return false; let p=e.parentElement; while(p&&p.id!=="app"){const o=getComputedStyle(p).overflowX; if(o==="auto"||o==="scroll"||o==="hidden") return false; p=p.parentElement} return b.right>w+1||b.left<-1}); const s=[...document.querySelectorAll("#app button[data-n]")].filter(e=>{const b=e.getBoundingClientRect(); return b.width&&(b.height<36||b.width<30)}); return [document.documentElement.scrollWidth>w?"прокрутка вбок "+document.documentElement.scrollWidth:"",...L.slice(0,2).map(e=>"за краем "+e.className),...s.slice(0,2).map(e=>"мелкая кнопка "+e.dataset.n)].filter(Boolean).join("; ")})()`;
  for (const w of [320, 360, 375, 390, 430, 480]) { await send('Emulation.setDeviceMetricsOverride', { width: w, height: w < 375 ? 640 : 844, deviceScaleFactor: 1, mobile: true });
    for (const p of R) { await js(`APP.go(${JSON.stringify(p)})`); await sleep(60); const b = await ev(bad); ok(!b, `${w}px ${p}: ${b}`); ok(!await ev('/Экран не открылся/.test(document.getElementById("app").textContent)'), `${w}px ${p}: ошибка экрана`) }
    for (const s of [1, 3, 7]) { await js(`APP.U.span=${s};APP.go("ration")`); await sleep(60); const b = await ev(bad); ok(!b, `${w}px рацион ${s}: ${b}`) } }
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });

  // 7. Те же данные после перезагрузки и в прежней версии
  await js('APP.go("home")'); await ev('saveLocal()'); const st = await ev('JSON.stringify(ROOT.accounts)'); await boot(); let df = diff(JSON.parse(st), JSON.parse(await ev('JSON.stringify(ROOT.accounts)'))); ok(!df.length, 'после перезагрузки данные другие: ' + df.slice(0, 5).join('; ').slice(0, 600));
  await a.go('index.html'); df = diff(JSON.parse(st), JSON.parse(await ev('JSON.stringify(ROOT.accounts)'))); ok(!df.length, 'прежняя версия прочитала данные иначе: ' + df.slice(0, 5).join('; ').slice(0, 600)); ok(await ev('!!document.querySelector("#view h1")'), 'прежняя версия не открылась');
  for (const [m, t] of [['food', 'day'], ['food', 'week'], ['food', 'shop'], ['food', 'stock']]) { await js(`mode="${m}";tab="${t}";render()`); await sleep(120); ok(await ev('document.querySelector("#view").textContent.length') > 50, 'прежняя версия: ' + t) }

  // 8. Сохранённые для работы без сети страницы не подменяют друг друга
  await wait('navigator.serviceWorker.controller!==null', 20); await a.go('new.html'); await a.go('index.html'); await a.go('new.html'); await sleep(600);
  const C = await ev(`(async()=>{const k=(await caches.keys()).find(x=>/^racion-v/.test(x)), c=await caches.open(k), t=async u=>{const r=await c.match(u); return r?(await r.text()):""}; return [(await t("./")).includes("Стартовый шаблон"),(await t("./new.html")).includes("ENGINE.start"),!(await t("./new.html")).includes("Стартовый шаблон"),(await t("./v2/app.js")).length>1000,(await t("./v2/app.css")).length>1000].join()})()`);
  ok(C === 'true,true,true,true,true', 'копии страниц для работы без сети: ' + C);
};
