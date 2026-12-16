// Движение RATIO 2: каждое обещанное движение действительно запускается, длится недолго, не мешает нажатиям, а при «уменьшении движения» всё меняется сразу
export default async a => { const { ev, send, sleep } = a, ok = (c, m) => a.ok(c, m), js = e => ev(`(()=>{${e}})()`);
  const wait = async (e, n = 120) => { for (let i = 0; i < n; i++) { if (await ev(e)) return true; await sleep(100) } return false };
  const media = r => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: r ? 'reduce' : 'no-preference' }, { name: 'prefers-color-scheme', value: 'light' }] });
  await media(false); await a.go('new.html'); ok(await wait('document.documentElement.classList.contains("ready")'), 'страница не запустилась');
  await js('S.onboard=null; applyTemplate("food"); S.profile.manualKcal=1955; commit(); const p=wpDraft({seed:5,rules:{horizon:3,once:true,cooks:1,cookDays:[isoToday()],when:"day",maxT:45,cookT:45,budget:"mid",maxCost:3,src:["mp"]}}); wpAccept(p); APP.go("home")'); await sleep(1600);
  // что движется сразу после действия: имя ключевых кадров или «js» для element.animate, чей это элемент и сколько длится
  const run = (act, ms = 45) => ev(`(async()=>{document.getAnimations().forEach(x=>{try{x.finish()}catch(e){}}); ${act}; await new Promise(r=>setTimeout(r,${ms})); return document.getAnimations().filter(x=>x.playState!=="finished").map(x=>{const e=x.effect.target, t=x.effect.getComputedTiming(); return {n:x.animationName||x.transitionProperty||"js",c:e.tagName.toLowerCase()+"."+(e.className.baseVal??e.className)+(e.id?"#"+e.id:""),k:e.dataset?.key||"",d:t.duration+t.delay}})})()`);
  const has = (L, n, re = /./) => L.some(x => x.n === n && re.test(x.c + ' ' + x.k)), names = L => [...new Set(L.map(x => x.n + ' ' + x.c))].slice(0, 12).join(' | ');
  const check = (L, n, re, m) => ok(has(L, n, re), m + ': ' + names(L));

  // переход между экранами: раздел, вперёд, назад; карточки и фото
  let L = await run('document.querySelector("#nav [data-v=ration]").click()'); check(L, 'up', /./, 'раздел не появляется'); ok(L.filter(x => x.n === 'up' || x.n === 'fade').every(x => x.d <= 450), 'экран появляется слишком долго');
  ok(await ev('document.querySelectorAll("#app button").length>5&&getComputedStyle(app).pointerEvents!=="none"'), 'во время появления экран нельзя нажимать');
  L = await run('APP.go("library")'); check(L, 'fwd', /./, 'нет движения вперёд'); await sleep(1500); ok(!await ev('app.classList.contains("in")'), 'метка появления не снята');
  L = await run('document.querySelector("#app [data-n=back]").click()', 60); check(L, 'bwd', /./, 'нет движения назад');

  // кольцо, полосы БЖУ и числа после «Съел»; галочка
  L = await run('APP.go("home")'); check(L, 'turn', /./, 'кольцо не заполняется'); check(L, 'wide', /./, 'полосы не заполняются'); await sleep(1500);
  const num0 = await ev('document.querySelector(".cal .num").textContent'); await js('window._n=[]; window._o=new MutationObserver(()=>_n.push(document.querySelector(".cal .num").textContent)); _o.observe(document.querySelector(".cal"),{subtree:true,characterData:true,childList:true})');
  ok(await ev('!!document.querySelector("#app .ml .okb")'), 'нет кнопки «Съел»'); L = await run('document.querySelector("#app .ml .okb").click()', 60);
  ok(has(L, 'stroke-dashoffset') || has(L, 'stroke-dasharray'), 'кольцо не доезжает: ' + names(L)); ok(has(L, 'transform', /^s\\./) || L.some(x => x.n === 'transform' || x.n === 'width'), 'полосы не доезжают: ' + names(L)); await sleep(700);
  const seen = await ev('[...new Set(_n)]'); ok(seen.length > 3 && seen.at(-1) !== num0, 'число калорий меняется рывком: ' + JSON.stringify([num0, seen.slice(0, 5)]));

  // нажатие кнопки и центральный «+», окно снизу
  ok(await ev('[...document.styleSheets].flatMap(s=>{try{return [...s.cssRules]}catch(e){return []}}).some(r=>/\\.bt[^,]*:active/.test(r.selectorText||"")&&/scale/.test(r.style.transform))'), 'кнопка не отзывается на нажатие');
  L = await run('document.querySelector("#nav .pl").click()', 60); ok(L.some(x => /i/.test(x.c) && x.n === 'transform'), '«+» не поворачивается: ' + names(L)); ok(L.some(x => /sheet/.test(x.c)), 'окно не выезжает: ' + names(L)); await sleep(500);
  await js('closeSheet()'); ok(await ev('sheet.classList.contains("closing")&&!sheet.hidden'), 'окно исчезает без движения'); await sleep(500); ok(await ev('sheet.hidden'), 'окно не закрылось');

  // смена дня и 1 день / 3 дня / неделя
  await js('APP.go("ration")'); await sleep(1500); L = await run('document.querySelectorAll("#app .wd [data-n],#app .ws [data-n=date],#app .ws button:not(.sh)")[5].click()'); ok(has(L, 'js'), 'день меняется без движения: ' + names(L)); await sleep(500);
  L = await run('document.querySelector("#app .sg [data-n=span][data-v=\\"3\\"]").click()'); ok(has(L, 'js'), '«3 дня» без движения: ' + names(L)); ok(has(L, 'transform') || has(L, 'translate') || has(L, 'left'), 'черта вкладки не едет: ' + names(L)); await sleep(500);

  // новое блюдо и убранное блюдо
  await js('S.wplan=null; S.dayMenus={}; commit(); APP.U.span=1; APP.U.date=isoToday(); APP.go("ration"); APP.paint()'); await sleep(1500);
  L = await run('CORE.setDish(isoToday(),"dinner",ALLDB.find(x=>x.name==="Греческая курица с рисом"),1); APP.paint()'); ok(has(L, 'js') || L.some(x => /ld/.test(x.c)), 'новое блюдо без движения: ' + names(L));

  // покупки: строка отмечается, гаснет, остальные подъезжают
  await js('APP.go("shop")'); await sleep(1500); const rows = await ev('document.querySelectorAll("#app [data-key] .cb").length'); ok(rows > 3, 'нет списка покупок');
  L = await run('document.querySelector("#app [data-key] .cb").click()', 40); ok(await ev('!!document.querySelector("#fx .fly")'), 'купленная строка исчезает сразу: ' + names(L)); ok(L.filter(x => x.n === 'js').length > 2, 'соседние строки не подъезжают: ' + names(L));
  await js('document.querySelector("#app [data-key] .cb").click()'); await sleep(900); ok(await ev('!document.querySelector("#fx .fly")'), 'след строки не убран'); ok(await ev('document.querySelectorAll("#app [data-key] .cb[aria-pressed=true]").length') >= 2, 'вторая отметка подряд не сработала');

  // графики
  await js('for(let i=1;i<40;i++) S.dayLog[isoAdd(isoToday(),-i)]={k:1500+i*20,p:130,f:50,c:150,tk:1955,tp:140,n:4,of:4,ex:0}; commit(); APP.go("progress")'); await sleep(120); L = await run('APP.go("home");APP.go("progress")', 60); check(L, 'rise', /./, 'столбцы не растут');
  await sleep(1300); L = await run('document.querySelector("#app .sg [data-n=per]:not([aria-pressed=true])").click()', 45); ok(has(L, 'rise') || has(L, 'height') || has(L, 'transform'), 'график меняется без движения: ' + names(L));

  // завершение готовки: знак поверх экрана, нажатиям не мешает, сам уходит
  await js('MO.done("Всё приготовлено")'); ok(await ev('!!document.querySelector("#fx .donefx")&&getComputedStyle(fx).pointerEvents==="none"'), 'нет знака завершения'); await sleep(1600); ok(await ev('!document.querySelector("#fx .donefx")'), 'знак не ушёл');
  await js('openSheet("Тренировка завершена","<p>1</p>")'); ok(await ev('!!document.querySelector("#fx .donefx")'), 'нет знака в конце тренировки'); await js('closeSheet()'); await sleep(1600);

  // уменьшение движения: ничего не едет, а всё остальное работает
  await media(true); await js('APP.go("ration")'); await sleep(200); L = await run('APP.go("home")', 60); ok(!L.length, 'движение не отключилось: ' + names(L));
  await js('APP.go("shop")'); await sleep(150); const left = await ev('document.querySelectorAll("#app [data-key] .cb[aria-pressed=false]").length'); await js('document.querySelector("#app [data-key] .cb[aria-pressed=false]").click()'); await sleep(60); ok(await ev('!document.querySelector("#fx .fly")'), 'строка едет при уменьшении движения'); ok(await ev('document.querySelectorAll("#app [data-key] .cb[aria-pressed=false]").length') === left - 1, 'покупка не отметилась');
  await js('openSheet("Проверка","<p>1</p>")'); await js('closeSheet()'); await sleep(80); ok(await ev('sheet.hidden'), 'окно закрывается с задержкой'); await media(false) };
