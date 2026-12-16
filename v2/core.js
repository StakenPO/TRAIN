/* RATIO 2 — слой между экранами и движком. Здесь нет разметки и нет своих данных.
   Читает и пишет те же S.dayMenus, S.wplan, S.prep, S.stock, S.shop теми же функциями, что и прежняя версия.
   День бывает трёх видов: день принятого плана (правки через wpEdit, целиком или никак), день со своим меню (S.dayMenus)
   и обычный рацион. Первая правка обычного дня записывает его меню на эту дату; повторяющийся рацион не меняется. */
(function(){
"use strict";
const C={};
const LAB={b:"Завтрак",l:"Обед",d:"Ужин",s:"Перекус"};

/* ---------- Фото ---------- */
// фото блюда; у приёма без рецепта — фото блюда базы с почти тем же составом, иначе ничего
const essOf=items=>new Set(items.filter(([,g])=>num(g)>=25).map(([c])=>grpKey(c))); let similar={};
C.photo=(dish,name,items)=>{const p=dish&&photoOf(dish); if(p) return p.f; if(dish&&dishById(dish)&&!String(dish).startsWith("my:")) return null; // у блюда базы нет снимка — чужой не показываем
  const nm=String(name||"").trim().toLowerCase(); if(!nm) return null;
  const key=nm+"|"+(items||[]).map(i=>i.pid).join(","); if(key in similar) return similar[key]; const ex=ALLDB.find(d=>d.name.toLowerCase()===nm&&photoOf(d.id)); if(ex) return similar[key]=photoOf(ex.id).f;
  const plain=photoOf("n:"+(items||[]).filter(i=>num(i.g)>=25).map(i=>i.pid).join(",")); if(plain) return similar[key]=plain.f; // простой приём без рецепта: снимок сделан ровно под этот набор продуктов
  const a=essOf((items||[]).map(i=>[i.pid,i.g])); let best=null, bs=0; if(a.size>2) ALLDB.forEach(d=>{const ph=photoOf(d.id); if(!ph||/bake|soup|wrap/.test(catOfRec(d.id)||"")) return; const b=essOf(d.items); if(!b.size) return; let n=0; a.forEach(x=>{if(b.has(x)) n++}); const s=n/(a.size+b.size-n); if(s>bs){bs=s; best=ph.f}});
  return similar[key]=bs>=0.6?best:null};

/* ---------- Чтение дня ---------- */
let wkMemo=null; C.reset=()=>{wkMemo=null; fillBlank()};
const week=()=>{if(!wkMemo) try{wkMemo=wpWeek()}catch(e){console.warn(e); wkMemo={days:[],status:{level:"none"},short:{products:[],portions:[]}}} return wkMemo};
C.week=week;
C.day=(iso,view)=>{const today=isoToday(), T=dayTarget(wdOf(iso)), V=(view||week()).days.find(d=>d.iso===iso); ensureToday();
  const meals=S.slots.map((s,si)=>{const w=V&&V.meals.find(m=>m.slot===s.key), eaten=iso===today&&S.eaten.done.includes(s.key), dm=dmMeal(iso,s.key), raw=!blank(iso)&&mealOnDate(s,iso)||{}, src=iso===today?mealFor(s,todayIdx):raw;
    let items=(src.items||[]).map(i=>({pid:i.pid,g:num(i.g)})), name=src.name||"", dish=dm?dm.dish:raw.recipe||(raw.dish?"my:"+raw.dish:null), mac=sumItems(items), from="fresh", off=!!(dm&&dm.off), k=num(dm&&dm.k)||1;
    if(w){if(view){name=w.name; dish=w.dish; k=num(w.k)||1; items=(w.items||[]).map(([pid,g])=>({pid,g})); mac=w.mac} else if(w.mac) mac=w.mac; from=w.from; if(w.from==="cook"&&!w.mac){mac=null; name=w.name; dish=null; items=[]}}
    if(eaten&&!w) mac=mac.map(x=>x*partOf(s.key));
    const empty=off||!eaten&&!(mac&&mac[0]>0)&&from!=="cook";
    return {slot:s.key,si,title:s.name,name:off?"Без этого приёма":empty?"":name.replace(DAYTAG,""),dish:empty?null:dish,items,mac,k,eaten,part:eaten?partOf(s.key):1,off,empty,lock:!!(dm&&dm.lock),from,why:w&&w.why&&!(dm&&!dm.name&&!off&&!items.length&&!dm.bind)?w.why:null, /* приём, очищенный вами, — не нехватка */
      cook:w&&w.cook||null,box:w&&w.box||(dm&&dm.ready)||null,fit:iso===today&&!view&&fitOn(s.key),photo:empty?null:C.photo(dish,name,items),cat:!empty&&dish&&catOfRec(dish)||""}});
  const extra=iso===today?extrasToday():((S.extras||{})[dkOf(pDate(iso))]||[]), tot=meals.reduce((a,m)=>m.mac?add(a,m.mac):a,Z()), ex=extra.reduce((a,x)=>add(a,exMac(x)),Z());
  return {iso,plan:wpDay(iso),menu:!!DM(iso),T,meals,extra,tot:add(tot,ex),part:meals.some(m=>!m.mac),log:(S.dayLog||{})[iso]||null,past:iso<today,today:iso===today}};
C.fact=()=>{const T=dayTarget(todayIdx), f=factToday(); return {T,f,left:T.kcal-f[0],pct:T.kcal>0?f[0]/T.kcal:0}};
C.kind=iso=>wpDay(iso)?"plan":DM(iso)?"menu":"base";

/* ---------- Правка дня ---------- */
const ERR={fixed:"Этот приём уже съеден или относится к прошедшему дню",lock:"Это изменило бы закреплённое блюдо",mixed:"Нельзя поменять местами день плана и обычный день",dish:"В блюде нет продуктов",write:"Не получилось сохранить, данные прежние"};
C.err=e=>ERR[e]||ERR.write;
C.can=(iso,slot)=>iso>=isoToday()&&!(iso===isoToday()&&S.eaten.date===dateKey&&S.eaten.done.includes(slot));
const bare=items=>items.map(i=>({pid:i.pid,g:num(i.g)})).filter(i=>i.g>0);
const costOf=items=>Math.round(items.reduce((a,i)=>a+priceOf(i.pid)*num(i.g)/1000,0)*100)/100;
// записать меню даты: то, что в этом дне сейчас. Подгонка сегодняшних граммов становится обычными граммами, чтобы правка не изменилась после сохранения
function own(iso){const cur=S.slots.map(s=>{const m=dmMeal(iso,s.key); if(m) return m; if(blank(iso)) return HOLE(s.key); const v=mealOnDate(s,iso)||{}; return {slot:s.key,dish:v.recipe||(v.dish?"my:"+v.dish:null),name:(v.name||"").replace(DAYTAG,""),cost:costOf(v.items||[]),items:bare(v.items||[])}});
  const fit=iso===isoToday()?S.slots.filter(s=>fitOn(s.key)).map(s=>[s.key,bare(mealFor(s,todayIdx).items)]):[];
  if(!S.dayMenus||typeof S.dayMenus!=="object") S.dayMenus={}; const dm=S.dayMenus[iso]=Object.assign({},DM(iso)||{},{meals:cur,man:true}); fit.forEach(([k,items])=>{dmMeal(iso,k).items=items}); return dm}
function seal(iso){const dm=DM(iso); dm.created=Date.now(); dm.cost=Math.round(dm.meals.reduce((a,m)=>a+num(m.cost),0)*100)/100;
  if(iso===isoToday()){if(S.eaten.fit) S.slots.forEach(s=>{if(!S.eaten.done.includes(s.key)) delete S.eaten.fit[s.key]}); dm.offAt=dayOff(); delete S.eaten.fitSig}}
// fn(меню дня) меняет приёмы slots; в дне плана — через wpEdit: при ошибке всё возвращается
function edit(cells,fn){if(cells.some(([i,k])=>!C.can(i,k))) return {ok:false,error:"fixed"}; const isos=[...new Set(cells.map(c=>c[0]))], plan=isos.map(i=>wpDay(i));
  if(plan.some(x=>x!==plan[0])) return {ok:false,error:"mixed"};
  if(plan[0]) return wpEdit(()=>{const x=fn(); if(x&&x.ok===false) return x; WP().rev++; isos.forEach(i=>{const dm=DM(i); dm.cost=Math.round(dm.meals.reduce((a,m)=>a+num(m.cost),0)*100)/100}); return {ok:true}},cells.map(c=>c.join("|")));
  const before=JSON.stringify(S); try{isos.forEach(own); const x=fn(); if(x&&x.ok===false){wpBack(before); return x} isos.forEach(seal); commit(); return {ok:true}}catch(e){console.error(e); wpBack(before); return {ok:false,error:"write"}}}
const put=(iso,slot,m)=>{const dm=DM(iso), i=dm.meals.findIndex(x=>x.slot===slot), v=Object.assign({slot},m); if(i>=0) dm.meals[i]=v; else dm.meals.push(v); dm.meals.sort((a,b)=>S.slots.findIndex(x=>x.key===a.slot)-S.slots.findIndex(x=>x.key===b.slot))};
// порция меняется целиком: пропорции рецепта сохраняются, штучное округляется до половинок
C.scale=(rec,k)=>rec.items.filter(x=>num(x[1])>0).map(([c,g])=>[c,k===1?num(g):snapG(srcOf(c),num(g)*k)]);
// сколько КБЖУ остаётся на приём: остаток дня делится между ним и ещё пустыми приёмами по их обычным долям
C.room=(iso,slot)=>{const d=C.day(iso), T=[d.T.kcal,d.T.p,d.T.f,d.T.c], sh=slotShares(wdOf(iso)), share=k=>sh[S.slots.findIndex(s=>s.key===k)]||0.1, me=d.meals.find(x=>x.slot===slot);
  if(d.part) return T.map(v=>v*share(slot)); const open=d.meals.filter(x=>x.slot!==slot&&x.empty&&!x.off&&!x.eaten).reduce((a,x)=>a+share(x.slot),0), q=share(slot)/(share(slot)+open);
  return T.map((v,i)=>Math.max(0,v-d.tot[i]+(me&&me.mac?me.mac[i]:0))*q)};
// во сколько раз взять рецепт, чтобы день сошёлся с нормой
C.autoK=(iso,slot,rec,room)=>{const m=recMac(rec)[0]; return m>0?Math.round(Math.min(1.8,Math.max(0.6,(room||C.room(iso,slot))[0]/m))*10)/10:1};
C.setDish=(iso,slot,rec,k)=>{k=num(k)||1; if(!rec||!rec.items||!rec.items.length) return {ok:false,error:"dish"}; return edit([[iso,slot]],()=>{const items=wpItems(C.scale(rec,k)); put(iso,slot,{dish:rec.id,name:rec.name,k,cost:costOf(items),items,...(wpDay(iso)?{lock:true}:{})})})};
C.setItems=(iso,slot,items,k)=>edit([[iso,slot]],()=>{const m=dmMeal(iso,slot), L=bare(items), had=m&&!m.off&&m.name&&m.name!==(S.slots.find(s=>s.key===slot)||{}).name; if(!L.length) return {ok:false,error:"dish"}; put(iso,slot,{dish:m&&m.dish||null,name:had&&(m.dish||(m.items||[]).length>1)?m.name:L.length===1?ruOf(P(L[0].pid)):"Свой набор",k:num(k)||1,cost:costOf(L),items:L,...(wpDay(iso)?{lock:true}:{})})});
C.clear=(iso,slot)=>edit([[iso,slot]],()=>put(iso,slot,{dish:null,name:"Пропуск",cost:0,items:[],off:"skip"}));
C.swap=(a,b)=>edit([a,b],()=>{const x=dmMeal(a[0],a[1]), y=dmMeal(b[0],b[1]); if(!x||!y) return {ok:false,error:"dish"}; const [ia,ib]=[a.join("|"),b.join("|")];
  if(wpDay(a[0])) wpOwn().forEach(({d})=>{if(d.got) d.got=d.got.map(z=>z===ia?ib:z===ib?ia:z)});
  const cx=Object.assign({},x), cy=Object.assign({},y); delete cx.slot; delete cy.slot; put(a[0],a[1],cy); put(b[0],b[1],cx)});
C.lock=(iso,slot,on)=>wpEdit(()=>wpPutLock(iso,slot,on),[iso+"|"+slot]);
C.setBox=(iso,slot,b)=>edit([[iso,slot]],()=>{const items=b.items.map(([pid,g])=>({pid,g})); if(wpDay(iso)) put(iso,slot,{dish:b.dish||null,name:b.name,k:1,cost:0,items,bind:{rd:b.id},rec:{items:clone(items)},ready:b.id,lock:true}); else put(iso,slot,{dish:b.dish||"rd:"+b.id,name:b.name,cost:0,items,ready:b.id})});
// вернуть дню обычный рацион
C.resetDay=iso=>{if(wpDay(iso)||!DM(iso)) return; const dm=DM(iso), keep=iso===isoToday()?dm.meals.filter(m=>S.eaten.done.includes(m.slot)):[]; if(keep.length) dm.meals=keep; else delete S.dayMenus[iso]; delete S.eaten.fitSig; commit()};
/* ---------- Чистый рацион ---------- */
/* «Сбросить всё»: S.profile.baseOff — повторяющийся рацион больше не подставляется сам. Ближайшие 7 дней получают пустые меню
   (их понимают и покупки, и прежняя версия), дальше дни показываются пустыми. Сами блюда обычного рациона не стираются */
const HOLE=slot=>({slot,dish:null,name:"",cost:0,items:[]});
const ate=iso=>iso===isoToday()&&S.eaten&&S.eaten.date===dateKey&&S.eaten.done.length>0; // сегодня уже ели — меню дня не подменяем
const blank=iso=>!!(S.profile&&S.profile.baseOff)&&iso>=isoToday()&&!DM(iso)&&!ate(iso);
const fillBlank=()=>{if(!S||!S.slots||!(S.profile&&S.profile.baseOff)) return; if(!S.dayMenus||typeof S.dayMenus!=="object") S.dayMenus={};
  wkIsos().forEach(iso=>{if(blank(iso)) S.dayMenus[iso]={created:Date.now(),cost:0,meals:S.slots.map(s=>HOLE(s.key)),man:true}})};
const hasBase=()=>S.slots.some(s=>s.variants.some(v=>(v.items||[]).some(i=>num(i.g)>0)));
C.canBase=()=>!!S.profile.baseOff&&hasBase();
C.baseBack=()=>{delete S.profile.baseOff; Object.keys(S.dayMenus||{}).forEach(iso=>{const dm=DM(iso); if(iso>=isoToday()&&!wpDay(iso)&&dm.man&&dm.meals.every(m=>!m.off&&!(m.items||[]).length)) delete S.dayMenus[iso]}); delete S.eaten.fitSig; commit()};
const tpl0=window.applyTemplate; window.applyTemplate=function(w){const x=tpl0(w); if(w!=="train"&&S.profile.baseOff) C.baseBack(); return x};
// вместо блюд — пустые приёмы. Съеденное сегодня остаётся; если очищаются все дни плана, уходит и сам план с его готовками
C.clearDays=isos=>{const t=isoToday(), L=isos.filter(i=>i>=t), before=JSON.stringify(S);
  try{const pd=wkIsos().filter(wpDay); if(pd.length&&pd.every(i=>L.includes(i))) wpCancel();
    for(const g of [L.filter(wpDay),L.filter(i=>!wpDay(i))]){const cells=g.flatMap(i=>S.slots.map(s=>[i,s.key])).filter(([i,k])=>C.can(i,k)); if(!cells.length) continue;
      const x=edit(cells,()=>cells.forEach(([i,k])=>put(i,k,HOLE(k)))); if(!x.ok){wpBack(before); return x}}
    return {ok:true}}catch(e){console.error(e); wpBack(before); return {ok:false,error:"write"}}};
// рацион, запланированные готовки и покупки под них. Запасы, контейнеры, съеденное, вес и история остаются
C.clearAll=()=>{const before=JSON.stringify(S), t=isoToday();
  try{if(WP()) wpCancel(); S.mplan=null; PRP().ses.forEach(s=>{s.dishes=(s.dishes||[]).filter(d=>d.done)}); PRP().ses=PRP().ses.filter(s=>s.dishes.length);
    const wk=wkIsos(); Object.keys(S.dayMenus||{}).forEach(i=>{if(i>t&&!wk.includes(i)) delete S.dayMenus[i]});
    S.profile.baseOff=true; const x=C.clearDays(wk); if(!x.ok){wpBack(before); return x} fillBlank();
    const sh=SH(); sh.bought={}; sh.extra=[]; delete sh.lot; commit(); return {ok:true}}catch(e){console.error(e); wpBack(before); return {ok:false,error:"write"}}};

/* ---------- Порции под норму ---------- */
/* Сначала меняется вся порция блюда, потом понемногу его главные продукты: источник белка, углеводов и жира (до трети от порции).
   Овощи и приправы идут за порцией. Приёмы из общей готовки, из контейнеров и съеденные не трогаются */
const kindOf=pid=>{const p=prodOf(pid), k=num(p&&p.kcal); if(!(k>=45)) return "v"; return num(p.p)*4/k>=0.35?"p":num(p.f)*9/k>=0.7?"f":num(p.c)*4/k>=0.6?"c":"v"};
const miss=(m,T)=>{const q=(v,t)=>t>0?(v-t)/t:0, k=q(m[0],T.kcal), p=q(m[1],T.p), f=q(m[2],T.f), c=q(m[3],T.c); return 8*k*k+(p<0?4:1)*p*p+(f>0?1.2:0.4)*f*f+0.5*c*c};
C.miss=miss;
function solve(fixed,V,T){const G=["p","c","f"], X=V.map(v=>{const by={p:Z(),c:Z(),f:Z(),v:Z()}, hi={p:9,c:9,f:9}; v.items.forEach(i=>{const t=kindOf(i.pid), g=num(i.g); by[t]=add(by[t],sumItems([i])); if(t!=="v"&&g>0) hi[t]=Math.min(hi[t],Math.max(1,num(maxGOf(i.pid))/g))}); return {by,hi,s:1,h:{p:1,c:1,f:1},lo:Math.min(1,0.5/v.k),up:Math.max(1,2/v.k)}});
  const tot=()=>X.reduce((a,x)=>{["p","c","f","v"].forEach(t=>{const q=x.s*(x.h[t]||1); a=a.map((v,i)=>v+x.by[t][i]*q)}); return a},fixed.slice());
  const part=x=>["p","c","f","v"].reduce((a,t)=>a+x.by[t][0]*x.s*(x.h[t]||1),0);
  const cost=()=>miss(tot(),T)+X.reduce((a,x,i)=>a+(V[i].t&&T.kcal>0?3*((part(x)-V[i].t)/T.kcal)**2:0)+0.02*(x.s-1)**2+G.reduce((b,t)=>b+0.06*(x.h[t]-1)**2,0),0); let best=cost();
  const go=(o,k,lo,hi)=>{let ch=false; for(const d of [0.2,-0.2,0.05,-0.05,0.01,-0.01]) for(;;){const was=o[k], v=was+d; if(v<lo||v>hi) break; o[k]=v; const c=cost(); if(c<best-1e-9){best=c; ch=true} else {o[k]=was; break}} return ch};
  for(let n=0;n<60;n++){let ch=false; X.forEach(x=>{ch=go(x,"s",x.lo,Math.min(x.up,...G.map(t=>x.by[t][0]>0?x.hi[t]/x.h[t]:9)))||ch}); if(!ch) break}
  for(let n=0;n<60;n++){let ch=false; X.forEach(x=>{ch=go(x,"s",x.lo,x.up)||ch; G.forEach(t=>{if(x.by[t][0]>0) ch=go(x.h,t,0.7,Math.min(1.35,Math.max(1,x.hi[t]/x.s)))||ch})}); if(!ch) break}
  // граммы — удобными числами, остаток разницы добираем шагами по 5 г
  const out=V.map((v,i)=>v.items.map(it=>{const t=kindOf(it.pid), g=num(it.g)*X[i].s*(X[i].h[t]||1), n=snapG(prodOf(it.pid),g); return {pid:it.pid,g:n>0&&Math.abs(n/g-1)<0.6?n:Math.round(g*2)/2||num(it.g)}})); // четверть яйца в запеканке не становится целым яйцом
  let m=add(fixed,sumItems(out.flat())), e=miss(m,T);
  for(let n=0;n<40;n++){let b=null; out.forEach((L,i)=>L.forEach((it,j)=>{const t=kindOf(it.pid), u=unitSpec(prodOf(it.pid)), g0=num(V[i].items[j].g); if(t==="v"||g0<20||u&&!u.ml) return; for(const d of [5,-5]){const g=it.g+d; if(g<g0*X[i].s*0.65||g>Math.max(g0,Math.min(num(maxGOf(it.pid)),g0*X[i].s*1.4))) continue; const q=miss(add(m,sumItems([{pid:it.pid,g:d}])),T); if(q<e-1e-4&&(!b||q<b.q)) b={q,it,d}}})); if(!b) break; b.it.g+=b.d; m=add(m,sumItems([{pid:b.it.pid,g:b.d}])); e=b.q}
  return {items:out,mac:m}}
const free=(iso,m)=>C.can(iso,m.slot)&&!m.empty&&!m.off&&m.from==="fresh"&&!m.box&&!m.why&&m.items.length>0&&!!m.mac;
/* Подогнать день. o.only(приём) — какие приёмы можно менять, o.T — к чему вести (без него — норма дня), o.dry — только посчитать */
C.fitDay=(iso,o)=>{o=o||{}; const d=C.day(iso); if(d.part||d.past) return {ok:false,error:"part"}; const L=d.meals.filter(m=>free(iso,m)&&(!o.only||o.only(m))), T=o.T||d.T; if(!L.length) return {ok:false,error:"none"};
  // отсчёт — от рецепта, а не от нынешних граммов: повторная подгонка даёт то же самое. Состав, изменённый руками, меняется от себя
  const base=m=>{const rec=m.dish&&dishById(m.dish), I=rec?wpItems(C.scale(rec,1)):null, q=new Set(m.items.map(i=>i.pid)); return I&&I.length===q.size&&I.every(i=>q.has(i.pid))?{items:I,k:1}:{items:m.items,k:m.k}};
  const fixed=d.tot.map((v,i)=>v-L.reduce((a,m)=>a+m.mac[i],0)), sh=slotShares(wdOf(iso)), q=m=>sh[m.si]||0.1, Q=L.reduce((a,m)=>a+q(m),0);
  // t — обычная доля приёма: обед не становится меньше перекуса ради пары граммов белка
  const x=solve(fixed,L.map(m=>Object.assign(base(m),{t:o.T?0:Math.max(0,T.kcal-fixed[0])*q(m)/Q})),T), was=miss(d.tot,T), now=miss(x.mac,T), ch=L.map((m,i)=>({m,items:x.items[i]})).filter(q=>JSON.stringify(q.items)!==JSON.stringify(bare(q.m.items)));
  const R={ok:true,n:was-now>0.004?ch.length:0,before:d.tot,after:x.mac,T}; if(o.dry||!R.n) return R;
  const z=edit(ch.map(q=>[iso,q.m.slot]),()=>ch.forEach(({m,items})=>{const e=dmMeal(iso,m.slot), rec=m.dish&&dishById(m.dish), b=rec?recMac(rec)[0]:m.mac[0]/(m.k||1); e.items=items; e.k=b>0?Math.max(0.1,Math.round(sumItems(items)[0]/b*10)/10):1; e.cost=costOf(items)}));
  return z.ok?R:z};
/* У продукта поменялись КБЖУ (old — прежние на 100 г): порции ближайших дней, где он есть, возвращаются к норме.
   Если день и раньше был не по норме (или ещё не собран), порция возвращается к тому, что давала до правки */
C.refit=(pid,old)=>{let days=0, batch=false; for(let k=0;k<7;k++){const iso=isoAdd(isoToday(),k), d=C.day(iso), U=d.meals.filter(m=>!m.eaten&&m.items.some(i=>i.pid===pid)); if(!U.length) continue; const F=U.filter(m=>free(iso,m)); if(F.length<U.length) batch=true; if(d.part) continue;
    const p=P(pid), df=["kcal","p","f","c"].map(x=>num(p[x])-num(old[x])), g=U.reduce((a,m)=>a+m.items.reduce((b,i)=>b+(i.pid===pid?num(i.g):0),0),0)/100, was=d.tot.map((v,i)=>v-df[i]*g), full=!d.meals.some(m=>m.empty&&!m.off&&!m.eaten), near=full&&Math.abs(was[0]-d.T.kcal)<=d.T.kcal*0.1;
    const x=C.fitDay(iso,{T:near?d.T:{kcal:was[0],p:was[1],f:was[2],c:was[3]},only:F.length?m=>F.some(y=>y.slot===m.slot):null}); if(x.ok&&x.n) days++}
  return {days,batch}};
// меню, поправленное руками, движок не пересобирает: контейнер, которого больше нет, просто освобождает приём
const replan0=window.rdReplan; window.rdReplan=function(iso,slots){const dm=DM(iso); if(!dm||!dm.man) return replan0(iso,slots);
  dm.meals.forEach((m,i)=>{if(m.ready&&!rdById(m.ready)&&!(iso===isoToday()&&S.eaten.done.includes(m.slot))) dm.meals[i]={slot:m.slot,dish:null,name:"",cost:0,items:[]}})};
C.eatDish=(rec,k)=>{const items=wpItems(C.scale(rec,k)), m=sumItems(items).map(v=>Math.round(v*10)/10); addExtra({name:rec.name,kcal:m[0],p:m[1],f:m[2],c:m[3],items:items.map(i=>[i.pid,i.g])}); commit()};
// вчерашние приёмы на сегодня: съеденное сегодня не меняется, контейнеры становятся обычными блюдами
C.yMeals=()=>{const y=isoAdd(isoToday(),-1); return S.slots.map(s=>{const m=dmMeal(y,s.key)||mealOnDate(s,y)||{}; return {slot:s.key,title:s.name,dish:m.dish||m.recipe||null,name:m.name||"",k:num(m.k)||1,items:m.off?[]:bare(m.items||[])}})};
C.repeat=eat=>{const t=isoToday(), L=C.yMeals().filter(m=>m.items.length&&C.can(t,m.slot)); if(!L.length) return {ok:false,error:"dish"};
  const x=edit(L.map(m=>[t,m.slot]),()=>L.forEach(m=>put(t,m.slot,{dish:m.dish,name:m.name,k:m.k,cost:costOf(m.items),items:clone(m.items),...(wpDay(t)?{lock:true}:{})}))); if(x.ok&&eat){L.forEach(m=>eatKey(m.slot)); commit()} return x};
/* ---------- Поиск ---------- */
// слово без окончания: «курицей» находит «курица», «рисом» — «рис»; предлоги не считаются
C.words=q=>edKey(q).split(" ").filter(w=>w.length>1&&!/^(из|на|по|со|во|от|до|для|без|под|над)$/.test(w)).map(w=>{const s=w.replace(/(иями|ями|ами|ого|его|ому|ему|ыми|ими|ией|ей|ой|ом|ем|ам|ям|ах|ях|ую|юю|ая|яя|ое|ее|ые|ие|ый|ий|ов|ев|а|я|о|е|у|ю|ы|и|ь|й)$/,""); return s.length>=3?s:w});
C.hit=(text,W)=>{const t=edKey(text); return W.every(w=>t.includes(w))};
C.hasSlot=k=>S.slots.some(s=>s.key===k);
C.addLate=()=>{if(C.hasSlot("late")) return; S.slots.push({key:"late",name:"Перед сном",variants:[{name:"Перед сном",items:[]}]}); commit()};

/* ---------- Подборки ---------- */
/* Подборка Mealprep (v2/mealprep.js) добавляется к блюдам базы: те же функции, данные пользователя не меняются.
   Из прежних блюд показываются простые (SIMPLE), остальные скрыты, но не удалены: на них ссылаются рацион и избранное. S.profile.recBase="all" показывает всё */
const MP=window.MEALPREP, SIMPLE=new Set(("z1 z5 z6 z10 z14 b_oats b_omelet b_tvorog b_toast gb_oats gb_omelet gb_tvorog gb_toast p2 p5 p6 p11 p12 s_quark s_skyr s_tuna gs_tvorog gs_shake gs_tuna gs_skyr gn_tvorog "+
  "o4 o7 o11 o26 pm17 l_pasta l_buck l_fish l_turkey lb_spaghetti_tuna_peas gl_chicken gd_chicken gd_salmon gd_turkey d_fish d_turkey d_bowl d_omelet mp_tuna_rice").split(" "));
MP.PRODUCTS.forEach(([id,name,cat,kcal,p,f,c])=>{if(!CATALOG.some(x=>x.id===id)) CATALOG.push({id,name,cat,kcal,p,f,c,goals:[],why:""})});
MP.DISHES.forEach(d=>{if(!ALLDB.some(x=>x.id===d.id)) ALLDB.push({id:d.id,m:d.m,name:d.name,t:d.t,bulk:0,items:d.items,tip:d.note,prep:null,lib:true,cat:d.cat,extra:[],steps:d.steps,photo:null,mp:{src:d.src,mac:d.mac,extra:d.extra,n:d.n}})});
(d=>{if(d) d.name="Омлет со скиром"})(ALLDB.find(d=>d.id==="d_omelet")); // «Омлет на ужин» попадал и в обед
ALLDB.push({id:"mp_tuna_rice",m:"l",name:"Рис с тунцом и кукурузой",t:20,bulk:0,items:[["rice",90],["tuna",150],["c_corn",60],["c_cucumber",100],["oil",5]],tip:"",prep:null,lib:true,cat:"fish",extra:[],steps:["Отварите рис.","Слейте жидкость с тунца и разомните его вилкой.","Нарежьте огурцы и помидоры.","Смешайте всё с кукурузой и маслом, посолите и поперчите."],photo:null});
const MPID=new Set(MP.DISHES.map(d=>d.id));
C.mp=d=>d&&!d.own&&d.mp||null; C.mpName=MP.name; C.mpAuthor=MP.author;
C.oldAll=()=>S.profile.recBase==="all"; C.setOldAll=on=>{if(on) S.profile.recBase="all"; else delete S.profile.recBase; commit()};
C.hidden=d=>!d.own&&!d.mp&&!SIMPLE.has(d.id)&&!C.oldAll();
C.oldN=ALLDB.filter(d=>!d.mp&&!SIMPLE.has(d.id)).length;
// откуда брать блюда: mp — подборка, fav — избранное (и скрытое тоже), own — свои, base — простые
C.SRC=[["mp",MP.name],["fav","Избранное"],["own","Мои"],["base","Простые"]];
C.inSrc=(d,src)=>src.some(k=>k==="mp"?!!d.mp:k==="own"?!!d.own:k==="fav"?(S.favRec||[]).includes(d.id):!d.own&&!d.mp&&!C.hidden(d));
/* Рецепты, загруженные раньше из файла, были своими блюдами. Неизменённые становятся блюдами подборки вместе со всеми ссылками на них,
   изменённые остаются своими */
C.adopt=()=>{const M=S.recMeta||{}, old=(S.dishes||[]).filter(d=>MPID.has(d.id)&&M[d.id]&&M[d.id].src); if(!old.length) return;
  const before=JSON.stringify(S), cid=id=>{const p=P(id); return p&&p.catId||id}, nm=id=>String((srcOf(id)||{}).name||id).toLowerCase(), sig=(n,m,t,I,st)=>JSON.stringify([n,m,t,I,st]);
  try{const go=new Set(old.filter(d=>{const b=ALLDB.find(x=>x.id===d.id); return sig(d.name,d.m,num(d.t),d.items.map(i=>[nm(cid(i.pid)),num(i.g)]),String(d.steps||""))===sig(b.name,b.m,b.t,b.items.map(([c,g])=>[nm(c),g]),b.steps.join("\n"))}).map(d=>d.id));
    const st=JSON.parse(before.replace(/my:(tt\d+)/g,(x,id)=>go.has(id)?id:x)); st.dishes=st.dishes.filter(d=>!go.has(d.id));
    old.forEach(d=>{if(go.has(d.id)) delete st.recMeta[d.id]; else {const c=st.recMeta[d.id].cat; st.recMeta[d.id]={base:d.id,...(c?{cat:c}:{})}}}); if(["mix","mine"].includes(st.profile.recBase)) delete st.profile.recBase;
    if(st.favRec) st.favRec=[...new Set(st.favRec)]; ROOT.accounts[ROOT.active].state=st; S=st; commit(false)}
  catch(e){console.error(e); wpBack(before)}};

/* ---------- Вид блюда ---------- */
/* Блюда одного вида в один день не ставятся: буррито с курицей и буррито с говядиной, две пасты, рис с курицей дважды.
   Вид — форма блюда (буррито, паста, омлет, каша, творог), у остальных — гарнир вместе с мясом или рыбой */
const BASE=id=>{const p=P(id); return p&&p.catId||id}, typeMemo=new Map();
const BIRD=/^(chicken|c_turkey|c_turkeymince|c_turkeyham)$/, BEEF=/^(c_beef|c_beef5|c_beefstrips|c_salami|c_porkneck|c_porkfilet|ptt0bacon|ham)$/, FISH=/^(tuna|c_salmon|c_smsalmon|c_pollock|c_shrimp|c_mackerel|ptt0squid|ptt0seamix)$/, CURD=/^(c_quark|c_skyr|tvorog|c_cottage|c_yogurt|ptt0gryog|ptt0pudprot)$/;
C.typeOf=d=>{if(!d) return null; const it=(d.items||[]).map(([c,g])=>[BASE(c),num(g)]), key=d.name+"|"+it.join(); if(typeMemo.has(key)) return typeMemo.get(key);
  const n=String(d.name||"").toLowerCase(), g=re=>it.reduce((a,[c,x])=>a+(re.test(c)?x:0),0), bird=g(BIRD), beef=g(BEEF), fish=g(FISH), egg=g(/^(egg|c_eggwhite|ptt0eggwh)$/), curd=g(CURD), meat=Math.max(bird,beef,fish); let t=null;
  if(/буррито(?!-боул)|ролл|врап|шаурма в|кесадил|тако(?!-)|тортиль/.test(n)&&!/боул/.test(n)||g(/^(ptt0lavash|c_tortilla)$/)>=30) t="wrap";
  else if(/паст[аы] (с|из|бол|кор|аль|в)|спагетти|пенне|макарон|лапша|болоньезе|мак-н-чиз|мак-энд-чиз|лазань/.test(n)&&!/гречк|арахисовой/.test(n)||g(/^(penne|c_spaghetti|c_mie|c_noodles|c_ricenoodle|c_protpasta|c_lasagna|c_gnocchi|c_spaetzle)$/)>=35) t="pasta";
  else if(/коктейль/.test(n)) t=null; else if(/^(творо|сырник|скир|кварк|йогурт)/.test(n)) t="curd"; else if(/^(тост|бутерброд|хлеб )/.test(n)) t="bread:"+(meat>=60?fish===meat?"fish":"meat":egg>=100?"egg":"sweet");
  else if(/пицц/.test(n)) t="pizza"; else if(/суп|борщ/.test(n)) t="soup";
  else if(g(/^c_oats$/)>=40||/овсян|каша/.test(n)) t="oats";
  else if(meat<60&&egg>=100||/омлет|яичниц|скрэмбл|шакшук/.test(n)&&meat<60) t="eggs";
  else if(meat<60&&curd>=100||/творож|творог|чизкейк|сырник/.test(n)&&meat<60) t="curd";
  else {const side=g(/^(rice|c_basmati)$/)>=30?"rice":g(/^(c_potato|c_sweetpotato)$/)>=100?"potato":g(/^(c_buckwheat|c_bulgur|c_couscous|c_quinoa)$/)>=30?"grain":g(/^(bread|c_wholebread|c_pita|c_ricecake)$/)>=20?"bread":"";
    if(meat>=60||side) t=(side||"plate")+":"+(meat<60?"":fish===meat?"fish":bird===meat?"bird":"beef")}
  typeMemo.set(key,t); return t};
// виды, которые в этот день уже есть в других приёмах
C.dayTypes=(iso,slot)=>new Set(C.day(iso).meals.filter(m=>m.slot!==slot&&!m.empty&&!m.off).map(m=>C.typeOf(dishById(m.dish)||{name:m.name,items:m.items.map(i=>[i.pid,i.g])})).filter(Boolean));

/* ---------- Подбор ---------- */
const uniq=L=>{const seen=new Set(); return L.filter(d=>!seen.has(d.id)&&seen.add(d.id)&&dishOk(d)&&!(S.dislike||[]).includes(d.id))};
C.recs=()=>uniq(ownRecs().concat(ALLDB)).filter(d=>!C.hidden(d));
// блюда для подбора: src — источники обедов и ужинов, пусто — все видимые
C.pool=src=>src&&src.length?uniq(ownRecs().concat(ALLDB)).filter(d=>C.inSrc(d,src)):C.recs();
const lbBuild0=window.lbBuild, recipesFor0=window.recipesFor;
// скрытое избранное видно в «Избранном»; mp и base — подборки, для списка это такие же разделы
window.lbList0=window.lbList; window.lbList=function(){const q=dbQ, W=C.words(q); dbQ=""; try{const L=lbList0(); return W.length?L.filter(x=>C.hit(x.text||dbSig(x.d.name,x.d.items),W)):L} finally{dbQ=q}};
window.lbBuild=function(){lbBuild0(); const k=LB.cat; lbRows=lbRows.filter(x=>!C.hidden(x.d)||LB.fav&&x.fav); if(k==="mp"||k==="base") lbRows=lbRows.filter(x=>C.inSrc(x.d,[k])).map(x=>Object.assign({},x,{rec:Object.assign({},x.rec,{cat:k})}))};
window.recipesFor=key=>recipesFor0(key).filter(d=>!C.hidden(d));
C.keepOf=d=>prepKeep({dish:d.id,name:d.name,items:d.items.map(([c,g])=>[c,null,g])}).days;
C.batchable=src=>C.pool(src).filter(d=>RD_SLOTS().some(k=>dishFits(d,k))&&C.keepOf(d)>=1);
/* План: rules.horizon — на сколько дней, rules.pick — блюда на заготовку, выбранные вами: обеды и ужины только из них.
   Остальное делает прежний планировщик */
const input0=window.wpInput; window.wpInput=function(o){const I=input0(o), R=I.rules||{}, n=num(R.horizon), pk=Array.isArray(R.pick)?R.pick:[];
  if(!(o&&o.repair)&&n>=1&&n<I.days) I.days=n;
  // rules.src — источники обедов и ужинов, srcAll — остальных приёмов тоже. Скрытые прежние блюда сами в подбор не попадают
  const src=Array.isArray(R.src)?R.src.filter(k=>C.SRC.some(x=>x[0]===k)):[], ok=new Map(), mainK=new Set(I.main), f0=I.fits;
  ownRecs().concat(ALLDB).forEach(d=>ok.set(d.id,[!C.hidden(d),!src.length||C.inSrc(d,src)]));
  I.fits=(d,key)=>{const x=ok.get(d.id); return !!x&&(src.length&&(R.srcAll||mainK.has(key))?x[1]:x[0])&&f0(d,key)};
  I.kind=C.typeOf;
  if(R.once) I.dishes=I.dishes.map(d=>C.noAhead(d)?Object.assign({},d,{keep:0}):C.canFreeze(dishById(d.id))?Object.assign({},d,{keep:Math.max(d.keep,14)}):d);
  // небольшой норме — порции поменьше, большой — побольше: иначе целыми порциями в неё не попасть
  if(!(o&&o.rules&&o.rules.portions)){const kc=dayTarget(todayIdx).kcal; if(kc<1700) I.rules.portions=[0.75,1,1.5]; else if(kc>3000) I.rules.portions=[1,1.5,2]}
  // rules.next — рацион с завтрашнего дня: сегодняшние приёмы остаются как есть, но готовить можно уже сегодня
  if(R.next&&!(o&&o.repair)){const t=I.today, f=I.fixed[t]=I.fixed[t]||{}, ban=new Set(Object.keys(f)); I.slots.forEach(s=>{if(ban.has(s.key)) return; f[s.key]={kind:"skip"}; const m=dmMeal(t,s.key); if(!m||m.off) return;
    if(m.ready){const b=I.supply.find(x=>x.id==="rd|"+m.ready); if(b) b.n-=1} else if(!(m.bind&&m.bind.ses)) (m.items||[]).forEach(i=>I.needs.push({pid:i.pid,g:num(i.g),iso:t}))})}
  if(pk.length){const on=new Set(pk), f=I.fits, main=new Set(I.main); I.fits=(d,key)=>main.has(key)?on.has(d.id):f(d,key)}
  return I};
/* ---------- Готовка за один раз ---------- */
/* Порции, которые не доживут в холодильнике, идут в морозилку. У блюда готовки: keep — до последнего приёма, fr — сколько дней в холодильнике.
   У контейнера fz — даты порций из морозилки */
// впрок не готовят: за день теряют вид и вкус
C.noAhead=d=>/тост|бутерброд|хлебц|омлет|яичниц|варёные яйца|яйца и|коктейль|салат/i.test(d.name);
C.canFreeze=d=>!!d&&!/не заморажив/i.test(d.tip||"")&&!/салат|бутерброд|тост|хлебц|яйца/i.test(d.name)&&!d.items.some(([c])=>/^(c_lettuce|c_cucumber|c_avocado)$/.test(BASE(c)));
const fridge=d=>prepKeep({dish:d.dish,name:d.name,items:d.items}).days, write0=window.wpWrite;
// итог варианта — только по дням, на которые он составлен: на 3 дня не считаем пустыми остальные
const verdict0=WEEK.verdict; WEEK.verdict=function(V,f){const D=wdOn(), p=D&&D.p; if(!p||p.scope) return verdict0(V,f); const on=new Set(p.days.map(d=>d.iso).filter(i=>!p.only||p.only.includes(i))); return verdict0(Object.assign({},V,{days:V.days.filter(d=>on.has(d.iso))}),f)};
const seal0=window.wpSeal; window.wpSeal=function(w,p){const x=seal0(w,p); if(x.rules&&x.rules.next&&!x.scope) x.only=x.days.map(d=>d.iso).slice(1); return x};
// можно ли собирать с завтрашнего дня: сегодняшние приёмы не должны ждать готовки действующего плана
C.canNext=()=>{const t=isoToday(); return !wpDay(t)||!DM(t).meals.some(m=>C.can(t,m.slot)&&m.bind&&m.bind.ses&&!(sesDish(sesById(m.bind.ses),m.bind.key)||{done:1}).done)};
window.wpWrite=function(p){const W0=WP(), t=isoToday(), was=W0&&wpDay(t); write0(p); if(p.rules&&p.rules.next&&!p.scope&&was) DM(t).plan=WP().id; if(!p.rules||!p.rules.once) return; const id=WP().id;
  PRP().ses.forEach(s=>{if(s.plan!==id) return; s.dishes.forEach(d=>{if(d.plan!==id||d.done||!(d.got||[]).length) return; const last=d.got.map(x=>x.split("|")[0]).sort().pop(), need=daysBetween(s.date,last), fr=fridge(d); if(need>fr){d.keep=need; d.fr=fr}}); s.once=true})};
// порции блюда по приёмам: [{iso,slot,fz}]
C.portions=(s,d)=>{const from=s.date>isoToday()?s.date:isoToday(), fr=num(d.fr)||0; return (d.got||[]).map(x=>{const [iso,slot]=x.split("|"); return {iso,slot,fz:fr>0&&daysBetween(from,iso)>fr}}).sort((a,b)=>a.iso<b.iso?-1:a.iso>b.iso?1:S.slots.findIndex(q=>q.key===a.slot)-S.slots.findIndex(q=>q.key===b.slot))};
// отметить приготовленным: продукты по рецепту, чего не было дома — «извне»
function cooked(s,d){const n=num(d.n), op=uid("c"), rid=uid("rd"), src=[], P0=C.portions(s,d), fz=[...new Set(P0.filter(x=>x.fz).map(x=>x.iso))], keep=prepKeep(d).days;
  (d.items||[]).forEach(x=>{const use=Math.round(num(x[2])*n*10)/10; if(!(use>0)) return; const pid=prepPid(x)||ensureProd(x[0]), z=PREP.split(use,null,stG(pid)); let t=0; if(z.stock>0) t=stTakeP(pid,z.stock,"Приготовил: "+d.name,{op,rd:rid,ses:s.id,use,ext:z.ext}).t; src.push([pid,use,t,Math.round((use-t)*10)/10])});
  const pr=PREP.portion(src.map(([pid,use])=>({pid,use})),n), bx=rdAdd(d.name,d.dish,n,pr.items); if(num(d.w)>0) bx.w=num(d.w); Object.assign(bx,{id:rid,op,n0:n,ses:s.id,src,keep,exp:isoAdd(isoToday(),keep)}); if(fz.length) bx.fz=fz;
  d.done={op,rd:rid,at:isoToday(),n}; const rec=dishById(d.dish); if(rec) rpPut(rec,{i:[],s:[]})}
C.cookAll=(sid,keys)=>{const s=sesById(sid); if(!s) return {ok:false}; const before=JSON.stringify(S); try{const L=s.dishes.filter(d=>!d.done&&num(d.n)>0&&(!keys||keys.includes(d.key))); L.forEach(d=>cooked(s,d)); commit(); return {ok:true,n:L.reduce((a,d)=>a+num(d.n),0)}}catch(e){console.error(e); wpBack(before); return {ok:false,error:"write"}}};
// что достать из морозилки сегодня вечером на завтра
C.thaw=()=>{const t=isoAdd(isoToday(),1); if(!wpDay(t)) return []; return S.slots.map(s=>dmMeal(t,s.key)).filter(m=>m&&m.ready&&((rdById(m.ready)||{}).fz||[]).includes(t)).map(m=>m.name)};
C.frozenN=b=>{const t=isoToday(), F=new Set((b.fz||[]).filter(i=>i>t)); return F.size?Math.min(Math.floor(num(b.n)),wpCells().filter(c=>c.m.ready===b.id&&F.has(c.iso)).length):0};

/* Вид и длительность шага: минуты из текста, иначе по виду действия. Это оценка */
const GRAIN=/отвар\S* (?:и \S+ )?(рис|паст|спагетти|лапш|гречк|макарон|яйц)|(рис|паст|спагетти|лапш|гречк)\S* отвар/i;
C.stepInfo=(text,n)=>{const t=text.toLowerCase(), M=[...t.matchAll(/(\d+)(?:\s*[–-]\s*(\d+))?\s*(минут|мин|час(?:а|ов)?(?![а-яё]))/g)].map(m=>num(m[2]||m[1])*(m[3].startsWith("час")?60:1)), min=M.length?Math.max(...M):0, deg=(t.match(/(\d{3})\s*°/)||[])[1];
  if(/холодильник/.test(t)&&(min>=60||/с вечера/.test(t))) return {kind:"rest",min:min||60};
  if(/разогре\S* духовк/.test(t)) return {kind:"work",min:min&&min<15?min:6};
  if(GRAIN.test(t)) return {kind:"soft",min:min>=5?min:/рис|гречк/.test(t)?18:10};
  const oven=/запек|запеч|выпек|духовк|подрумян/.test(t)&&min>=5; if(oven) return {kind:"wait",min,oven:deg?+deg:1};
  if(min>=10&&/туш|вар|мультивар|крышк|постоя|полеж|дать|остав|настоя/.test(t)) return {kind:"wait",min};
  if(/сверн|конверт|обжать|слепи|сформир/.test(t)) return {kind:"work",min:Math.max(4,Math.round(n*1.5))};
  const big=1+Math.max(0,n-3)*0.08; // больше порций — дольше резать и жарить
  return {kind:"work",min:Math.round((min>0&&min<=40?min+2:/обжар|жарить/.test(t)?9:/нарез|натер|поруб|почист/.test(t)?7:4)*(/жар|нарез|натер|поруб/.test(t)?big:1))}};
// шаги одного блюда по порядку и сколько оно занимает. soft — варится само, пока вы делаете следующий шаг; rest — остывает уже после готовки
C.dishSteps=(steps,n,t0)=>{let t=0, soft=0, cold=false; const L=(steps.length?steps:["Приготовить блюдо"]).map((text,i)=>Object.assign({i,text},steps.length?C.stepInfo(text,n):{kind:"work",min:t0||20}));
  L.forEach(x=>{if(x.kind==="rest") cold=true; if(cold) return; if(x.kind==="soft"){soft=Math.max(soft,t+x.min); t+=3} else t+=x.min}); return {list:L,total:Math.max(t,soft)}};
// одно блюдо с порциями разного размера готовится вместе: groups — блюда, of — номер группы по ключу
// вес сырых продуктов одной порции: по нему готовое блюдо делится между обычной и увеличенной порцией
C.raw=d=>(d.items||[]).reduce((a,z)=>a+num(z[2]),0);
// готовое блюдо взвесили целиком: сколько граммов класть в каждый контейнер, чтобы КБЖУ сошлись
C.setWeight=(s,g,w)=>{const W=num(w); g.L.forEach(d=>{if(W>=20&&W<=60000&&g.mass>0) {d.w=Math.round(W*C.raw(d)/g.mass); d.wt=W} else {delete d.w; delete d.wt}}); ROOT.updatedAt=Date.now(); saveLocal()};
C.sesLine=s=>{const G=[]; s.dishes.filter(d=>num(d.n)>0).forEach(d=>{let g=d.dish&&G.find(q=>q.id===d.dish); if(!g){g={id:d.dish,name:d.name,steps:C.steps(d),t:C.timeOf(d),A:[]}; G.push(g)} g.A.push(d)});
  G.forEach(g=>{const O=g.A.filter(d=>!d.done); g.done=!O.length; g.L=g.done?g.A:O; g.n=g.L.reduce((a,d)=>a+num(d.n),0); g.mass=g.L.reduce((a,d)=>a+C.raw(d)*num(d.n),0); Object.assign(g,C.dishSteps(g.steps,g.n,g.t)); g.chill=g.list.some(x=>x.kind==="rest")});
  G.sort((a,b)=>b.chill-a.chill); // первым — то, что потом долго остывает; остальные в порядке плана
  G.forEach(g=>{const by=new Map(); g.L.forEach(d=>(d.items||[]).forEach(z=>{const p=P(prepPid(z))||srcOf(z[0]); if(!p) return; const x=by.get(p.id)||{p,g:0}; x.g+=num(z[2])*num(d.n); by.set(p.id,x)})); g.items=[...by.values()]; const X=C.stepAmt(g.steps,g.items), Y=C.spices(dishById(g.id),g.n,g.steps); g.at=X.at; g.rest=X.rest; g.sp=Y.at; g.spRest=Y.rest}); return {groups:G,total:G.filter(g=>!g.done).reduce((a,g)=>a+g.total,0)}};
/* Сколько чего брать в каждом шаге. В рецептах шаги без граммов: продукт показывается там, где назван впервые.
   Сначала прямое название, потом общее слово («овощи», «соус», «сыр»). Не названное ни в одном шаге идёт отдельным списком */
// [продукт, слово в шаге, что вычеркнуть из шага перед поиском, запасное слово]. Буква «ё» заранее заменена на «е»
const SAY=[[/яичн\S* бел/,/белк|белок|скрэмбл/,null,/яйц|яиц/],[/яйц/,/яйц|яичн|яиц|желтк|скрэмбл|омлет/],[/огурцы и помидоры/,/огур|помидор|овощ/],[/овощн/,/овощ/],[/ветчин/,/ветчин/],[/бекон/,/бекон/],[/фарш/,/фарш|говядин|индейк|мяс/],[/курин|куриц/,/куриц|курин|филе|грудк|бедр/,/приправ\S* для куриц\S*/g],[/индейк/,/индейк|филе/],[/говядин|стейк/,/говядин|стейк|мяс/],[/креветк/,/креветк|морепродукт/],[/кальмар|морской/,/кальмар|морепродукт|коктейл/],[/лосос|семг|треск|минтай|скумбри/,/рыб|лосос|семг|треск|минтай|скумбри|филе/],[/тунец/,/тун[е]?ц/],
  [/томатн\S* паст/,/томатн\S* паст/],[/томатн\S* соус|пассат/,/томатн\S* соус|пассат|соус/],[/лечо/,/лечо/],[/вялен|томаты в масле/,/вялен/],[/консервированные куб/,/томаты|помидор|томатн/],[/помидор|черри/,/помидор|черри/,/вялен\S* помидор\S*/g],[/макарон|пенне|паста (из|прот)|спагетти|лапша/,/паст[ауыеои]|пенне|спагетти|макарон|лапш/,/(томатн|арахисов)\S* паст\S*|паст\S* (чунджан|из)\S*/g],[/(^|\s)рис(\s|$)/,/(^|[^а-я])рис(а|у|ом|е)?(?![а-я])/],
  [/картоф|картош/,/картоф|картош/],[/батат/,/батат/],[/лаваш|тортил/,/лаваш|тортил|лепешк|сверн|заверн/],[/хлебц/,/хлебц/],[/хлеб|тост/,/хлеб|тост|ломтик/,/хлебц\S*/g],[/творожный сыр/,/творожн\S* (\S+ \S+ )?сыр|оба сыра|сыры/],[/творог|кварк/,/творог|кварк/],[/скир/,/скир/],[/йогурт/,/йогурт/],[/плавлен/,/плавлен|оба сыра|сыры/],[/моцарел/,/моцарел/],[/пармезан/,/пармезан/],[/фета/,/фет[ауыео]/],[/чеддер/,/чеддер/],[/сыр/,/(^|[^а-я])сыр(?!ник)|легк(ого|ий|им)/,/(плавлен|творожн)\S* сыр\S*/g],[/сливк/,/сливк/],[/сметан/,/сметан/],[/кокос\S* молок/,/кокос/],[/молоко/,/молок/],
  [/соев/,/соев|соусы/],[/устричн/,/устричн|соусы/],[/шрирач/,/шрирач/],[/bbq|барбекю/,/bbq|барбекю/],[/чунджан/,/чунджан/],[/майонез/,/майонез/],[/кетчуп/,/кетчуп/],[/горчиц/,/горчиц/],[/мед(\s|$)/,/(^|[^а-я])мед(?!л)/],[/кунжутн/,/кунжутн/],[/арахис\S* паст/,/арахис/],[/масло слив|сливочное/,/сливочн\S* масл/],[/масло/,/масл/,null,/жар|запек|запеч/],[/халапень/,/халапень/,/рассол\S* от халапень\S*/g],[/фасоль/,/фасол/],[/кукуруз/,/кукуруз/],[/горош/,/горош/],[/брокк/,/брокк/],[/перец/,/(^|[^а-я])пер(ец|ц)/,/(черн|остр|молот)\S* пер(ец|ц)\S*|солью и перцем|перц\S* по вкусу/g],
  [/лук/,/(^|[^а-я])лук(а|ом|у)?(?![а-я])/,/(зелен|сушен)\S* лук\S*/g],[/огур/,/огур/,/(маринован|рублен)\S* огур\S*/g],[/морков/,/морков/],[/кабач|цук/,/кабач|цук/],[/шпинат/,/шпинат/],[/салат|айсберг|ромэн/,/салат|зелен/],[/капуст/,/капуст/],[/гриб|шампин/,/гриб|шампин/],[/авокадо/,/авокадо/],[/банан/,/банан/],[/ягод|клубник|черник|малин/,/ягод|клубник|черник|малин/],[/яблок/,/яблок/],[/хлопь|овсян/,/хлопь|овсян|геркулес/],[/крахмал/,/крахмал/],[/пудинг/,/пудинг/],[/протеин/,/протеин/],[/какао/,/какао/],[/орех|миндал/,/орех|миндал/],[/гранол/,/гранол/],[/гречк/,/гречк/],[/мука/,/(^|[^а-я])мук[ауио]/]];
const WIDE=[[/^veg$/,/овощ|зелен/],[/^meat$|^fish$/,/мяс|филе|рыб/],[/^dairy$/,/(^|[^а-я])сыр(?!ник)|соус|заправк/],[/^grain$/,/гарнир|крупу/],[/./,/соус|заправк|маринад|остальн|(^|[^а-я])все (вместе|в )|ингредиент/]], low=t=>t.toLowerCase().replace(/ё/g,"е");
C.stepAmt=(steps,items)=>{const T=steps.map(low), out=steps.map(()=>[]), rest=[], at=(re,cut)=>T.findIndex(t=>re.test(cut?t.replace(cut," "):t));
  items.forEach(it=>{const n=low(ruOf(it.p)), q=SAY.find(([a])=>a.test(n)), w=low(C.words(ruOf(it.p))[0]||""), dep=C.dept(it.p);
    let k=q?at(q[1],q[2]):w.length>3?T.findIndex(t=>t.includes(w)):-1; if(k<0&&q&&q[3]) k=at(q[3]); if(k<0) for(const [,re] of WIDE.filter(([a])=>a.test(dep))){k=at(re); if(k>=0) break}
    (k<0?rest:out[k]).push(it)}); return {at:out,rest}};
/* Приправы и жидкости без КБЖУ указаны на партию автора. С точным количеством пересчитываются на ваши порции, остальные — словами.
   at — по шагам, rest — что в шагах не названо */
C.spices=(d,n,steps)=>{const m=C.mp(d), txt=m&&m.extra?m.extra:d&&Array.isArray(d.extra)?d.extra.join(", "):"", q=m&&num(m.n)>0?n/num(m.n):0, out=(steps||[]).map(()=>[]), rest=[]; if(!txt) return {at:out,rest,all:[]};
  const T=(steps||[]).map(low), L=txt.split(/[,;](?![^(]*\))\s*(?!\d)/).map(t=>t.trim()).filter(Boolean).map(t=>{let hit=false; const v=t.replace(/(\d+(?:,\d+)?)\s*(мл|л|г)(?![а-яё])/,(_,a,u)=>{hit=true; let g=num(a)*q*(u==="л"?1000:1); g=g>=100?Math.round(g/10)*10:g>=20?Math.round(g/5)*5:Math.max(1,Math.round(g)); return g+" "+(u==="л"?"мл":u)});
      return {t:q&&hit?v:/\d|половин|ложк|щепот/.test(t)&&q&&Math.abs(q-1)>0.05?t+" (на "+m.n+" "+plural(m.n,["порцию","порции","порций"])+")":t,n:hit,key:low(t).replace(/^(\d+ \S+|половина|цедра половины|сок половины|2 |сок|щепот\S*|ложка) /,"").split(/\s+/)[0].slice(0,5)}});
  L.forEach(x=>{const dry=/сушен|паприк|орегано|травы|базилик|чили|зира|кориандр|куркума|перец|соль|приправ|специ|порошок|лаврович|мускат/.test(low(x.t)); let k=x.key.length>2?T.findIndex(t=>t.includes(x.key.slice(0,x.key.length>4?5:x.key.length))):-1; if(k<0&&dry) k=T.findIndex(t=>/специ|приправ|обваля|посол|остром|черн\S* пер/.test(t)); (k<0?rest:out[k]).push(x.t)}); return {at:out,rest,all:L.map(x=>x.t)}};
C.planBusy=()=>!!(wvD&&wvD.busy);

/* ---------- Покупки ---------- */
const DEPT=[["meat","Мясо и птица"],["fish","Рыба"],["dairy","Молочное и яйца"],["veg","Овощи, фрукты, зелень"],["grain","Крупы, паста, хлеб"],["frozen","Заморозка"],["pantry","Бакалея, соусы, орехи"],["other","Другое"]];
C.DEPT=DEPT;
C.dept=p=>{const n=(ruOf(p)+" "+(catOf(p)||{}).name).toLowerCase(), c=catOfP(p);
  if(/заморож|пельмен|вареник/.test(n)&&!/фарш|говяд|куриц|индейк/.test(n)) return "frozen";
  if(/лосос|тунец|скумбри|минтай|треск|рыб|креветк|кальмар|морской коктейль|сельд|форел/.test(n)) return /консерв|без жидкости/.test(n)?"pantry":"fish";
  if(/яйц|яичн/.test(n)) return "dairy";
  if(/курин|кури(ц|н)|индейк|говя|свин|фарш|ветчин|салями|колбас|мяс|бекон|грудинк|шея/.test(n)&&!/растительн/.test(n)) return "meat";
  if(/яйц|яичн|молоко|творог|творожн|кварк|скир|йогурт|кефир|сыр|фета|моцарел|халуми|сметан|сливк|сливочное|пудинг|масло слив/.test(n)&&!/кокос/.test(n)) return "dairy";
  if(/рис|овсян|пенне|паст[аы] (из|прот)|спагетти|макарон|лапша|гречк|булгур|кускус|киноа|хлеб|тортил|пита|лаваш|манк|полент|ньокки|чечевиц|шпецле|лазань|тесто|мука|хлебц|гранол|крупа|сухар/.test(n)) return "grain";
  if(/масло|соус|паста|горчиц|мёд|мед|кетчуп|майонез|лечо|крахмал|вялен|маринован|какао|орех|арахис|миндал|финик|фасоль консерв|нут|кукуруз|кокос|хумус|протеин|консерв|пассат|соль|специ|уксус/.test(n)) return "pantry";
  if(/картоф|батат|авокадо|зелен|салат/.test(n)||c==="Овощи и фрукты") return "veg"; return "other"};
// сколько годного лежит дома: просроченные партии не считаются
C.fresh=pid=>{if(!stHas(pid)) return 0; const t=isoToday(); return STOCK.live(stIt(pid)).filter(l=>!l.exp||l.exp>=t).reduce((a,l)=>a+num(l.g),0)};
// на сколько дней покупать: пока действует план — до его конца, иначе неделя. C.shopAll — всегда неделя
C.shopAll=false; C.shopDays=()=>{const W=WP(), n=W?daysBetween(isoToday(),W.until)+1:7; return C.shopAll||!(n>=1&&n<7)?7:n};
C.shopPlan=()=>{const W=WP(), n=W?daysBetween(isoToday(),W.until)+1:7; return n>=1&&n<7?n:0};
C.shop=()=>{const ah=needAhead(C.shopDays()), keys=Object.assign({},ah), sh=SH(), ks=shopKeys(), buy=[], done=[], home=[]; Object.keys(ks).forEach(id=>{if(!(id in keys)) keys[id]=0}); Object.keys(keys).forEach(id=>{if(!(id in ks)&&nbSet().has(id)) delete keys[id]});
  return shopOf(keys,ah,sh,buy,done,home)};
const shopOf=(keys,ah,sh,buy,done,home)=>{
  Object.keys(keys).forEach(id=>{const p=P(id); if(!p) return; const need=num(ah[id])+stMin(id); if(!(need>0.5)) return; const have=C.fresh(id), left=need-have, x={id,p,need,have,left,dept:C.dept(p)};
    if(left>need*0.02){x.bp=buyPlan(p,left); buy.push(x)} else if(sh.bought[id]) done.push(x); else home.push(x)});
  sh.extra.forEach(e=>{const p=P(e.pid); if(p) (e.bought?done:buy).push({id:e.pid,x:e.id,p,need:num(e.g),left:num(e.g),dept:C.dept(p),bp:buyPlan(p,num(e.g)),src:e.src||"добавлено вами"})});
  const np=buy.filter(x=>!(x.bp&&priceOf(x.id)>0)).length, eur=buy.reduce((a,x)=>a+(x.bp?priceOf(x.id)*x.bp.g/1000:0),0), by=(a,b)=>ruOf(a.p).localeCompare(ruOf(b.p),"ru");
  return {buy:DEPT.map(([k,t])=>({k,t,L:buy.filter(x=>x.dept===k).sort(by)})).filter(d=>d.L.length),n:buy.length,done:done.sort(by),home:home.sort(by),eur,np}};
C.buy=id=>{const p=P(id), sh=SH(), need=num(needAhead(C.shopDays())[id])+stMin(id), left=need-C.fresh(id); if(!p||!(left>0)) return; const g=buyPlan(p,left).g; shLot(id,stPut(id,g,"Покупка")); sh.bought[id]=g; commit()};
C.unbuy=id=>{const sh=SH(), g=num(sh.bought[id]); if(g>0) stUnbuy(id,g,(sh.lot||{})[id],"Отмена покупки"); delete sh.bought[id]; if(sh.lot) delete sh.lot[id]; commit()};
C.buyX=xid=>{const x=SH().extra.find(y=>y.id===xid); if(!x) return; const g=(buyPlan(P(x.pid),num(x.g))||{g:num(x.g)}).g;
  if(!x.bought){x.bought=true; x.boughtG=g; const lk=stPut(x.pid,g,"Покупка: "+(x.src||"другое")); if(lk) x.lot=lk} else {x.bought=false; stUnbuy(x.pid,num(x.boughtG)||g,x.lot,"Отмена покупки"); delete x.lot} commit()};
C.buyAll=()=>{C.shop().buy.flatMap(d=>d.L).forEach(x=>{if(x.x) C.buyX(x.x); else C.buy(x.id)})};
C.shopAdd=(pid,g)=>{const id=P(pid)?pid:ensureProd(pid); shxPush(id,g,""); commit()};

/* ---------- Готовка ---------- */
// чего не хватает готовке: откладываем только то, что уйдёт до неё и в тот же день. Продукты на более поздние дни можно докупить потом
const sesLack=s=>{const all=needRange(0,Math.max(0,daysBetween(isoToday(),s.date))+1); return Object.entries(sesNeed(s)).map(([id,g])=>{const av=Math.max(0,stG(id)-Math.max(0,num(all[id])-g)); return [id,g,av,Math.max(0,Math.round((g-av)*10)/10)]}).filter(x=>x[3]>Math.max(0.5,x[1]*0.02))};
C.sessions=()=>PRP().ses.filter(s=>(s.dishes||[]).some(d=>!d.done)).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0).map(s=>({s,open:s.dishes.filter(d=>!d.done),n:s.dishes.filter(d=>!d.done).reduce((a,d)=>a+num(d.n),0),short:sesLack(s)}));
C.boxes=()=>RD().filter(b=>b.n>0.01).sort((a,b)=>a.exp<b.exp?-1:1);
C.steps=d=>{const rec=dishById(d.dish||d.id); return rec?rpStepsOf(rec):[]};
C.timeOf=d=>{const rec=dishById(d.dish); return rec?num(rec.t):0};

/* ---------- Прогресс ---------- */
C.stats=n=>{const days=periodDays(n), L=days.map(iso=>({iso,l:(S.dayLog||{})[iso]||null})), open=L.some(x=>x.iso===isoToday()&&x.l)&&C.day(isoToday()).meals.some(m=>!m.empty&&!m.eaten), has=L.filter(x=>x.l&&!(open&&x.iso===isoToday())), avg=k=>has.length?has.reduce((a,x)=>a+num(x.l[k]),0)/has.length:0;
  const ser=trendSeries(weightsAsc()), from=pDate(days[0]).getTime(), w=ser.filter(p=>p.t>=from), ss=((S.train||{}).sessions||[]).filter(s=>s.start>=from);
  return {days:L,open,n:has.length,avg:{k:avg("k"),p:avg("p"),f:avg("f"),c:avg("c"),tk:avg("tk")},ok:has.filter(x=>x.l.tk>0&&Math.abs(x.l.k/x.l.tk-1)<=0.05).length,w,dw:w.length>1?w[w.length-1].tr-w[0].tr:null,rate:weeklyRate(ser),cur:ser.length?ser[ser.length-1]:null,train:ss.length}};
// цель по весу известна, только если заданы процент жира и целевой процент
C.goalW=()=>{const p=S.profile, w=num(p.weight), bf=num(p.bf), t=num(p.targetBf); return p.goal==="cut"&&w>0&&bf>3&&t>3&&bf>t?Math.round(w*(1-bf/100)/(1-t/100)*10)/10:null};
C.LAB=LAB; window.CORE=C;
})();
