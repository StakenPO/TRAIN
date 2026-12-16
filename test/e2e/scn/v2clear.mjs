// Чистый рацион в новой версии (new.html): очистить день, 3 дня, неделю и сбросить всё, собрать день самому, порции под норму, КБЖУ продукта в «Запасах дома»
export default async a => { const { ev, send, sleep } = a, ok = (c, m) => a.ok(c, m), js = e => ev(`(()=>{${e}})()`);
  const wait = async (e, n = 240) => { for (let i = 0; i < n; i++) { if (await ev(e)) return true; await sleep(250) } return false };
  await a.clock(10); await a.go('new.html'); ok(await wait('document.documentElement.classList.contains("ready")'), 'страница не запустилась');
  await js('S.onboard=null; applyTemplate("food"); S.profile.manualKcal=2100; S.dayMenus={}; PRP().ses=[]; S.wplan=null; commit()');
  const T = 'isoToday()', D = k => `isoAdd(isoToday(),${k})`, kcal = k => ev(`CORE.day(${D(k)}).tot[0]`), empt = k => ev(`CORE.day(${D(k)}).meals.filter(m=>m.empty&&!m.off).length`), n = await ev('S.slots.length');
  const open = async (span, k = 0) => { await js(`closeSheet();APP.U.span=${span};APP.U.date=${D(k)};APP.go("ration");render()`); await sleep(150) };

  // день: одной кнопкой, без вопроса, с отменой; съеденное остаётся
  await js('S.eaten.done=[S.slots[0].key]; commit()'); const k1 = await kcal(1), ate = await ev(`CORE.day(${T}).meals[0].mac[0]`); await open(1);
  await a.click('[data-n=wipe]'); await sleep(150); ok(await empt(0) === n - 1 && Math.abs(await kcal(0) - ate) < 1, 'съеденное сегодня пропало или день не очищен'); ok(await kcal(1) === k1, 'очистился соседний день');
  ok(await ev('[...document.querySelectorAll(".mls .ml.emp")].length') === n - 1, 'нет пустых строк приёмов'); await a.click('[data-act=undo]'); await sleep(150); ok(await empt(0) === 0, 'отмена не вернула день'); await js('S.eaten.done=[]; commit()');

  // 3 дня: с вопросом; четвёртый день не меняется, покупки уменьшаются
  const g = 'Object.values(needAhead(7)).reduce((a,x)=>a+x,0)', g0 = await ev(g); await open(3); await a.click('[data-n=wipe]'); await sleep(100); ok(await empt(0) === 0, 'очистилось без подтверждения'); await a.click('[data-n=wipeok]'); await sleep(150);
  ok(await empt(0) === n && await empt(2) === n && await empt(3) === 0, '3 дня очищены неверно'); const g1 = await ev(g); ok(Math.abs(g1 / g0 - 4 / 7) < 0.12, `покупки не уменьшились: ${g0} → ${g1}`);

  // сбросить всё: рацион, готовки, покупки; запасы, вес и избранное целы; обычный рацион не всплывает ни завтра, ни через 8 и 20 дней, ни назавтра после перезапуска
  await js(`S.favRec=["z5"]; const id=ensureProd("rice"); stPut(id,500,"Проверка"); SH().bought[id]=500; CORE.shopAdd("egg",300); const d=dishById("l_turkey"); PRP().ses.push({id:"own1",date:${D(1)},at:1,dishes:[{key:"q",dish:d.id,name:d.name,n:2,items:d.items.map(([c,g])=>[c,ensureProd(c),g])}]}); commit()`);
  ok(await ev('prepOpen().length') === 1, 'готовка не создана'); const st0 = await ev('JSON.stringify([S.stock.items,S.weights,S.favRec,S.slots,S.products.length])'); await open(7); await a.click('[data-n=wipeall]'); await sleep(100); await a.click('[data-n=wipego]'); await sleep(300);
  for (const k of [0, 1, 6, 8, 20]) ok(await empt(k) === n && await kcal(k) === 0, 'после сброса день не пустой: +' + k);
  ok(await ev('CORE.shop().n===0&&!CORE.shop().done.length&&!prepOpen().length&&!WP()&&!S.shop.extra.length'), 'остались покупки или готовки'); ok(await ev('JSON.stringify([S.stock.items,S.weights,S.favRec,S.slots,S.products.length])') === st0, 'сброс задел запасы или другие данные');
  await js(`delete S.dayMenus[${D(6)}]; render()`); ok(await ev(`!!DM(${D(6)})`) && await empt(6) === n, 'новый день снова показал прежний рацион');
  await js('saveLocal&&saveLocal()'); await a.go('new.html'); await wait('document.documentElement.classList.contains("ready")'); ok(await empt(0) === n && await empt(6) === n, 'после перезапуска рацион вернулся');

  // собираем день сами: нажали на пустой приём, выбрали блюдо; когда день собран, порции сходятся с нормой
  await open(1); const keys = await ev('S.slots.map(s=>s.key)');
  for (const k of keys) { await a.click(`.mls [data-n=meal][data-k=${k}]`); await sleep(120); ok(await ev('!!document.querySelector("#nPickL .pk")'), 'не открылся выбор блюда: ' + k); await a.click('#nPickL .pk'); await sleep(200) }
  const d0 = await ev(`(()=>{const d=CORE.day(${T}); return {t:d.tot.map(Math.round),T:[d.T.kcal,d.T.p,d.T.f,d.T.c].map(Math.round),names:d.meals.map(m=>m.name)}})()`); a.log('день: ' + JSON.stringify(d0));
  ok(Math.abs(d0.t[0] / d0.T[0] - 1) < 0.05 && d0.t[1] > d0.T[1] * 0.88 && d0.t[2] < d0.T[2] * 1.3, 'собранный день далёк от нормы: ' + JSON.stringify(d0)); ok(new Set(d0.names).size === n, 'блюда повторяются');
  const sk = await ev(`(()=>{const m=CORE.day(${T}).meals, sh=slotShares(todayIdx), K=CORE.day(${T}).T.kcal; return Math.max(...m.map(x=>Math.abs(x.mac[0]/K-sh[x.si])))})()`); a.log('наибольший уход приёма от своей доли: ' + sk.toFixed(2)); ok(sk < 0.12, 'приёмы перекошены: ' + sk);
  ok(await ev('CORE.shop().n') > 3, 'продукты собранного дня не попали в покупки');

  // «Подогнать»: случайные дни без правил становятся ближе к норме, шаги и штуки целые, рецепт узнаваем
  const F = await ev(`(()=>{const out=[], rnd=(s=>()=>(s=s*16807%2147483647)/2147483647)(7), iso=${D(2)}, B=CORE.recs(); for(let i=0;i<40;i++){S.slots.forEach(s=>{const L=B.filter(d=>dishFits(d,s.key)), d=L[Math.floor(rnd()*L.length)]; CORE.setDish(iso,s.key,d,1)}); CORE.reset(); const a=CORE.day(iso), was=CORE.miss(a.tot,a.T), t0=performance.now(), x=CORE.fitDay(iso), ms=performance.now()-t0; CORE.reset(); const b=CORE.day(iso), now=CORE.miss(b.tot,b.T);
    let wild=0; const W=[]; b.meals.forEach((m,j)=>m.items.forEach((it,q)=>{const r=it.g/a.meals[j].items[q].g; if(!(r>0.2&&r<3.2)) {wild++; W.push([it.pid,a.meals[j].items[q].g,it.g])}})); out.push({was,now,ok:x.ok,ms,wild,k:b.tot[0]/b.T.kcal,p:b.tot[1]/b.T.p,W,again:CORE.fitDay(iso,{dry:true}).n})} return out})()`);
  ok(F.every(x => x.ok && x.now <= x.was + 1e-9 && !x.wild), 'подгонка ухудшила день: ' + JSON.stringify(F.filter(x => !x.ok || x.now > x.was || x.wild).slice(0, 3))); const near = F.filter(x => Math.abs(x.k - 1) < 0.06).length, pr = F.filter(x => x.p > 0.88).length; a.log(`подгонка: калории ${near}/40, белок ${pr}/40, повторно предлагает ${F.filter(x => x.again).length}, до ${Math.round(Math.max(...F.map(x => x.ms)))} мс`); ok(near >= 34, 'калории сходятся редко: ' + near); ok(F.every(x => !x.again), 'повторная подгонка меняет уже подогнанный день');

  // рецепт из приёма показывает те же граммы, что и приём
  await open(1, 2); await a.click('.mls [data-n=meal][data-k=lunch]'); await sleep(120); const mk = await ev(`Math.round(CORE.day(${D(2)}).meals.find(m=>m.slot==="lunch").mac[0])`); await a.click('#sheetBody [data-n=dish]'); await sleep(250); ok(await ev(`Math.abs(parseInt(document.querySelector(".dsh .nu b").textContent.replace(/\\D/g,""))-${mk})<=2`), 'КБЖУ рецепта не совпали с приёмом ' + mk);

  // запасы: КБЖУ видны в списке и правятся в карточке, порции дня возвращаются к норме, одна отмена возвращает всё
  const pid = await ev(`(()=>{const d=CORE.day(${T}), it=d.meals.filter(m=>m.from==="fresh").flatMap(m=>m.items).map(i=>({id:i.pid,k:P(i.pid).kcal*i.g/100})).sort((a,b)=>b.k-a.k)[0]; stPut(it.id,900,"Покупка"); commit(); return it.id})()`), P0 = await ev(`(({kcal,p,f,c})=>({kcal,p,f,c}))(P("${pid}"))`), was = await kcal(0);
  await js('closeSheet();APP.go("x/stock")'); await sleep(200); ok(await ev(`/на 100\\sг/.test(document.querySelector('.old .grp~.card [data-act=st_edit][data-id="${pid}"]').textContent)`), 'в списке запасов нет КБЖУ');
  await a.click(`[data-act=st_edit][data-id="${pid}"]`); await sleep(150); ok(await ev('document.getElementById("nkK").value.replace(",",".")*1') === P0.kcal, 'в карточке не те калории');
  await js('nkK.value="0"'); await a.click('#sheetBody [data-act=st_save]'); await sleep(100); ok(await ev(`P("${pid}").kcal`) === P0.kcal && await ev('!!document.getElementById("nkK")'), 'сохранились нулевые калории');
  const K = Math.round(P0.kcal * 1.3); await js(`nkK.value="${K}"; nkC.value=String(Math.min(95,${P0.c}*1.1)).replace(".",",")`); await a.click('#sheetBody [data-act=st_save]'); await sleep(300);
  ok(await ev(`P("${pid}").kcal`) === K, 'калории не сохранились'); const now = await kcal(0), Tk = d0.T[0]; a.log(`день до правки ${Math.round(was)}, после ${Math.round(now)}, норма ${Tk}`); ok(Math.abs(now / Tk - 1) < 0.06, 'после правки КБЖУ день ушёл от нормы'); ok(await ev('/пересчитаны/.test(toast.textContent)'), 'нет сообщения о пересчёте: ' + await ev('toast.textContent'));
  await a.click('[data-act=undo]'); await sleep(200); ok(await ev(`P("${pid}").kcal`) === P0.kcal && Math.abs(await kcal(0) - was) < 1, 'отмена не вернула КБЖУ и порции');

  // день не по норме остаётся таким, как был: порции держат прежние калории
  await js(`CORE.clear(${T},"dinner"); CORE.clear(${T},"snack"); commit()`); const part = await kcal(0); await js(`const p=P("${pid}"), o={kcal:p.kcal,p:p.p,f:p.f,c:p.c}; ["kcal","p","f","c"].forEach(q=>{p[q]*=1.2}); CORE.refit("${pid}",o); render()`); ok(Math.abs(await kcal(0) - part) < Math.max(60, part * 0.06), `неполный день раздут: ${part} → ${await kcal(0)}`);

  // план на неделю: очистка части дней и всей недели не оставляет лишних готовок
  await js('wvD=null;APP.U.plan=null;APP.go("plan")'); await sleep(150); await a.click('[data-n=pn][data-v="7"]'); await a.click('[data-n=build]'); ok(await wait('wvD&&!wvD.busy'), 'подбор не закончился'); await a.click('[data-act=wd_accept]'); await sleep(500); if (await ev('!!wvD')) { const b = '#sheetBody [data-act=wd_accept],#sheetBody [data-act=wd_ok]'; if (await ev(`!!document.querySelector(${JSON.stringify(b)})`)) { await a.click(b); await sleep(400) } }
  ok(await ev('!!WP()'), 'план не принят'); const port = 'prepOpen().reduce((a,x)=>a+x.d.n,0)', p0 = await ev(port); await open(3); await a.click('[data-n=wipe]'); await sleep(100); await a.click('[data-n=wipeok]'); await sleep(250);
  ok(await empt(0) === n && await empt(2) === n && await empt(3) === 0 && await ev('!!WP()'), 'план: 3 дня очищены неверно'); const p1 = await ev(port); ok(p1 < p0, `порции готовки не уменьшились: ${p0} → ${p1}`); ok(await ev(`CORE.day(${T}).meals.every(m=>!m.why)`), 'пустые приёмы плана показаны как нехватка');
  await a.click('.mls [data-n=meal][data-k=lunch]'); await sleep(150); await a.click('#nPickL .pk'); await sleep(250); ok(await empt(0) === n - 1, 'блюдо не встало в очищенный день плана'); ok(await ev('document.querySelector("#sheet").hidden'), 'окно не закрылось');
  await open(7); await a.click('[data-n=wipe]'); await sleep(100); await a.click('[data-n=wipeok]'); await sleep(250); ok(!await ev('WP()') && await ev(port) === 0 && await empt(0) === n && await empt(6) === n && await ev('CORE.shop().buy.length') === 0, 'неделя плана не очищена');

  // прежний рацион можно вернуть
  await js('APP.U.span=1; render()'); await a.click('[data-n=daymenu]'); await sleep(100); await a.click('[data-n=baseback]'); await sleep(200); ok(await empt(1) === 0 && await ev('!S.profile.baseOff'), 'прежний рацион не вернулся');

  // ширина
  for (const w of [320, 390, 480]) { await send('Emulation.setDeviceMetricsOverride', { width: w, height: 780, deviceScaleFactor: 1, mobile: true }); for (const s of [1, 3, 7]) { await open(s); ok(!await ev('document.documentElement.scrollWidth>innerWidth+1') && !await ev('/undefined|NaN|не открылся/.test(app.textContent)'), `${w}px, ${s} дн.`) } }
}
