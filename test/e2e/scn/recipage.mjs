// Этап 5.3: страница рецепта — порции и граммы, КБЖУ, отметки состава и шагов, избранное, рацион, план готовки, «Приготовил», ширина iPhone.
import fs from 'node:fs';
export default async a => {
  const J = async e => JSON.parse(await a.ev(`JSON.stringify(${e})`)), q = s => JSON.stringify(s);
  const open = async id => { await a.ev(`(()=>{const b=document.createElement("button"); b.dataset.act="db_open"; b.dataset.id=${q(id)}; document.body.append(b); b.click(); b.remove()})()`); await a.sleep(250) };
  const on = act => J(`[...document.querySelectorAll("#sheet [data-act=${act}]")].map((b,i)=>b.getAttribute("aria-checked")==="true"?i:-1).filter(i=>i>=0)`);
  const size = (w, h = 844) => a.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
  await a.go(); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${q(fs.readFileSync(process.env.SEED, 'utf8'))})`); await a.go();
  await a.ev('(()=>{ST().items={}; S.favRec=[]; S.prep={ses:[],keep:{}}; S.dishes=[{id:"rp1",name:"Моё блюдо без шагов",items:[{pid:ensureProd("rice"),g:62.5}],m:"l",t:20}]; commit(false); mode="food";tab="dishes";render()})()');
  const db = await a.ev('JSON.stringify(ALLDB)'), data = await a.ev('JSON.stringify(S)');

  // 1. Каждый рецепт на 1, 3 и 12 порций: граммы ровно состав × порции, КБЖУ на порцию не меняется
  const bad = await J(`(()=>{const out=[], T=s=>s.replace(/\\s+/g," ").trim(); ALLDB.concat(ownRecs()).forEach(d=>{const m=recMac(d); [1,3,12].forEach((n,k)=>{
      if(k===0){prepN=1; sheetPrep(d)} else {const b=document.querySelector("#sheet .rstp [data-d='1']"); while(prepN<n) b.click()}
      const g=[...document.querySelectorAll("#sheet .ringr .amt")].map(e=>parseFloat(e.firstChild.nodeValue.replace(",","."))), want=d.items.map(x=>Math.round(num(x[1])*n*10)/10);
      const v=[...document.querySelectorAll("#sheet .rkbju b")].map(e=>+e.textContent), N=document.getElementById("rpN").textContent;
      if(JSON.stringify(g)!==JSON.stringify(want)||v.join()!==m.map(x=>r(x)).join()||parseInt(N)!==n||!document.getElementById("rpCook").textContent.includes(" "+n+" ")) out.push([d.id,n,g,want,v])});
      const st=rpStepsOf(d); if([...document.querySelectorAll("#sheet .rstep>span")].map(e=>e.textContent).join("|")!==st.join("|")||!d.own&&!st.length) out.push([d.id,"шаги"])});
    const b=document.querySelector("#sheet .rstp [data-d='1']"), lim=b.disabled; prepN=3; closeSheet(); return lim?out:["нет предела"]})()`);
  a.ok(!bad.length, 'порции, граммы, КБЖУ и шаги у всех рецептов: ' + q(bad.slice(0, 3)));
  a.ok(await a.ev('JSON.stringify(ALLDB)') === db && await a.ev('JSON.stringify(S)') === data, 'просмотр и пересчёт не меняют ни рецепты, ни данные');

  // 2. Вид: фото, название, раздел, время
  await a.sleep(300); await open('o4'); await a.sleep(400);
  a.ok(await a.ev('(()=>{const i=document.querySelector("#sheet .rhero img").getBoundingClientRect(); return i.width===innerWidth&&i.height>=280})()'), 'фото во всю ширину');
  a.ok(await a.ev('document.querySelector("#sheet .rhero img").naturalWidth>=860'), 'фото чёткое'); a.ok(/Паста и лапша.*30 мин.*Обед/s.test(await a.ev('document.querySelector("#sheet .rmeta").innerText')), 'раздел, время, приём');
  a.ok(await a.ev('/мл|г/.test(document.querySelector("#sheet .ringr .amt").innerText)&&document.querySelector("#sheet .rhero+.shead, #sheet .shead h2").textContent.length>3'), 'граммы и название'); await a.shot('01_top', false);

  // 3. Отметки: переживают закрытие и перезапуск, не попадают в данные и копию
  await a.click('#sheet [data-act=rp_i][data-i="0"]'); await a.click('#sheet [data-act=rp_i][data-i="2"]'); await a.click('#sheet [data-act=rp_s][data-i="0"]');
  a.ok(q([await on('rp_i'), await on('rp_s')]) === '[[0,2],[0]]' && await a.ev('document.querySelectorAll("#sheet .rstep")[1].classList.contains("cur")&&/^1 из/.test(document.getElementById("rpLeft").textContent)'), 'отмечено, следующий шаг выделен');
  await a.ev('document.querySelectorAll("#sheet .rsec")[0].scrollIntoView()'); await a.sleep(150); a.ok(await a.ev('document.querySelector("#sheet .rbar").classList.contains("on")'), 'при прокрутке название рядом с крестиком'); await a.sleep(200); await a.shot('02_ing', false); await a.ev('document.querySelectorAll("#sheet .rsec")[1].scrollIntoView()'); await a.sleep(150); await a.shot('03_steps', false);
  a.ok(await a.ev('JSON.stringify(S)') === data && !/ration_cook|"sig"/.test(await a.ev('exportText()')), 'отметок нет в данных и в резервной копии');
  await a.ev('(()=>{closeSheet();prepN=1})()'); await a.go(); await a.ev('(()=>{mode="food";tab="dishes";render()})()'); await open('o4');
  a.ok(q([await on('rp_i'), await on('rp_s')]) === '[[0,2],[0]]' && await a.ev('prepN===3'), 'после перезапуска отметки и число порций на месте');
  await a.click('#sheet .rstp [data-d="1"]'); a.ok(q([await on('rp_i'), await on('rp_s')]) === '[[],[0]]', 'другое число порций: граммы другие — состав отмечают заново, шаги остались');
  await a.click('#sheet .rstp [data-d="-1"]'); a.ok((await on('rp_i')).length === 2, 'вернули порции — отметки состава снова верны');
  await open('o1'); a.ok(q([await on('rp_i'), await on('rp_s')]) === '[[],[]]', 'у другого рецепта свои отметки'); await open('o4');
  await a.click('#rpReset'); a.ok(q([await on('rp_i'), await on('rp_s')]) === '[[],[]]' && await a.ev('document.getElementById("rpReset").hidden&&!Object.keys(rpAll).length'), 'сброс');
  await a.click('#sheet [data-act=rp_s][data-i="0"]'); await a.ev('(()=>{const k=Object.keys(rpAll)[0]; rpAll[k].t-=19*36e5})()'); await open('o4'); a.ok(!(await on('rp_s')).length, 'старые отметки забываются');
  await a.ev(`(()=>{localStorage.setItem("ration_cook","{битое"); closeSheet()})()`); await a.go(); await a.ev('(()=>{mode="food";tab="dishes";render()})()'); await open('o4'); a.ok(await a.ev('rpOpen("o4")'), 'испорченный черновик не мешает открыть рецепт');

  // 4. Избранное — без прыжка страницы
  await a.ev('document.getElementById("sheetBody").scrollTop=300'); await a.click('#sheet [data-act=prep_fav]');
  a.ok(await a.ev('S.favRec.join()==="o4"&&document.querySelector("#sheet .rstar").getAttribute("aria-pressed")==="true"&&document.getElementById("sheetBody").scrollTop===300'), 'в избранном, страница на месте');
  await a.click('#sheet [data-act=prep_fav]'); a.ok(await a.ev('!S.favRec.length&&/В избранное/.test(document.querySelector("#sheet .rstar").innerText)'), 'сняли');

  // 5. В рацион
  await a.ev('prepN=2'); await open('o4'); a.ok(await a.ev('document.getElementById("rpSlots").hidden'), 'приёмы скрыты'); await a.click('#sheet [data-act=rp_slots]'); await a.shot('04_slots', false);
  const si = await a.ev('+document.querySelector("#rpSlots [data-act=db_put]").dataset.s'); await a.click('#rpSlots [data-act=db_put]'); await a.sleep(250);
  a.ok(await a.ev(`document.getElementById("sheet").hidden&&/Паста болоньезе/.test(mealFor(S.slots[${si}],selDay).name)`), 'блюдо в рационе');

  // 6. План готовки (Meal Prep): новая готовка, потом та же; повтор не двоит блюдо
  await open('o4'); await a.click('#sheet [data-act=rp_ses]'); a.ok(await a.ev('PRP().ses.length===1&&PRP().ses[0].dishes.length===1&&PRP().ses[0].dishes[0].dish==="o4"&&PRP().ses[0].dishes[0].n===2&&!document.getElementById("sheetBody").classList.contains("rp")&&document.getElementById("sheetBody").scrollTop===0'), 'новая готовка с блюдом и порциями'); await a.shot('05_ses', false);
  await a.ev('prepN=4'); await open('o4'); await a.click('#sheet [data-act=rp_ses]'); await open('o1'); await a.click('#sheet [data-act=rp_ses]');
  a.ok(q(await J('PRP().ses.map(s=>s.dishes.map(d=>[d.dish,d.n]))')) === '[[["o4",4],["o1",4]]]', 'та же готовка, без повторов'); await a.ev('(()=>{S.prep={ses:[],keep:{}}; closeSheet(); commit(false)})()');

  // 7. Не хватает → покупки; есть всё → «Приготовил»: запасы списаны, контейнер есть, отметки сброшены
  await a.ev('prepN=2'); await open('o4'); a.ok(/Не хватает/.test(await a.ev('document.querySelector("#sheet .rmiss").innerText')), 'видно, чего не хватает'); const ex = await a.ev('SH().extra.length'); await a.click('#sheet [data-act=prep_shop]'); a.ok(await a.ev('SH().extra.length') > ex, 'в покупки');
  await a.ev('(()=>{dishById("o4").items.forEach(([c,g])=>stPut(ownId(c)||ensureProd(c),g*3,"Покупка")); commit(false)})()'); await open('o4'); a.ok(await a.ev('!document.querySelector("#sheet .rmiss")&&document.querySelectorAll("#sheet .ringr .h.warn").length===0'), 'всё есть');
  const pid = await a.ev('ownId(dishById("o4").items[0][0])'), g0 = await a.ev(`stG(${q(pid)})`), g = await a.ev('dishById("o4").items[0][1]');
  await a.click('#sheet [data-act=rp_s][data-i="0"]'); await a.click('#rpCook'); a.ok(await a.ev('!!ctx.ck&&document.getElementById("ckN").value==="2"&&document.getElementById("sheetBody").scrollTop===0'), 'форма готовки на две порции'); await a.click('[data-act=ck_ok]'); await a.sleep(250);
  a.ok(Math.abs(g0 - await a.ev(`stG(${q(pid)})`) - g * 2) < 0.6 && await a.ev('RD().some(x=>x.n===2&&/болоньезе/.test(x.name||""))') && await a.ev('!Object.keys(rpAll).length'), 'списано, контейнер на 2 порции, отметки сброшены');

  // 8. «Порция под мой день»: те же шаги с общими отметками
  await open('o4'); await a.click('#sheet [data-act=cook_db]'); a.ok(await a.ev('document.querySelectorAll("#sheet .rstep").length===rpStepsOf(dishById("o4")).length'), 'шаги в «Как готовить»'); await a.click('#sheet [data-act=rp_s][data-i="1"]');
  await open('o4'); a.ok((await on('rp_s')).join() === '1', 'отметка общая'); await a.click('#rpReset');

  // 9. Своё блюдо: точные граммы, без шагов — подсказка и «Изменить блюдо»; этикетка Meal prep
  await a.ev('prepN=1'); await open('my:rp1'); a.ok(/62,5 г/.test(await a.ev('document.querySelector("#sheet .ringr .amt").innerText')) && /Шагов пока нет/.test(await a.ev('document.getElementById("sheetBody").innerText')), 'своё блюдо'); await a.shot('06_own', false);
  await a.click('#sheet [data-act=dedit]'); a.ok(await a.ev('editDish&&editDish.id==="rp1"'), 'изменить'); await a.ev('(()=>{editDish=null;render()})()');
  await open('pm4'); await a.ev('document.querySelector("#sheet .rlbl").open=true'); a.ok(/По этикетке/.test(await a.ev('document.querySelector("#sheet .lblcmp").innerText')) && await a.ev('/prepmymeal/.test(document.querySelector("#sheet .rlbl a").href)'), 'сравнение с этикеткой'); await a.shot('07_label', false);

  // 10. Размеры iPhone: всё в ширину, кнопки от 44 px, нижняя панель видна всегда
  for (const [w, h] of [[320, 568], [375, 667], [390, 844], [430, 932], [844, 390]]) { await size(w, h); await a.sleep(150);
    for (const id of ['pm5', 'lb_carrot_oats', 'z1']) { await a.ev('prepN=12'); await open(id); await a.ev('(()=>{const s=document.getElementById("rpSlots"); if(s) s.hidden=false})()');
      const R = await J(`(()=>{const B=document.getElementById("sheetBody"), bw=B.clientWidth, br=B.getBoundingClientRect(), over=[...B.querySelectorAll("*")].filter(e=>!e.closest("svg,.vh,.rhero")&&e.getClientRects().length&&(e.getBoundingClientRect().right>br.left+bw+1||e.getBoundingClientRect().left<br.left-1)).map(e=>e.className||e.nodeName);
        const small=[...B.querySelectorAll("button")].filter(e=>!e.matches(".rcr")&&e.getClientRects().length).filter(e=>{const z=e.getBoundingClientRect(); return z.width<43.5||z.height<43.5}).map(e=>e.className+e.dataset.act), f=B.querySelector(".rfixb").getBoundingClientRect(), x=B.querySelector(".rbar .x").getBoundingClientRect();
        
        // строки состава и шагов идут друг под другом, ничего не накладывается, названию хватает места
        const rows=[...B.querySelectorAll(".rhero,.shead,.rmeta,.rkbju,.rper:not(.rslots .rper),.rlbl,.ringr,#rpIng .note,.rmiss,.rsec,.rstep,.rmore:not(.rslots .rmore),.rcredit")].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect()), lap=rows.filter((z,i)=>i&&z.top<rows[i-1].bottom-1).length, thin=[...B.querySelectorAll(".ringr .w")].filter(e=>e.offsetWidth<bw*0.35).length;
        if(lap||thin) over.push("наложения "+lap+", узкие названия "+thin);
        return {w:B.scrollWidth-bw,over,small,bar:f.bottom<=innerHeight+1&&f.top>innerHeight*0.5,x:x.top>=0&&x.right<=innerWidth}})()`);
      a.ok(R.w <= 0 && !R.over.length && !R.small.length && R.bar && R.x, `${w}×${h} ${id}: ${q(R)}`); if (id === 'pm5') await a.shot(`08_${w}`, false) } }
  await size(390);

  // 11. Закрыть одной рукой: потянуть вниз от верха; из середины страницы жест не срабатывает
  await a.ev('prepN=3'); await open('o4'); await a.ev('document.getElementById("sheetBody").scrollTop=400'); await a.swipe(195, 300, 195, 520); a.ok(await a.ev('!document.getElementById("sheet").hidden'), 'прокрутка не закрывает');
  await a.ev('document.getElementById("sheetBody").scrollTop=0'); await a.sleep(100); await a.swipe(195, 200, 195, 420); await a.sleep(250); a.ok(await a.ev('document.getElementById("sheet").hidden'), 'потянули вниз — закрылось');
  a.ok(await a.ev('JSON.stringify(ALLDB)') === db, 'рецепты не изменились');
};
