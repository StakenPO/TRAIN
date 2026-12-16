/* RATIO — планировщик питания на 7 дней: чистые функции этапа 6 (без DOM, хранилища, сети и часов).
   Ничего не списывает и не резервирует: получает данные, возвращает план. Входные данные не меняет.
   Порция — рецепт целиком ×1 или ×1,5; отдельные граммы не подгоняются никогда.
   Подбор детерминирован: одинаковые данные и seed дают одинаковый план (свой генератор, без Math.random, Date.now и Math.exp).

   input:
     today "YYYY-MM-DD", days 7, seed — номер варианта
     slots [{key, share}] — приёмы по порядку; main [key] — обед и ужин, для них готовят впрок
     target(iso) | {iso:…} | {…} → {kcal,p,f,c,fMax?}; ate {iso:[к,б,ж,у]} — съедено вне приёмов плана
     dishes [{id,name,m,t,items:[[pid,г]],keep}] — keep: сколько дней хранится после дня готовки; нет keep — впрок не готовится
     prod(pid) → {kcal,p,f,c} на 100 г; fits(dish,key); price(pid) €/кг; pack(pid,г) → сколько грамм купить целыми упаковками
     ident(pid) — ключ запаса (по умолчанию сам pid); dayMax(pid) — разумный предел продукта на день
     stock {ключ:[{id,g,exp,in}]} — партии; needs [{pid,g,iso}] — чужие резервы (другие готовки), берутся первыми
     exclude {products:[],dishes:[]} — не возвращаются ни при каком ослаблении
     rules {cooks 3, cookDays [iso], notBefore iso, when "evening"|"day", perCook 2, portions [1,1.5] (можно от 0.5 до 2), maxT, maxTW (выходные),
            once — всё одной готовкой в cookDays[0]: обеды и ужины только из неё, остальные приёмы следующих дней — из неё же или без плиты (до 10 минут); oncePer — сколько обедов и ужинов разных,
            cookT (одно блюдо впрок), maxCost (€ за порцию), budget "cheap"|"mid"|"any", weekEur}
     fav [id], recent [id]
     kind({id,name,items}) → вид блюда (строка) или null: два блюда одного вида в один день — штраф; нет kind — не проверяется
     fixed {iso:{приём:{kind:"eaten"|"ready"|"lock"|"out"|"skip", dish,k,items,mac,name,ref}}} — неприкосновенное
     supply [{id,dish,name,mac,n,from,fromSlot,exp,at,kind:"ready"|"planned"}] — контейнеры и чужие готовки
     pinned [{key,iso,dish,k,name,items,cells:[[iso,приём]],lock:[[iso,приём]]}] — готовки плана, которые сохраняются
   Исключения работают по продуктам. Это НЕ проверка на аллергены: см. ALLERGY_NOTE. */
(function(root){
"use strict";
const ALLERGY_NOTE="Исключения работают по продуктам из списка. Планировщик не проверяет аллергены и следы и не гарантирует их отсутствие: при аллергии сверяйте состав на упаковке.";
const num=v=>{const x=parseFloat(String(v==null?"":v).replace(",",".")); return isFinite(x)?x:0};
const r1=x=>Math.round(x*10)/10, r3=x=>Math.round(x*1000)/1000;
const isoAdd=(iso,n)=>{const [y,m,d]=iso.split("-").map(Number); return new Date(Date.UTC(y,m-1,d+n)).toISOString().slice(0,10)};
const utc=s=>{const [y,m,d]=s.split("-").map(Number); return Date.UTC(y,m-1,d)};
const days=(a,b)=>Math.round((utc(b)-utc(a))/864e5);
const isIso=s=>/^\d{4}-\d\d-\d\d$/.test(String(s))&&isoAdd(s,0)===s;
const weekend=iso=>{const w=new Date(utc(iso)).getUTCDay(); return w===0||w===6};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function rng(seed){let s=(seed|0)||1; return ()=>{s=(s+0x6D2B79F5)|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296}}

const OK_K=0.05, WARN_K=0.10, OK_P=0.95, EPS=0.05, MIN_FRESH=3, MIN_BATCH=6;
// веса оценки: порядок важности — калории, белок, истекающее, разнообразие, стоимость, жиры, предпочтения
const W={k:30,k5:700,k10:1500,p95:500,p100:40,fat:60,carb:4,waste:5,wasteN:3,few:30,many:5,sameDay:15,sameKind:60,tired:8,fresh:7,one:6,big:2.5,
  breakRep:3,breakFew:6,fav:2,recent:3,dayMax:25,time:0.03,over:6,empty:100,eur:{cheap:1.2,mid:0.5,any:0.2}};

/* ---------- Расход партий по датам ----------
   Партия годится, если её срок не раньше дня использования. Сначала чужие резервы, потом план; внутри — по дням и ближайшему сроку. */
function ledger(o){
  const id=o.ident||(x=>x), lots={}, use=[], short={}, expired=[];
  Object.keys(o.stock||{}).sort().forEach(k=>{
    lots[k]=(o.stock[k]||[]).filter(l=>num(l.g)>EPS).map((l,i)=>({id:l.id==null?k+"#"+i:l.id,g:num(l.g),exp:l.exp||null,in:l.in||""}))
      .sort((a,b)=>cmp(a.exp||"9999",b.exp||"9999")||cmp(a.in,b.in)||cmp(String(a.id),String(b.id)));
    if(o.today) lots[k]=lots[k].filter(l=>{if(l.exp&&l.exp<o.today){expired.push({pid:k,lot:l.id,g:r1(l.g),exp:l.exp}); return false} return true})});
  const run=(list,ext)=>(list||[]).map((n,i)=>({pid:id(n.pid),g:num(n.g),iso:n.iso,i})).filter(n=>n.g>0)
    .sort((a,b)=>cmp(a.iso,b.iso)||a.i-b.i).forEach(n=>{let left=n.g;
      (lots[n.pid]||[]).forEach(l=>{if(left<=1e-9||l.g<=1e-9||l.exp&&l.exp<n.iso) return;
        const t=Math.min(l.g,left); l.g-=t; left-=t; use.push({pid:n.pid,lot:l.id,g:t,iso:n.iso,ext:!!ext})});
      if(left>EPS){const s=short[n.pid]=short[n.pid]||{pid:n.pid,g:0,own:0,by:n.iso,parts:[]};
        s.g+=left; if(!ext) s.own+=left; if(n.iso<s.by) s.by=n.iso; s.parts.push({iso:n.iso,g:left,ext:!!ext})}});
  run(o.needs,true); run(o.plan,false);
  const left=[], waste=[];
  Object.keys(lots).forEach(k=>lots[k].forEach(l=>{if(l.g<=EPS) return; left.push({pid:k,lot:l.id,g:r1(l.g),exp:l.exp});
    if(l.exp&&o.until&&l.exp<=o.until) waste.push({pid:k,lot:l.id,g:r1(l.g),exp:l.exp})}));
  return {use,short:Object.values(short).sort((a,b)=>cmp(a.pid,b.pid)),left,waste,expired}}

/* ---------- Подготовка данных ---------- */
function compile(inp){
  const I=inp||{}, C={I,issues:[],relaxed:[]};
  if(!isIso(I.today)) throw new Error("planner: нужна дата today");
  if(!Array.isArray(I.slots)||!I.slots.length) throw new Error("planner: нет приёмов пищи");
  if(typeof I.prod!=="function") throw new Error("planner: нужна функция prod");
  const H=C.H=Math.max(1,Math.min(14,Math.round(num(I.days))||7));
  C.isos=[...Array(H)].map((_,k)=>isoAdd(I.today,k)); C.until=C.isos[H-1];
  const sum=I.slots.reduce((a,s)=>a+Math.max(0,num(s.share)),0);
  C.slots=I.slots.map(s=>({key:s.key,share:sum>0?Math.max(0,num(s.share))/sum:1/I.slots.length}));
  const mk=I.main||["lunch","dinner"]; C.main=C.slots.map(s=>s.key).filter(k=>mk.includes(k)); C.isMain=k=>C.main.includes(k);
  const R=C.R=Object.assign({cooks:3,when:"evening",perCook:2,budget:"mid"},I.rules||{});
  C.ks=[...new Set((R.portions||[1,1.5]).map(num).filter(k=>k>=0.5&&k<=2))].sort((a,b)=>a-b); if(!C.ks.length) C.ks=[1];
  const tg=typeof I.target==="function"?I.target:I.target&&num(I.target.kcal)>0?()=>I.target:iso=>(I.target||{})[iso];
  C.T=C.isos.map(iso=>{const t=tg(iso)||{}; return {kcal:num(t.kcal),p:num(t.p),f:num(t.f),c:num(t.c),fMax:num(t.fMax)||num(t.f)*1.25}});
  if(C.T.some(t=>!(t.kcal>0))) throw new Error("planner: нет нормы калорий");
  C.ident=I.ident||(x=>x); C.price=I.price||(()=>0); C.pack=I.pack||((_,g)=>g);
  const SL={b:["breakfast"],l:["lunch","dinner"],d:["dinner","lunch"],s:["snack","late"]};
  C.fits=I.fits||((d,key)=>d.m==="any"||(SL[d.m]||[]).includes(key));
  const ex=I.exclude||{}, xp=new Set((ex.products||[]).flatMap(x=>[x,C.ident(x)])), xd=new Set(ex.dishes||[]), seen=new Set();
  C.excluded=d=>xd.has(d.id)||d.items.some(([p])=>xp.has(p)||xp.has(C.ident(p)));
  const macOf=items=>items.reduce((a,[p,g])=>{const x=I.prod(p), k=num(g)/100;
    return x?[a[0]+num(x.kcal)*k,a[1]+num(x.p)*k,a[2]+num(x.f)*k,a[3]+num(x.c)*k]:a},[0,0,0,0]);
  const fav=new Set(I.fav||[]), rec=new Set(I.recent||[]), kIdx=new Map(), dmI=new Map(); let unknown=0;
  C.keys=[]; C.keyI=k=>{if(!kIdx.has(k)){kIdx.set(k,C.keys.length); C.keys.push(k)} return kIdx.get(k)};
  C.dmKeys=[]; const dm=p=>{const k=C.ident(p); if(!dmI.has(k)){const v=I.dayMax?+I.dayMax(p):0; dmI.set(k,v>0&&isFinite(v)?C.dmKeys.push({k,v})-1:-1)} return dmI.get(k)};
  C.prep=d=>{const by=new Map(), db=new Map();
    d.items.forEach(([p,g])=>{const i=C.keyI(C.ident(p)); by.set(i,(by.get(i)||0)+num(g)); const j=dm(p); if(j>=0) db.set(j,(db.get(j)||0)+num(g))});
    return {mac:macOf(d.items),need:[...by],dm:[...db],cost:d.items.reduce((a,[p,g])=>a+num(C.price(p))*num(g)/1000,0)}};
  // порядок блюд во входном списке на результат не влияет
  C.all=(I.dishes||[]).filter(d=>d&&d.id!=null&&Array.isArray(d.items)&&!seen.has(d.id)&&seen.add(d.id))
    .map(d=>({id:d.id,name:d.name||String(d.id),m:d.m||"any",t:num(d.t),items:d.items.filter(x=>num(x[1])>0),keep:Math.max(0,Math.floor(num(d.keep))),src:d}))
    .filter(d=>d.items.length).sort((a,b)=>cmp(String(a.id),String(b.id)));
  C.byId=new Map(C.all.map(d=>[d.id,d]));
  // КБЖУ неизвестного продукта не выдумываем: такое блюдо в подбор не идёт
  C.D=C.all.filter(d=>{if(C.excluded(d)) return false; if(d.items.some(([p])=>!I.prod(p))){unknown++; return false} return true})
    .map(d=>Object.assign(d,C.prep(d),{bonus:(fav.has(d.id)?-W.fav:0)+(rec.has(d.id)?W.recent:0)})).filter(d=>d.mac[0]>0);
  // вид блюда: номера видов, -1 — вид неизвестен
  const kn=new Map(); C.kindI=x=>{const k=typeof I.kind==="function"&&x?I.kind(x):null; if(!k) return -1; if(!kn.has(k)) kn.set(k,kn.size); return kn.get(k)}; C.kindN=()=>kn.size;
  C.D.forEach((d,i)=>{d.i=i; d.kd=C.kindI(d.src)}); if(unknown) C.issues.push({code:"unknown_product",n:unknown});
  // время и цена за порцию мягкие: при нехватке блюд сначала снимается цена, потом время; исключения — никогда
  C.pool=(tag,ok,maxT,min)=>{const base=C.D.filter(ok), tOk=d=>!(maxT>0)||d.t<=maxT, cOk=d=>!(num(R.maxCost)>0)||d.cost<=num(R.maxCost);
    const rel=w=>{if(!C.relaxed.some(x=>x.slot===tag&&x.what===w)) C.relaxed.push({slot:tag,what:w})}; let L=base.filter(d=>tOk(d)&&cOk(d));
    if(L.length<min&&num(R.maxCost)>0){const n=L.length; L=base.filter(tOk); if(L.length>n) rel("cost")}
    if(L.length<min&&maxT>0){const n=L.length; L=base; if(L.length>n) rel("time")}
    return L.map(d=>d.i)};
  return C}

/* ---------- Раскладка: что занято, что свободно, когда готовить ---------- */
function layout(C){
  const I=C.I, R=C.R, L={cells:[],pinned:[],segs:[]}, at=new Map();
  C.isos.forEach((iso,d)=>C.slots.forEach((s,si)=>{const c={d,iso,si,key:s.key,main:C.isMain(s.key),pos:C.main.indexOf(s.key),fix:null}; L.cells.push(c); at.set(iso+"|"+s.key,c)}));
  // сохранённый состав важнее рецепта: так живут изменённые вручную граммы и блюда, рецепт которых удалён
  const dishFix=f=>{const d=f.dish!=null?C.byId.get(f.dish):null, k=num(f.k)||1;
    const items=Array.isArray(f.items)&&f.items.length?f.items.map(x=>[x[0],num(x[1])]):d?d.items.map(([p,g])=>[p,r3(g*k)]):null;
    return items?Object.assign({items,k,dish:f.dish==null?null:f.dish,name:f.name||d&&d.name||"",keep:d?d.keep:null,gone:f.dish!=null&&!d,excl:C.excluded({id:f.dish,items})},C.prep({items})):null};
  Object.keys(I.fixed||{}).sort().forEach(iso=>Object.keys(I.fixed[iso]||{}).forEach(key=>{const c=at.get(iso+"|"+key), f=I.fixed[iso][key]; if(!c||!f) return;
    if(f.kind==="lock"){const x=dishFix(f);
      if(!x){C.issues.push({code:"missing_dish",iso,slot:key,dish:f.dish}); c.fix={kind:"skip",lock:true}; return}
      if(x.gone) C.issues.push({code:"missing_dish",iso,slot:key,dish:f.dish});
      if(x.excl) C.issues.push({code:"lock_excluded",iso,slot:key,dish:f.dish});
      c.fix=Object.assign(x,{kind:"fresh",lock:!f.soft})}
    else c.fix={kind:f.kind,dish:f.dish==null?null:f.dish,name:f.name||"",mac:(f.mac||[0,0,0,0]).map(num),ref:f.ref||null,k:num(f.k)||1}}));
  // готовки плана, которые сохраняются
  (I.pinned||[]).forEach(b=>{const x=dishFix(b); if(!x){C.issues.push({code:"missing_dish",dish:b.dish,cook:b.key}); return}
    const lk=new Set((b.lock||[]).map(z=>z.join("|"))), cells=(b.cells||[]).map(z=>at.get(z[0]+"|"+z[1])).filter(c=>c&&!c.fix); if(!cells.length) return;
    if(b.iso<I.today) C.issues.push({code:"missed_cook",iso:b.iso,dish:b.dish,cook:b.key});
    const p=Object.assign(x,{key:b.key,iso:b.iso,d:Math.max(0,days(I.today,b.iso)),cells}); L.pinned.push(p);
    cells.forEach(c=>{c.fix={kind:"cook",b:p,lock:lk.has(c.iso+"|"+c.key),mac:p.mac,dm:p.dm,dish:p.dish,name:p.name,k:p.k}})});
  // контейнеры и чужие готовки: сначала названные приёмы, затем ближайший срок первым (при избытке — два приёма в день)
  const open=c=>c.main&&!c.fix;
  (I.supply||[]).slice().sort((a,b)=>cmp(a.exp||"9999",b.exp||"9999")||cmp(String(a.id),String(b.id))).forEach(b=>{
    let n=Math.floor(num(b.n)+1e-9); const from=b.from&&b.from>I.today?b.from:I.today, fp=b.fromSlot?Math.max(0,C.main.indexOf(b.fromSlot)):0;
    const fit=c=>open(c)&&c.iso>=from&&!(c.iso===b.from&&c.pos<fp)&&!(b.exp&&c.iso>b.exp);
    const put=c=>{c.fix={kind:b.kind==="planned"?"planned":"ready",ref:b.id,dish:b.dish==null?null:b.dish,name:b.name||"",mac:(b.mac||[0,0,0,0]).map(num),k:1}; n--};
    (b.at||[]).forEach(z=>{const c=at.get(z[0]+"|"+z[1]); if(n>0&&c&&fit(c)) put(c)});
    C.isos.forEach(iso=>{if(n<=0||iso<from) return; const left=b.exp?days(iso,b.exp)+1:99, per=n>left?2:1; L.cells.filter(c=>c.iso===iso&&fit(c)).slice(0,per).forEach(c=>{if(n>0) put(c)})});
    if(n>0) C.issues.push({code:"extra_portions",ref:b.id,name:b.name||"",n})});
  // дни готовки: заданные или те, при которых порции стоят меньше всего
  const free=L.cells.filter(open), start=R.when==="day"?0:Math.max(0,C.main.length-1), from=R.notBefore&&R.notBefore>I.today?R.notBefore:I.today;
  const age=(D,c)=>{let a=-1; D.forEach(d=>{if(d<c.d||d===c.d&&c.pos>=start) a=c.d-d}); return a};
  let cd=[];
  if(Array.isArray(R.cookDays)) cd=[...new Set(R.cookDays)].filter(x=>C.isos.includes(x)&&x>=from).sort().map(x=>C.isos.indexOf(x));
  else if(free.length){const last=Math.max(...free.map(c=>c.d)), span=new Set(free.map(c=>c.d)).size, n=Math.max(0,Math.min(7,Math.round(num(R.cooks))));
    const can=C.isos.map((x,i)=>i).filter(i=>C.isos[i]>=from&&i<=last), k=Math.min(n,Math.ceil(n*span/7),Math.ceil(free.length/2),can.length);
    const A=[0,1,3,12,60], cost=D=>free.reduce((a,c)=>{const g=age(D,c); return a+(g<0?14:A[Math.min(g,4)])},0); let best=null;
    const go=(i,D)=>{if(D.length===k){const p=cost(D); if(!best||p<best.p) best={p,D:D.slice()}; return} for(let j=i;j<can.length;j++){D.push(can[j]); go(j+1,D); D.pop()}};
    if(k>0) go(0,[]); cd=best?best.D:[]}
  L.cookDays=cd.map(i=>C.isos[i]);
  cd.forEach((d,j)=>{const nx=cd[j+1], cells=free.filter(c=>(c.d>d||c.d===d&&c.pos>=start)&&(nx==null||c.d<nx||c.d===nx&&c.pos<start)); if(cells.length) L.segs.push({d,iso:C.isos[d],cells})});
  L.segs.forEach((s,j)=>s.cells.forEach(c=>c.seg=j)); L.free=L.cells.filter(c=>!c.fix); L.free.forEach((c,i)=>c.i=i);
  // из чего выбирать
  const memo={}; L.free.forEach(c=>{const mt=weekend(c.iso)&&R.maxTW!=null?num(R.maxTW):num(R.maxT), k=c.key+"|"+mt; c.pool=memo[k]=memo[k]||C.pool(c.key,d=>C.fits(d.src,c.key),mt,MIN_FRESH)});
  if(L.segs.length){const base=C.pool("cook",d=>d.keep>=1&&C.main.some(k=>C.fits(d.src,k)),num(R.cookT),MIN_BATCH); L.segs.forEach(s=>s.pool=base)}
  if(R.once&&L.segs.length){const s0=L.segs[0], n=s0.cells.length, quick=p=>{const q=p.filter(i=>C.D[i].t<=10); return q.length?q:p};
    L.segs.forEach(s=>{const m=s.cells.length; s.per=num(R.oncePer)||(m<2?1:m<=6?2:m<=9?3:4); s.cells.forEach(c=>{c.pool=[]})});
    C.slots.forEach(z=>{if(C.isMain(z.key)) return; const all=L.free.filter(c=>c.key===z.key), cells=all.filter(c=>c.d>s0.d); all.forEach(c=>{c.pool=quick(c.pool)}); if(!cells.length) return;
      const pool=C.pool("cook "+z.key,d=>d.keep>=1&&d.t>10&&C.fits(d.src,z.key),num(R.cookT),2); if(!pool.length) return;
      const had=cells[0].pool.some(i=>C.D[i].t<=10); cells.forEach(c=>{if(!had) c.pool=[]; c.seg=L.segs.length}); L.segs.push({d:s0.d,iso:s0.iso,cells,pool,per:cells.length>3?2:1})})}
  [...new Set(L.free.filter(c=>!c.pool.length&&!(c.seg!=null&&L.segs[c.seg].pool.length)).map(c=>c.key))].forEach(key=>C.issues.push({code:"no_dish",slot:key}));
  return L}

/* ---------- Оценка: чем меньше, тем лучше ---------- */
function evaluator(C,L){
  const H=C.H, D=C.D, nD=C.dmKeys.length, fixedMains=[], fixedKind=[], fdm=new Float64Array(Math.max(1,nD*H)), baseNeed=[];
  const base=C.isos.map(iso=>((C.I.ate||{})[iso]||[0,0,0,0]).map(num)), T=C.T.map(t=>Object.assign({},t));
  L.cells.forEach(c=>{const f=c.fix; if(!f) return;
    if(f.kind==="out"){const s=C.slots[c.si].share, t=T[c.d], z=C.T[c.d]; ["kcal","p","f","c","fMax"].forEach(k=>t[k]-=z[k]*s); return} // ем вне дома: доля нормы уходит
    if(f.mac) for(let j=0;j<4;j++) base[c.d][j]+=f.mac[j];
    if(f.kind==="fresh") f.need.forEach(([i,g])=>baseNeed.push([i,c.d,g])); (f.dm||[]).forEach(([i,g])=>fdm[i*H+c.d]+=g);
    if(f.name&&f.kind!=="skip"){const k=C.kindI(f.dish!=null&&C.byId.has(f.dish)?C.byId.get(f.dish).src:{id:f.dish,name:f.name,items:f.items||[]}); if(k>=0) fixedKind.push(c.d*1000+k)}
    if(c.main&&f.name&&f.kind!=="skip") fixedMains.push([c.d,f.dish==null?"n:"+f.name:f.dish])});
  L.pinned.forEach(b=>b.need.forEach(([i,g])=>baseNeed.push([i,b.d,g*b.cells.length]))); // продукты нужны в день готовки
  // запасы после чужих резервов; просроченное не считается
  const led=ledger({today:C.I.today,stock:C.I.stock,needs:C.I.needs,ident:C.ident}), lots=[];
  led.left.forEach(l=>{const i=C.keyI(l.pid); (lots[i]=lots[i]||[]).push({g:l.g,e:l.exp?Math.min(H+9,days(C.I.today,l.exp)):99})});
  const K=C.keys.length, price=C.keys.map(k=>num(C.price(k))), packM=new Map();
  const packG=(i,g)=>{const q=Math.ceil(g), m=i*1e6+q; let v=packM.get(m); if(v===undefined){v=Math.max(g,num(C.pack(C.keys[i],q))||q); packM.set(m,v)} return v};
  const lotL=[...Array(K)].map((_,i)=>lots[i]?{e:lots[i].map(x=>x.e),g:lots[i].map(x=>x.g)}:null);
  const need0=new Float64Array(K*H), need=new Float64Array(K*H), hot0=new Uint8Array(K), hot=new Uint8Array(K);
  baseNeed.forEach(([i,d,g])=>{need0[i*H+d]+=g; hot0[i]=1}); lotL.forEach((x,i)=>{if(x) hot0[i]=1});
  const tot=base.map(()=>[0,0,0,0]), dmA=new Float64Array(fdm.length), eurW=W.eur[C.R.budget]!=null?W.eur[C.R.budget]:W.eur.mid, weekEur=num(C.R.weekEur);
  const M=L.cells.filter(c=>c.main&&!(c.fix&&(c.fix.kind==="out"||c.fix.kind==="skip"))).length; // ориентир 4–6 основных блюд на 14 приёмов
  const few=Math.min(4,Math.max(M?1:0,Math.round(M*4/14))), many=Math.max(few,Math.round(M*6/14)), nSlot=C.slots.map((s,si)=>L.cells.filter(c=>c.si===si&&!c.main).length);
  const fixId=new Map(); fixedMains.forEach(([,id])=>{if(!fixId.has(id)) fixId.set(id,D.length+fixId.size)}); D.forEach(d=>{if(fixId.has(d.id)) fixId.set(d.id,d.i)});
  const fm=fixedMains.map(([d,id])=>[d,fixId.get(id)]), cnt=new Int32Array(D.length+fixId.size+1), rep=new Int32Array(D.length+1);
  const NK=C.kindN(), kc=new Int32Array(Math.max(1,NK*H));
  function score(g){let s=0, uniq=0; const dayMain=[];
    for(let d=0;d<H;d++){for(let j=0;j<4;j++) tot[d][j]=base[d][j]; dayMain.push([])}
    need.set(need0); hot.set(hot0); dmA.set(fdm); cnt.fill(0);
    const main=(d,i)=>{if(!cnt[i]++) uniq++; if(cnt[i]>3) s+=W.tired*(cnt[i]-3); if(dayMain[d].includes(i)) s+=W.sameDay; dayMain[d].push(i)}; fm.forEach(([d,i])=>main(d,i));
    if(NK) kc.fill(0); const kind=(d,k)=>{if(k>=0&&kc[d*NK+k]++) s+=W.sameKind}; fixedKind.forEach(z=>kind(Math.floor(z/1000),z%1000));
    const eat=(d,x,k)=>{kind(d,x.kd);const t=tot[d], m=x.mac; t[0]+=m[0]*k; t[1]+=m[1]*k; t[2]+=m[2]*k; t[3]+=m[3]*k; for(const [i,q] of x.dm) dmA[i*H+d]+=q*k};
    const take=(d,x,k)=>{for(const [i,q] of x.need){need[i*H+d]+=q*k; hot[i]=1}};
    const nb=g.seg.map(z=>z.b.map(()=>0)), reps=[];
    L.free.forEach((c,ci)=>{const z=g.cell[ci];
      if(c.seg!=null&&z.a>=0){const b=g.seg[c.seg].b[z.a]; nb[c.seg][z.a]++; eat(c.d,D[b.d],b.k); if(c.main) main(c.d,b.d); return}
      if(z.d<0){s+=W.empty; return}
      const x=D[z.d]; eat(c.d,x,z.k); take(c.d,x,z.k); s+=x.bonus+(z.k!==1?W.big:0);
      if(c.main){main(c.d,z.d); if(L.segs.length) s+=W.fresh} else (reps[c.si]=reps[c.si]||[]).push(z.d)});
    g.seg.forEach((z,j)=>z.b.forEach((b,q)=>{const n=nb[j][q]; if(!n) return; const x=D[b.d]; take(L.segs[j].d,x,b.k*n); s+=x.bonus+x.t*W.time+(n===1?W.one:0)+(b.k!==1?W.big*n:0)}));
    reps.forEach((l,si)=>{let u=0; l.forEach(i=>{if(!rep[i]++) u++}); l.forEach(i=>{if(rep[i]>3) s+=W.breakRep*(rep[i]-3)/rep[i]}); l.forEach(i=>{rep[i]=0}); if(u<2&&nSlot[si]>(NK?2:3)) s+=W.breakFew});
    for(let d=0;d<H;d++){const t=T[d], z=C.T[d], m=tot[d], e=Math.abs(m[0]-t.kcal)/z.kcal;
      s+=e*W.k+(e>OK_K?(e-OK_K)*W.k5:0)+(e>WARN_K?(e-WARN_K)*W.k10:0);
      if(t.p>0&&m[1]<t.p){const q=(t.p-m[1])/z.p; s+=q*W.p100+(q>1-OK_P?(q-1+OK_P)*W.p95:0)}
      if(z.fMax>0&&m[2]>t.fMax) s+=(m[2]-t.fMax)/z.fMax*W.fat;
      if(z.c>0) s+=Math.abs(m[3]-t.c)/z.c*W.carb}
    for(let i=0;i<nD;i++) for(let d=0;d<H;d++){const v=C.dmKeys[i].v, q=dmA[i*H+d]; if(q>v) s+=(q-v)/v*W.dayMax}
    let eur=0;
    for(let i=0;i<K;i++){if(!hot[i]) continue; let sh=0; const x=lotL[i];
      if(!x) for(let d=0;d<H;d++) sh+=need[i*H+d];
      else {const q=x.g.slice();
        for(let d=0;d<H;d++){let n=need[i*H+d]; for(let j=0;j<q.length&&n>0;j++){if(x.e[j]<d||q[j]<=0) continue; const t=Math.min(q[j],n); q[j]-=t; n-=t} sh+=n}
        for(let j=0;j<q.length;j++) if(x.e[j]<H&&q[j]>1) s+=q[j]*price[i]/1000*W.waste+W.wasteN*q[j]/x.g[j]} // не использовано до срока
      if(sh>EPS) eur+=packG(i,sh)*price[i]/1000}
    s+=eur*eurW; if(weekEur>0&&eur>weekEur) s+=(eur-weekEur)*W.over;
    if(uniq<few) s+=(few-uniq)*W.few; if(uniq>many) s+=(uniq-many)*W.many;
    return s}
  return {T,base,few,many,score}}

/* ---------- Поиск ---------- */
const copy=g=>({cell:g.cell.map(z=>({d:z.d,k:z.k,a:z.a})),seg:g.seg.map(z=>({b:z.b.map(b=>({d:b.d,k:b.k}))}))});
const canEat=(C,s,b,c)=>!!b&&b.d>=0&&c.d-s.d<=C.D[b.d].keep&&C.fits(C.D[b.d].src,c.key);
// приём, до которого блюдо не доживает, переходит к другому блюду той же готовки, а если некому — готовится в этот день
function settle(C,L,g,j){const s=L.segs[j], B=g.seg[j].b; s.cells.forEach((c,q)=>{const z=g.cell[c.i];
  if(z.a>=0&&canEat(C,s,B[z.a],c)||z.a<0&&z.d>=0) return; z.a=-1;
  for(let t=0;t<B.length;t++){const a=(q+t)%B.length; if(canEat(C,s,B[a],c)){z.a=a; break}}})}
function* search(C,L,E,seed,iters,restarts){
  const rnd=rng(seed), pick=l=>l[Math.floor(rnd()*l.length)], kp=()=>C.ks.length>2?rnd()<0.35?pick(C.ks):1:C.ks.length>1&&rnd()<0.25?C.ks[1]:C.ks[0], per=Math.max(1,Math.min(3,Math.round(num(C.R.perCook))||2)); let best=null, n=0;
  const gen=()=>{const g={cell:L.free.map(c=>({d:c.pool.length?pick(c.pool):-1,k:kp(),a:-1})),seg:L.segs.map(s=>({b:s.pool.length?[...Array(Math.min(s.per||per,s.cells.length))].map(()=>({d:pick(s.pool),k:kp()})):[]}))};
    L.segs.forEach((s,j)=>{const B=g.seg[j].b; if(B.length){s.cells.forEach((c,q)=>g.cell[c.i].a=q%B.length); settle(C,L,g,j)}}); return g};
  if(!L.free.length){const g=gen(); return {g,s:E.score(g)}}
  for(let rs=0;rs<restarts;rs++){let x=gen(), sx=E.score(x), loc=x, sl=sx;
    for(let i=0;i<iters;i++){const y=copy(x), z=rnd(), heat=25*(1-i/iters)*(1-i/iters);
      if(L.segs.length&&z<0.45){const j=Math.floor(rnd()*L.segs.length), s=L.segs[j], B=y.seg[j].b;
        if(B.length){const q=rnd(), a=Math.floor(rnd()*B.length);
          if(q<0.5) B[a].d=pick(s.pool); else if(q<0.65) B[a].k=pick(C.ks); else {const c=y.cell[pick(s.cells).i]; c.a=q<0.95||c.d<0?Math.floor(rnd()*B.length):-1}
          settle(C,L,y,j)}}
      else {const ci=Math.floor(rnd()*L.free.length), c=L.free[ci], u=y.cell[ci], q=rnd();
        if(q<0.65){if(c.pool.length) u.d=pick(c.pool)} else if(q<0.85) u.k=pick(C.ks);
        else {const v=y.cell[pick(L.free.filter(w=>w.si===c.si)).i].d; if(c.pool.includes(v)) u.d=v}}
      const sy=E.score(y); if(sy<=sx||sy-sx<heat*rnd()*rnd()){x=y; sx=sy; if(sy<sl){sl=sy; loc=y}}
      if(++n%100===0) yield n}
    // доводка: полный перебор по одному приёму и по одной готовке, пока становится лучше
    for(let pass=0,up=true;up&&pass<4;pass++){up=false; const tryIt=y=>{const v=E.score(y); if(v<sl-1e-9){sl=v; loc=y; up=true}};
      for(let ci=0;ci<L.free.length;ci++){const c=L.free[ci]; if(loc.cell[ci].a>=0) continue;
        for(const d of c.pool) for(const k of C.ks){const y=copy(loc); y.cell[ci].d=d; y.cell[ci].k=k; tryIt(y); if(++n%100===0) yield n}}
      for(let j=0;j<L.segs.length;j++) for(let a=0;a<loc.seg[j].b.length;a++) for(const d of L.segs[j].pool) for(const k of C.ks){
        const y=copy(loc); y.seg[j].b[a]={d,k}; settle(C,L,y,j); tryIt(y); if(++n%100===0) yield n}
      for(let j=0;j<L.segs.length;j++) for(const c of L.segs[j].cells) for(let a=0;a<loc.seg[j].b.length;a++){
        const y=copy(loc); if(!canEat(C,L.segs[j],y.seg[j].b[a],c)) continue; y.cell[c.i].a=a; tryIt(y); if(++n%100===0) yield n}}
    if(!best||sl<best.s-1e-9) best={g:loc,s:sl}}
  return best}

/* ---------- Готовый план ---------- */
const scale=(items,k)=>items.map(([p,g])=>[p,r3(g*k)]), mul=(m,k)=>m.map(v=>r1(v*k)), dup=items=>items.map(x=>x.slice());
function finish(C,L,E,res,seed){
  const D=C.D, I=C.I, cooks=[], plan=[], raw=E.base.map(m=>m.slice());
  const out=C.isos.map((iso,d)=>({iso,meals:[],target:{kcal:Math.round(E.T[d].kcal),p:Math.round(E.T[d].p),f:Math.round(E.T[d].f),c:Math.round(E.T[d].c)}}));
  L.pinned.forEach(b=>cooks.push({key:b.key,iso:b.iso,dish:b.dish,name:b.name,k:b.k,n:b.cells.length,items:dup(b.items),mac:mul(b.mac,1),keep:b.keep,cells:b.cells.map(c=>[c.iso,c.key])}));
  const used=new Set(cooks.map(x=>x.key)), segB=L.segs.map((s,j)=>res.g.seg[j].b.map((b,a)=>{const cells=s.cells.filter(c=>res.g.cell[c.i].a===a); if(!cells.length) return null;
    const x=D[b.d]; let key=s.iso+":"+x.id, q=1; while(used.has(key)) key=s.iso+":"+x.id+"#"+(++q); used.add(key);
    const o={key,iso:s.iso,dish:x.id,name:x.name,k:b.k,n:cells.length,items:scale(x.items,b.k),mac:mul(x.mac,b.k),keep:x.keep,cells:cells.map(c=>[c.iso,c.key])}; cooks.push(o); return o}));
  cooks.sort((a,b)=>cmp(a.iso,b.iso)||cmp(a.key,b.key));
  cooks.forEach(o=>o.items.forEach(([p,g])=>plan.push({pid:p,g:r3(g*o.n),iso:o.iso<I.today?I.today:o.iso})));
  const fresh=(d,items)=>items.forEach(([p,g])=>plan.push({pid:p,g,iso:C.isos[d]}));
  L.cells.forEach(c=>{const f=c.fix; let m;
    if(f){m={slot:c.key,kind:f.kind,dish:f.dish==null?null:f.dish,name:f.name||"",k:f.k||1,mac:mul(f.mac||[0,0,0,0],1)}; if(f.lock) m.lock=true; if(f.ref) m.ref=f.ref;
      if(f.b){m.cook=f.b.key; m.items=dup(f.b.items)} else if(f.kind==="fresh"){m.items=dup(f.items); fresh(c.d,m.items)}}
    else {const z=res.g.cell[c.i], b=c.seg!=null&&z.a>=0?segB[c.seg][z.a]:null, x=b?D[res.g.seg[c.seg].b[z.a].d]:z.d<0?null:D[z.d], k=b?b.k:z.k;
      m=b?{slot:c.key,kind:"cook",dish:b.dish,name:b.name,k,mac:b.mac.slice(),items:dup(b.items),cook:b.key}
        :x?{slot:c.key,kind:"fresh",dish:x.id,name:x.name,k,mac:mul(x.mac,k),items:scale(x.items,k)}:{slot:c.key,kind:"empty",dish:null,name:"",k:1,mac:[0,0,0,0]};
      if(m.kind==="fresh") fresh(c.d,m.items); if(x) x.mac.forEach((v,j)=>raw[c.d][j]+=v*k)}
    out[c.d].meals.push(m)});
  const issues=C.issues.slice();
  out.forEach((x,d)=>{const t=E.T[d], z=C.T[d], m=raw[d], e=Math.abs(m[0]-t.kcal)/z.kcal, q=t.p>0?(t.p-m[1])/z.p:0; x.tot=mul(m,1); x.dev={kcal:r1((m[0]-t.kcal)/z.kcal*100),p:t.p>0?r1(-q*100):0};
    x.level=e<=OK_K+1e-9&&q<=1-OK_P+1e-9?"ok":e<=WARN_K+1e-9&&q<=0.1+1e-9?"warn":"bad"; if(x.level!=="ok") issues.push({code:"off_target",iso:x.iso,kcal:x.dev.kcal,p:x.dev.p,level:x.level})});
  const led=ledger({today:I.today,until:C.until,stock:I.stock,needs:I.needs,plan,ident:C.ident});
  const buy=led.short.map(s=>{const own=s.parts.filter(p=>!p.ext), g=Math.max(s.g,num(C.pack(s.pid,Math.ceil(s.g)))||s.g), pr=num(C.price(s.pid));
    return {pid:s.pid,need:r1(s.g),own:r1(s.own),g:r1(g),by:s.by,first:own.length?own[0].iso:null,eur:Math.round(g*pr)/1000,priced:pr>0}});
  if(led.waste.length) issues.push({code:"waste",items:led.waste}); if(led.expired.length) issues.push({code:"expired",items:led.expired});
  const mains=new Set(out.flatMap(x=>x.meals.filter(m=>C.isMain(m.slot)&&m.kind!=="out"&&m.kind!=="skip"&&m.name).map(m=>m.dish==null?"n:"+m.name:m.dish)));
  if(L.free.length&&mains.size<E.few) issues.push({code:"low_variety",n:mains.size});
  const cost=Math.round(buy.reduce((a,b)=>a+b.eur,0)*100)/100; if(num(C.R.weekEur)>0&&cost>num(C.R.weekEur)) issues.push({code:"over_budget",eur:cost,limit:num(C.R.weekEur)});
  const cntL=l=>out.filter(x=>x.level===l).length;
  return {v:1,seed,today:I.today,until:C.until,days:out,cooks,cookDays:[...new Set(cooks.map(x=>x.iso).concat(L.cookDays))].sort(),needs:plan,buy,waste:led.waste,expired:led.expired,
    cost,noPrice:buy.filter(b=>!b.priced).length,relaxed:C.relaxed.slice(),issues,mains:mains.size,stats:{ok:cntL("ok"),warn:cntL("warn"),bad:cntL("bad")},score:r3(res.s),note:ALLERGY_NOTE}}

/* Задание по частям: run(n) проверяет около n×100 вариантов и возвращает true, когда готово. Результат от размера частей не зависит. */
function job(input,opt){opt=opt||{};
  const C=compile(input), L=layout(C), E=evaluator(C,L), seed=Math.round(num(input.seed))||1, it=search(C,L,E,seed,opt.iters||2500,opt.restarts||2); let plan=null;
  return {run(n){for(let i=0;i<(n||1)&&!plan;i++){const x=it.next(); if(x.done) plan=finish(C,L,E,x.value,seed)} return !!plan},result(){return plan}}}
function build(input,opt){const j=job(input,opt); while(!j.run(1000)); return j.result()}

/* ---------- Пересчёт уже составленного плана ----------
   scope: {type:"day",iso} — незакреплённые блюда этого дня, которые готовятся в этот же день; {type:"week",from} — всё незакреплённое с этого дня;
   {type:"extend"} — только дни, которых в плане нет; {type:"none"} — ничего, только пересчитать итоги.
   Закреплённое, съеденное, контейнеры и готовки, начатые раньше, не меняются. */
function freeze(input,plan,scope){
  const I=Object.assign({},input), fixed={}, pins={}, at={}, today=I.today; Object.keys(I.fixed||{}).forEach(iso=>{fixed[iso]=Object.assign({},I.fixed[iso])});
  const sup=new Set((I.supply||[]).map(b=>b.id)), by=new Map((plan.cooks||[]).map(b=>[b.key,b]));
  const inScope=(iso,m)=>{const own=m.kind==="fresh"||m.kind==="empty";
    if(scope.type==="day") return iso===scope.iso&&own;
    if(scope.type==="week") return iso>=scope.from&&(own||m.kind==="cook"&&by.has(m.cook)&&by.get(m.cook).iso>=scope.from);
    return scope.type==="cell"&&iso===scope.iso&&m.slot===scope.slot};
  (plan.days||[]).forEach(d=>{if(d.iso<today) return; d.meals.forEach(m=>{const f=fixed[d.iso]=fixed[d.iso]||{}; if(f[m.slot]||!m.lock&&inScope(d.iso,m)) return;
    if(m.kind==="fresh") f[m.slot]={kind:"lock",soft:!m.lock,dish:m.dish,k:m.k,items:m.items,name:m.name};
    else if(m.kind==="cook"){const b=by.get(m.cook); if(!b) return; const p=pins[b.key]=pins[b.key]||{key:b.key,iso:b.iso,dish:b.dish,k:b.k,name:b.name,items:b.items,cells:[],lock:[]}; p.cells.push([d.iso,m.slot]); if(m.lock) p.lock.push([d.iso,m.slot])}
    else if(m.kind==="ready"||m.kind==="planned"){if(sup.has(m.ref)) (at[m.ref]=at[m.ref]||[]).push([d.iso,m.slot])} // контейнер остаётся на своём месте, если он ещё есть
    else f[m.slot]={kind:m.kind==="out"?"out":"skip"}})});
  I.fixed=fixed; I.pinned=(I.pinned||[]).concat(Object.values(pins)); I.supply=(I.supply||[]).map(b=>at[b.id]&&!b.at?Object.assign({},b,{at:at[b.id]}):b);
  if(scope.type==="week"){I.rules=Object.assign({},I.rules,{notBefore:scope.from}); const keep=(plan.cookDays||[]).filter(x=>x>=scope.from&&x>=today); if(keep.length&&!I.rules.cookDays) I.rules.cookDays=keep}
  else if(scope.type!=="extend") I.rules=Object.assign({},I.rules,{cookDays:[]}); // новые готовки не заводим
  return I}
const repair=(input,plan,scope,opt)=>build(freeze(input,plan,scope),opt);
const extend=(input,plan,opt)=>repair(input,plan,{type:"extend"},opt);
const mealAt=(plan,iso,slot)=>{const d=(plan.days||[]).find(x=>x.iso===iso); return d?d.meals.find(m=>m.slot===slot)||null:null};
const canChange=(input,m,c)=>{const fx=((input.fixed||{})[c.iso]||{})[c.slot]; return !!m&&c.iso>=input.today&&["fresh","cook","empty"].includes(m.kind)&&!(fx&&fx.kind!=="lock")};

/* Ручная замена: {iso,slot,dish,k,all}. all — заменить все порции этой готовки. Выбранное закрепляется, остальное не меняется.
   Возвращает {plan} или {error}: fixed — приём нельзя менять, dish — нет блюда, keep — не доживёт до последнего приёма, portion — порция не 1 и не 1,5 */
function replace(input,plan,ch){
  const m=mealAt(plan,ch.iso,ch.slot), d=(input.dishes||[]).find(x=>x.id===ch.dish), k=ch.k==null?1:num(ch.k);
  if(!canChange(input,m,ch)) return {error:"fixed"}; if(!d) return {error:"dish"}; if(k!==1&&k!==1.5) return {error:"portion"};
  const P=JSON.parse(JSON.stringify(plan)), mm=mealAt(P,ch.iso,ch.slot), items=scale(d.items.filter(x=>num(x[1])>0).map(([p,g])=>[p,num(g)]),k);
  if(ch.all&&m.kind==="cook"){const b=P.cooks.find(x=>x.key===m.cook), old=b.key, last=b.cells.map(z=>z[0]).sort().pop();
    if(days(b.iso<input.today?input.today:b.iso,last)>num(d.keep)) return {error:"keep"};
    Object.assign(b,{key:b.iso+":"+d.id+"~"+old,dish:d.id,name:d.name,k,items}); P.days.forEach(x=>x.meals.forEach(z=>{if(z.cook===old){z.lock=true; z.cook=b.key}}))}
  else {Object.assign(mm,{kind:"fresh",dish:d.id,name:d.name,k,items,lock:true}); delete mm.cook}
  const I=Object.assign({},input); if(((I.fixed||{})[ch.iso]||{})[ch.slot]){I.fixed=Object.assign({},I.fixed,{[ch.iso]:Object.assign({},I.fixed[ch.iso])}); delete I.fixed[ch.iso][ch.slot]}
  return {plan:repair(I,P,{type:"none"})}}

/* Варианты замены приёма, лучшие первыми: [{dish,name,k,mac,kcal и p — отклонение дня в %,missing — скольких продуктов нет дома,cost,score}] */
function alternatives(input,plan,cell,limit){
  const m=mealAt(plan,cell.iso,cell.slot); if(!canChange(input,m,cell)) return [];
  const P=JSON.parse(JSON.stringify(plan)); delete mealAt(P,cell.iso,cell.slot).lock;
  const I=freeze(input,P,{type:"cell",iso:cell.iso,slot:cell.slot}); if(I.fixed[cell.iso]) delete I.fixed[cell.iso][cell.slot];
  I.supply=I.supply.map(b=>Object.assign({},b,{n:(b.at||[]).length})); // свободные порции сюда не подставляем: это отдельное действие
  const C=compile(I), L=layout(C), E=evaluator(C,L), c=L.free.find(x=>x.iso===cell.iso&&x.key===cell.slot); if(!c) return [];
  const home=q=>((I.stock||{})[C.keys[q]]||[]).some(l=>num(l.g)>EPS&&!(l.exp&&l.exp<cell.iso));
  return c.pool.filter(i=>C.D[i].id!==m.dish).map(i=>{let b=null; C.ks.forEach(k=>{const s=E.score({cell:L.free.map(x=>({d:x===c?i:-1,k:x===c?k:1,a:-1})),seg:[]}); if(!b||s<b.s) b={i,s,k}}); return b})
    .sort((a,b)=>a.s-b.s||a.i-b.i).slice(0,limit||6).map(o=>{const d=C.D[o.i], t=E.T[c.d], z=C.T[c.d], day=d.mac.map((v,j)=>E.base[c.d][j]+v*o.k);
      return {dish:d.id,name:d.name,k:o.k,mac:mul(d.mac,o.k),kcal:r1((day[0]-t.kcal)/z.kcal*100),p:t.p>0?r1((day[1]-t.p)/z.p*100):0,missing:d.need.filter(([q])=>!home(q)).length,cost:Math.round(d.cost*o.k*100)/100,score:r3(o.s)}})}

/* Что изменилось: [{iso,slot,was,now}] */
function diff(a,b){const out=[], v=x=>x?[x.kind==="out"?"out":x.dish,x.name,x.k].join("|"):"", s=x=>x?{dish:x.dish,name:x.name,k:x.k}:null;
  (b.days||[]).forEach(d=>d.meals.forEach(m=>{const o=mealAt(a,d.iso,m.slot); if(v(o)!==v(m)) out.push({iso:d.iso,slot:m.slot,was:s(o),now:s(m)})})); return out}

/* ---------- Проверка жёстких правил: пустой список — план можно показывать ---------- */
function check(input,plan){
  const e=[], I=input, rules=Object.assign({when:"evening",portions:[1,1.5]},I.rules||{}), main=(I.slots||[]).map(s=>s.key).filter(k=>(I.main||["lunch","dinner"]).includes(k)), ident=I.ident||(x=>x);
  const xp=new Set(((I.exclude||{}).products||[]).flatMap(x=>[x,ident(x)])), xd=new Set((I.exclude||{}).dishes||[]), dish=new Map((I.dishes||[]).map(d=>[d.id,d])), cooks=new Map(plan.cooks.map(c=>[c.key,c])), pin=new Set((I.pinned||[]).map(b=>b.key));
  const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x[0]===b[i][0]&&Math.abs(x[1]-b[i][1])<0.002);
  if(plan.days.length!==(Math.round(num(I.days))||7)) e.push("не то число дней");
  plan.days.forEach((d,i)=>{if(d.iso!==isoAdd(I.today,i)) e.push(d.iso+": дни не подряд");
    if(d.meals.length!==I.slots.length||new Set(d.meals.map(m=>m.slot)).size!==I.slots.length) e.push(d.iso+": приёмы не совпадают");
    d.meals.forEach(m=>{const w=d.iso+" "+m.slot, fx=((I.fixed||{})[d.iso]||{})[m.slot], x=dish.get(m.dish);
      if(fx){if(fx.kind==="lock"?m.kind!=="skip"&&m.dish!==(fx.dish==null?null:fx.dish):m.kind!==fx.kind) e.push(w+": неприкосновенный приём изменён"); return}
      if((m.kind==="fresh"||m.kind==="cook")&&!m.lock&&!pin.has(m.cook)){if(!x){e.push(w+": неизвестное блюдо"); return}
        if(xd.has(m.dish)||x.items.some(([p])=>xp.has(p)||xp.has(ident(p)))) e.push(w+": исключённое — "+m.dish);
        if(!rules.portions.includes(m.k)) e.push(w+": порция "+m.k);
        if(!same(m.items,x.items.filter(z=>num(z[1])>0).map(([p,g])=>[p,num(g)*m.k]))) e.push(w+": граммы не по рецепту")}
      if(m.kind==="cook"){const c=cooks.get(m.cook); if(!c){e.push(w+": нет готовки"); return}
        if(!c.cells.some(z=>z[0]===d.iso&&z[1]===m.slot)) e.push(w+": готовка не знает приём");
        if(d.iso<c.iso||d.iso===c.iso&&main.indexOf(m.slot)<(rules.when==="day"?0:main.length-1)) e.push(w+": съедено до готовки");
        if(x&&days(c.iso<I.today?I.today:c.iso,d.iso)>num(x.keep)) e.push(w+": срок готового истёк")}})});
  plan.cooks.forEach(c=>{const n=plan.days.reduce((a,d)=>a+d.meals.filter(m=>m.cook===c.key).length,0); if(c.n!==c.cells.length||c.n!==n||!(n>0)) e.push("готовка "+c.key+": порций "+c.n+", приёмов "+n)});
  return e}

const PLANNER={build,job,repair,extend,replace,alternatives,diff,check,ledger,freeze,isoAdd,days,ALLERGY_NOTE,WEIGHTS:W,LIMITS:{OK_K,WARN_K,OK_P}};
if(typeof module!=="undefined"&&module.exports) module.exports=PLANNER; else root.PLANNER=PLANNER;
})(typeof window!=="undefined"?window:globalThis);
