// Эталонные снимки: ключевые цифры на тестовых данных при фиксированной дате (15.12.2026, 12:00).
// Любой этап миграции должен давать те же цифры, кроме изменений, названных заранее.
// Обновить эталон: GOLDEN_UPDATE=1 node test/e2e/run.mjs golden (только когда изменение задумано и проверено).
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'fixtures', 'golden.json');
export default async a => {
  // фиксированная дата для страницы: план, неделя и календарь не зависят от дня запуска
  await a.send('Page.enable');
  await a.send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const F=new Date(2026,11,15,12,0,0).getTime(), t0=performance.now(), R=Date;
    class D extends R{constructor(...x){if(!x.length) super(F+(performance.now()-t0)); else super(...x)} static now(){return F+(performance.now()-t0)}} window.Date=D})()` });
  await a.go(); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED, 'utf8'))})`); await a.go();
  const snap = await a.ev(`(()=>{const R=v=>Math.round(v*10)/10, M=m=>m.map(R);
    const out={date:isoToday()};
    out.targets=[0,1,2,3,4,5,6].map(d=>{const T=dayTarget(d); return [R(T.kcal),R(T.p),R(T.f),R(T.c)]});
    out.planDays=[0,1,2,3,4,5,6].map(d=>M(dayTotal(d)));
    out.slots=S.slots.map(s=>s.key+":"+s.variants.length);
    const need=shopNeed(); out.shopNeed=Object.keys(need).sort().map(id=>id+"="+R(need[id]));
    out.products=S.products.map(p=>p.id+":"+[p.kcal,p.p,p.f,p.c].join("/")).sort();
    out.dishesKcal=R(DISHDB.reduce((t,d)=>t+recMac(d)[0],0)); out.dishesN=DISHDB.length;
    out.calendar=Object.keys(S.dayLog||{}).sort().map(k=>k+":"+JSON.stringify(S.dayLog[k]));
    out.weights=S.weights.length+":"+R(S.weights.reduce((t,w)=>t+w.w,0));
    // этап 2: КБЖУ каждого рецепта базы и своих блюд; подбор меню на неделю (алгоритм этапа 0A)
    out.recipes=DISHDB.map(d=>d.id+":"+recMac(d).map(R).join("/"));
    out.ownDishes=S.dishes.map(d=>d.id+":"+sumItems(d.items).map(R).join("/"));
    out.menu=[0,1,2,3,4,5,6].map(d=>{let x=1000+d; const rnd=()=>{x=(x*1103515245+12345)%2147483648; return x/2147483648}; // свой генератор: подбор воспроизводим
      const res=MENU.planDay(Object.assign(menuOpt(d,isoOfDay(d),{}),{rnd})); return res?res.meals.map(m=>m.key+"="+m.dish.id+":"+R(m.mac?m.mac[0]:0)).join(" "):"—"});
    // операции с запасами: покупка, списание, еда вне плана, отмена
    ST().items={}; ST().log=[];
    const ch=P("chicken")?"chicken":ensureProd("chicken"), ri=P("rice")?"rice":ensureProd("rice");
    stPut(ch,1000,"Покупка"); stPut(ch,500,"Покупка"); stTake(ch,300,"Тест"); stPut(ri,1000,"Покупка");
    const x=stockForExtra({name:"Тест",pid:ri,g:120,kcal:400,p:10,f:1,c:80}); const afterEat=[R(stG(ch)),R(stG(ri))];
    stockUndoExtra(x); out.stock={afterEat, afterUndo:[R(stG(ch)),R(stG(ri))], log:ST().log.map(l=>l.why+":"+R(l.d))};
    return out})()`);
  if (process.env.GOLDEN_UPDATE || !fs.existsSync(FILE)) { fs.writeFileSync(FILE, JSON.stringify(snap, null, 1) + '\n'); a.log('эталон записан:', FILE); return }
  const ref = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  for (const k of new Set([...Object.keys(ref), ...Object.keys(snap)])) {
    const A = JSON.stringify(ref[k]), B = JSON.stringify(snap[k]);
    a.ok(A === B, `эталон «${k}» изменился:\n      было  ${String(A).slice(0, 300)}\n      стало ${String(B).slice(0, 300)}`);
  }
  a.log('сравнено с эталоном:', Object.keys(ref).join(', '));
};
