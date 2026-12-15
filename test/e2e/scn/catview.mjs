// Этап 5.2: каталог рецептов — разделы, поиск, фильтры, избранное, страница рецепта, свои блюда, ширина iPhone.
import fs from 'node:fs';
export default async a => {
  const J = async e => JSON.parse(await a.ev(`JSON.stringify(${e})`)), 
    // число в заголовке меняется плавно (morphText) — ждём, пока остановится
    n = async () => { let p = null; for (let i = 0; i < 20; i++) { const v = await a.ev('+document.querySelector(".rhead .num").textContent'); if (v === p) return v; p = v; await a.sleep(90) } return p };
  const ids = () => J('[...document.querySelectorAll("#dbList .rcard")].map(x=>x.dataset.id)');
  const reset = () => a.ev('(()=>{closeSheet();LB=LB0();dbQ="";dbMeal="all";lbLim=LB_STEP;mode="food";tab="dishes";editDish=null;render();scrollTo(0,0)})()');
  await a.go(); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED, 'utf8'))})`); await a.go();
  await a.ev(`(()=>{ST().items={}; S.favRec=[]; S.dishes=[{id:"cv1",name:"Моё тестовое блюдо",items:[{pid:ensureProd("rice"),g:80}],steps:"Отварите рис.",m:"l",t:20},{id:"cv2",name:"Пустое блюдо",items:[]}]; commit(false)})()`);
  const DATA = () => a.ev('JSON.stringify(Object.assign({},S,{favRec:0}))'); await reset(); const before = await DATA(), db = await a.ev('JSON.stringify(ALLDB)');

  // 1. Весь каталог: счётчик верный, карточки подгружаются порциями
  const all = await a.ev('ALLDB.filter(dishOk).length+2'); a.ok(await n() === all, 'счётчик — все рецепты и свои: ' + await n() + ' из ' + all);
  a.ok((await ids()).length === 24, 'сначала 24 карточки'); await a.shot('01_top', false);
  for (let i = 0; i < 14; i++) { await a.ev('scrollTo(0,document.documentElement.scrollHeight)'); await a.sleep(120) }
  { const L = await ids(); a.ok(L.length === all && new Set(L).size === all && !await a.ev('!!document.getElementById("lbMore")'), 'прокрутка показывает все, без повторов: ' + L.length) }

  // 2. Разделы
  await reset(); let sum = 0;
  for (const c of await J('LIBRARY.CATS.map(x=>x[0])')) { await a.click(`[data-act=lb_cat][data-v="c:${c}"]`); const k = await n(); sum += k; a.ok(k > 0 && (await ids()).every(Boolean) && await a.ev(`lbList().every(x=>x.rec.cat===${JSON.stringify(c)})`), 'раздел ' + c) }
  a.ok(sum === all - 2, 'разделы вместе дают всю базу: ' + sum);
  await a.click('[data-act=lb_cat][data-v=own]'); a.ok(await n() === 2, 'мои блюда'); await a.click('[data-act=lb_cat][data-v=prep]'); a.ok(await n() === await a.ev('DISHDB.filter(d=>d.prep).filter(dishOk).length'), 'Meal prep');
  await a.click('[data-act=lb_cat][data-v=fav]'); a.ok(await n() === 0 && /пусто/.test(await a.ev('document.querySelector(".rnone").innerText')), 'пустое избранное объяснено');

  // 3. Поиск: по названию, по продукту, по нескольким словам; курсор остаётся в поле
  await reset(); await a.ev('document.getElementById("dbQ").focus()'); await a.type('#dbQ', 'ИНДЕЙК');
  a.ok(await n() > 0 && await a.ev('lbList().every(x=>/индейк/.test(x.text))&&document.activeElement.id==="dbQ"'), 'поиск по продукту, фокус на месте');
  await a.type('#dbQ', 'лук'); a.ok(await a.ev('lbList().some(x=>!/лук/i.test(x.d.name)&&x.d.items.some(([c])=>/лук/i.test(srcOf(c).name)))'), 'находит и по составу, не только по названию'); await a.type('#dbQ', 'индейк'); const one = await n();
  await a.type('#dbQ', 'индейк рис'); a.ok(await n() > 0 && await n() < one, 'несколько слов сужают'); await a.type('#dbQ', 'ыыы'); a.ok(await n() === 0, 'ничего'); await a.shot('02_none', false);
  await a.click('#dbList [data-act=lb_reset]'); a.ok(await n() === all && await a.ev('document.getElementById("dbQ").value===""'), 'сброс поиска');

  // 4. Фильтры
  const F = async (k, v) => a.click(`[data-act=lb_f][data-k="${k}"][data-v="${v}"]`);
  await a.click('[data-act=lb_filt]'); await F('maxT', 20); await F('minP', 30); await F('maxK', 600); await F('maxF', 20); await F('maxC', 60); await a.shot('03_filters', false);
  a.ok(await n() > 0 && await a.ev('lbList().every(({rec,mac})=>rec.t<=20&&mac[1]>=30&&mac[0]<=600&&mac[2]<=20&&mac[3]<=60)'), 'время и КБЖУ: ' + await n());
  a.ok((await a.ev('document.getElementById("lbGo").textContent')).includes(String(await n())), 'число на кнопке'); await a.click('#lbGo'); await a.sleep(250);
  a.ok(await a.ev('document.getElementById("sheet").hidden&&document.querySelector(".rfilt b").textContent==="5"'), 'видно, сколько фильтров задано'); await a.shot('04_filtered', false);
  await reset(); await a.click('[data-act=lb_tag][data-v=nomeat]'); await a.click('[data-act=lb_tag][data-v=fast]'); a.ok(await n() > 0 && await a.ev('lbList().every(x=>x.tags.includes("nomeat")&&x.tags.includes("fast"))'), 'метки вместе');
  await reset(); await a.click('[data-act=lb_stock]'); a.ok(await n() === 0, 'дома пусто — ничего');
  await a.ev('(()=>{dishById("lb_turkey_beans").items.forEach(([c,g])=>stPut(ownId(c)||ensureProd(c),g*2,"Покупка")); commit(false); render()})()');
  a.ok((await ids()).includes('lb_turkey_beans') && await a.ev('lbList().every(x=>prepCan(x.d,1).can>0)'), 'есть дома: ' + await n()); const home = await n();
  await a.click('[data-act=lb_filt]'); await F('stock', 'near'); a.ok(await n() > home && await a.ev('lbList().every(x=>prepCan(x.d,1).miss.length<=2)'), 'не хватает до двух'); await a.ev('(()=>{ST().items={};commit(false)})()');
  await reset(); for (const [v, f] of [['p', 'L.every((x,i)=>!i||L[i-1].mac[1]/L[i-1].mac[0]>=x.mac[1]/Math.max(1,x.mac[0])-1e-9||!L[i-1].mac[0])'], ['k', 'L.every((x,i)=>!i||L[i-1].mac[0]<=x.mac[0])'], ['t', 'L.every((x,i)=>!i||L[i-1].rec.t<=x.rec.t)']]) {
    await a.ev(`(()=>{const s=document.getElementById("lbSort"); s.value="${v}"; s.dispatchEvent(new Event("change",{bubbles:true}))})()`); a.ok(await a.ev(`(()=>{const L=lbList(); return LB.sort==="${v}"&&${f}})()`), 'порядок ' + v) }

  // 5. Избранное: карточка, страница рецепта и раздел — одно и то же поле
  await reset(); const id = (await ids()).find(x => !x.startsWith('my:')); await a.click(`.rfav[data-id="${id}"]`);
  a.ok(await a.ev(`S.favRec.includes("${id}")&&document.getElementById("sheet").hidden&&document.querySelector('.rfav[data-id="${id}"]').getAttribute("aria-pressed")==="true"`), 'звезда на карточке, страница не открылась');
  await a.click(`.dcard[data-id="${id}"]`); a.ok(/В избранном/.test(await a.ev('document.querySelector("[data-act=prep_fav]").innerText')), 'видно на странице рецепта'); await a.ev('closeSheet()');
  await a.click('[data-act=lb_cat][data-v=fav]'); a.ok((await ids()).join() === id, 'раздел «Избранное»'); await a.click(`.rfav[data-id="${id}"]`); a.ok(await n() === 0 && !(await J('S.favRec')).length, 'сняли');

  // 6. Страница рецепта: состав, шаги, действия
  await reset(); await a.ev('scrollTo(0,300)'); const y = await a.ev('scrollY');
  for (const q of ['z1', 'lb_turkey_beans', 'pm4']) { await a.ev(`(()=>{dbQ=${JSON.stringify('')}+dishById("${q}").name.toLowerCase(); render()})()`); await a.click(`.dcard[data-id="${q}"]`);
    a.ok(await a.ev(`document.getElementById("sheetTitle").textContent===dishById("${q}").name&&document.querySelectorAll("#sheet .steps li").length===cookInfo({recipe:"${q}",name:""}).steps.length&&document.querySelectorAll("#sheet .steps li").length>0`), q + ': название и шаги');
    a.ok(await a.ev('["cook_db","prep_fav","rc_ver","prep_n","prep_cooked","rp_ses"].every(k=>document.querySelector("#sheet [data-act="+k+"]"))'), q + ': действия на месте'); await a.shot('05_' + q, false); await a.ev('closeSheet()'); await a.sleep(250) }
  await reset(); await a.click('.dcard[data-id="my:cv1"]'); a.ok(/Отварите рис/.test(await a.ev('document.querySelector("#sheet .steps").innerText')), 'своё блюдо: страница с шагами');
  await a.click('#sheet [data-act=dedit]'); await a.sleep(250); a.ok(await a.ev('editDish&&editDish.id==="cv1"&&document.getElementById("sheet").hidden'), 'своё блюдо: изменить'); await reset();
  await a.click('.dcard[data-id="cv2"]'); a.ok(await a.ev('editDish&&editDish.id==="cv2"'), 'пустое блюдо — сразу в редактор'); await reset();

  // 7. iPhone: ничего не вылезает по ширине, по кнопкам удобно попасть
  for (const w of [320, 375, 390, 430]) { await a.send('Emulation.setDeviceMetricsOverride', { width: w, height: 844, deviceScaleFactor: 1, mobile: true }); await a.sleep(120);
    a.ok(await a.ev(`document.documentElement.scrollWidth<=${w}`), w + ': нет прокрутки вбок'); a.ok(await a.ev('[...document.querySelectorAll(".rgrid .rcard")].every(c=>{const b=c.getBoundingClientRect(); return b.left>=0&&b.right<=innerWidth&&c.scrollWidth<=c.clientWidth+1})'), w + ': карточки в экране') }
  a.ok(await a.ev('[".rfav",".rfilt",".rcat"].every(s=>{const b=document.querySelector(s).getBoundingClientRect(); return b.width>=44&&b.height>=44})'), 'кнопки не меньше 44 px');
  await a.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });

  // 7а. Фото: у каждого рецепта — своё с авторством или рисунок; ничего не грузится с чужих сайтов; связь переживает резервную копию
  await a.ev('performance.clearResourceTimings(), performance.setResourceTimingBufferSize(5000), 1');
  const R = await J(`(()=>{const o={photo:0,none:0,bad:[]}; ALLDB.forEach(d=>{const ph=LIBRARY.PHOTOS[d.id]; sheetDbDish(d.id); const f=document.querySelector("#sheet .rhero:not(.none)"), cr=document.querySelector("#sheet .rcredit"), x=lbCard({d,rec:RCP.fromBase(d),mac:recMac(d),tags:[],can:0,miss:null}), t=document.createElement("div"); t.innerHTML=x;
    if(ph){o.photo++; const l=[...cr.querySelectorAll("a")].map(y=>y.href), tx=cr.innerText; if(f.querySelector("img").getAttribute("src")!==ph.f||!f.querySelector(".rcr").innerText.includes(ph.by)||l[0]!==new URL(ph.src).href||!/^https:..creativecommons.org.(licenses.by(-sa)?.2.0|publicdomain.zero.1.0).$/.test(l[1])||!tx.includes(ph.by)||ph.title&&!tx.includes(ph.title)||!tx.includes(ph.lic)||!/обрезано/.test(tx)||t.querySelector("img").getAttribute("src")!==ph.f) o.bad.push(d.id)}
    else {o.none++; if(f||cr||!document.querySelector("#sheet .rhero.none svg")||t.querySelector("img")||!t.querySelector(".rph svg")||!t.querySelector(".ttl").textContent||!document.querySelector("#sheet .steps li")) o.bad.push(d.id)}}); closeSheet(); return o})()`);
  a.ok(!R.bad.length && R.photo + R.none === await a.ev('ALLDB.length'), 'фото с названием, автором, источником и лицензией или рисунок: ' + JSON.stringify(R)); a.log('photo', R.photo, 'placeholder', R.none);
  await reset(); for (let i = 0; i < 12; i++) { await a.ev('scrollTo(0,document.documentElement.scrollHeight)'); await a.sleep(150) }
  { const r = await J('performance.getEntriesByType("resource").map(x=>x.name)'), ext = r.filter(u => !u.startsWith(a.URL0)); a.ok(!ext.length && r.filter(u => u.includes('/img/r/')).length > 150, 'все фото — со своего адреса, чужих запросов нет: ' + r.length + ' ' + ext.slice(0, 3)) }
  { const sz = await J('[...document.querySelectorAll(".rgrid .rcard")].filter(c=>!c.querySelector("img")).map(c=>[c.querySelector(".rph").offsetWidth,c.querySelector(".rph").offsetHeight])'), ph = await J('[document.querySelector(".rgrid img").closest(".rph").offsetWidth,document.querySelector(".rgrid img").closest(".rph").offsetHeight]');
    a.ok(sz.length >= R.none && sz.every(x => x.join() === ph.join()), 'рисунок занимает то же место, что фото: ' + sz.length); await a.ev('document.querySelector(\'.rcard[data-id="z2"]\').scrollIntoView({block:"center"})'); await a.sleep(200); await a.shot('06_placeholder', false) }
  const viewed = await DATA(); // дальше тест сам создаёт свою версию
  { // своя версия рецепта с фото → копия → пустое приложение → восстановление: фото и авторство на месте, в самой копии фото рецептов нет
    await a.ev('(()=>{const b=document.createElement("button"); b.dataset.act="rc_ver"; b.dataset.id="o4"; document.body.append(b); b.click(); b.remove(); S.favRec=["o4"]; editDish=null; commit(false)})()');
    const my = await a.ev('"my:"+RCP.versionsOf(S,"o4")[0].id'), was = await a.ev(`JSON.stringify([photoOf("${my}"),photoOf("o4")])`), file = await a.ev('bkBuild().then(f=>f.text())');
    a.ok(JSON.parse(was)[0] && JSON.parse(was)[0].src === JSON.parse(was)[1].src, 'своя версия показывает фото исходного рецепта'); a.ok(!/img\/r\/|flickr/.test(file), 'копия не хранит фото рецептов — они часть приложения');
    await a.ev('(()=>{S.dishes=[];S.recMeta={};S.favRec=[];commit(false)})()'); a.ok(await a.ev(`photoOf("${my}")===null`), 'до восстановления версии нет');
    await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(file)}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(400); await a.go();
    a.ok(await a.ev(`JSON.stringify([photoOf("${my}"),photoOf("o4")])`) === was && await a.ev('S.favRec.includes("o4")'), 'после импорта и перезапуска фото, автор и лицензия те же');
    await a.ev(`(()=>{mode="food";tab="dishes";render();sheetDbDish("${my}")})()`); a.ok(await a.ev('document.querySelector("#sheet .rcredit").innerText.includes(LIBRARY.PHOTOS.o4.by)'), 'авторство видно и у своей версии'); await a.sleep(500); await a.shot('07_credit', false);
    await a.ev('closeSheet()') }

  // 8. Просмотр ничего не меняет в данных, рецепты прежние; фото с авторством и файлом
  a.ok(await a.ev('JSON.stringify(ALLDB)') === db, 'рецепты не изменились');
  { const x = JSON.parse(before), z = JSON.parse(viewed), d = Object.keys(z).filter(k => JSON.stringify(x[k]) !== JSON.stringify(z[k])); a.ok(d.every(k => ['stock', 'products'].includes(k)), 'изменились только запасы, которые добавил сам тест: ' + d) }
  a.ok(await a.ev('Promise.all(Object.values(LIBRARY.PHOTOS).map(p=>fetch(p.f).then(q=>q.ok))).then(x=>x.every(Boolean))'), 'файлы фото открываются');
  // без интернета: все фото докачиваются в свой кэш, и отдаёт их service worker именно оттуда (проба — фото, которого на сервере нет)
  await a.ev('navigator.serviceWorker.ready.then(()=>photoWarm())'); a.ok(await a.ev('caches.open(IMG_CACHE).then(c=>c.keys()).then(k=>k.length===new Set(Object.values(LIBRARY.PHOTOS).map(p=>p.f)).size)'), 'все фото в кэше');
  a.ok(await a.ev('caches.open(IMG_CACHE).then(c=>c.put("img/r/zz_probe.webp",new Response("x"))).then(()=>fetch("img/r/zz_probe.webp")).then(q=>q.ok&&!!navigator.serviceWorker.controller)'), 'фото отдаётся из кэша');
  await a.ev('photoWarm()'); a.ok(await a.ev('caches.open(IMG_CACHE).then(c=>c.match("img/r/zz_probe.webp")).then(x=>!x)'), 'лишнее фото из кэша убирается');
  a.ok(await a.ev('(async()=>{const b=document.createElement("div"); b.innerHTML=phHtml({f:"img/r/zz_none.webp"},"",false); document.body.append(b); await new Promise(r=>setTimeout(r,500)); const ok=!b.querySelector("img")&&!!b.querySelector("svg"); b.remove(); return ok})()'), 'нет фото — остаётся рисунок');
  a.ok(await a.ev('Object.values(LIBRARY.COVERS).every(id=>LIBRARY.PHOTOS[id])'), 'обложки разделов — с фото');
  await reset(); const t = await a.ev('(()=>{const s=performance.now(); for(let i=0;i<5;i++) render(); return Math.round((performance.now()-s)/5)})()'); a.log(`render catalog ${t}ms`); a.ok(t < 150, 'отрисовка каталога: ' + t + ' мс');
};
