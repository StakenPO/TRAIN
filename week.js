/* RATIO — неделя плана для показа: чистые функции этапа 6.3 (без DOM, хранилища, сети и часов).
   Ничего не меняет и не резервирует: получает готовые данные, возвращает строки недели, причины пустых приёмов,
   сколько дней осталось и чего не хватает. Список покупок от этого не зависит.

   view(input):
     today "YYYY-MM-DD"
     days [{iso, plan:bool, target:{kcal,p,f,c}, extra:[к,б,ж,у], meals:[{slot,title,dish,name,k,mac,lock,eaten,
            from: "fresh"|"cook"|"box"|"off", cook:{id,key,date,when,done}, box:id, exp — до какого дня годится порция, short:"none"|"late"|"early"|"frozen"|"nodish"}]}]
            mac — фактические КБЖУ приёма; null — неизвестны (порция будущей готовки вне плана)
     stock {pid:[{id,g,exp,in}]}, needs [{pid,g,iso}] — потребность по дням по той же формуле, что и резерв; group(pid) — ключ замен
     ledger — расход партий по датам (PLANNER.ledger); date(iso) → "17 декабря" */
(function(root){
"use strict";
const num=v=>{const x=+v; return isFinite(x)?x:0}, r1=x=>Math.round(x*10)/10, cmp=(a,b)=>a<b?-1:a>b?1:0;
const utc=s=>{const [y,m,d]=s.split("-").map(Number); return Date.UTC(y,m-1,d)}, days=(a,b)=>Math.round((utc(b)-utc(a))/864e5);
const plural=(n,f)=>{const a=n%100, b=n%10; return a>10&&a<20?f[2]:b===1?f[0]:b>1&&b<5?f[1]:f[2]};
const SOON=2, MIN=0.5, OK=0.05, WARN=0.10, OK_P=0.95; // границы отклонений те же, что у планировщика

/* Почему приём пустой и что можно сделать: cook — открыть готовку, thaw — разморозить, pick — выбрать блюдо самому.
   text — коротко для строки, more — подробно */
function reason(m,iso,date){const f=date||(x=>x), c=m.cook, open=c&&!c.done;
  if(!m.short) return null;
  if(m.short==="late") return {code:"late",text:"Готовое блюдо не доживёт до этого дня",more:m.exp?`Порция годится до ${f(m.exp)}, а этот приём позже.`:"Срок хранения закончится раньше этого приёма.",acts:["pick"]};
  if(m.short==="frozen") return {code:"frozen",text:"Контейнер в морозилке",more:"Порция вернётся сюда, когда контейнер разморозят.",acts:["thaw","pick"]};
  if(m.short==="early") return {code:"early",text:c&&c.date===iso?"Готовка в этот день позже, к этому приёму блюда ещё нет":c?"Блюдо будет готово только "+f(c.date):"Блюдо ещё не будет готово",more:c?`Готовка стоит на ${f(c.date)}${c.date===iso?", вечером":""}.`:"",acts:open?["cook","pick"]:["pick"]};
  if(m.short==="nodish") return {code:"nodish",text:"Подходящее блюдо не нашлось",more:"Под исключения, время и бюджет ничего не подошло. Приём останется пустым, пока вы не выберете блюдо.",acts:["pick"]};
  return {code:"none",text:"Не хватило порции",more:open?`В готовке на ${f(c.date)} порций меньше, чем приёмов, которые на неё рассчитывают.`:c||m.box?"Приготовленные порции закончились: их меньше, чем приёмов, или их съели раньше.":"Готовки этого блюда больше нет: её убрали или заменили.",acts:open?["cook","pick"]:["pick"]}}

/* Сколько дней плана осталось, считая сегодня. level: none — плана нет, ok, soon — пора предупредить, last — последний день */
function status(today,isos,date){const f=date||(x=>x), L=(isos||[]).filter(x=>x>=today).sort(), n=L.length;
  if(!n) return {left:0,until:null,level:"none",text:""};
  const until=L[n-1], level=until===today?"last":days(today,until)<SOON?"soon":"ok";
  return {left:n,until,level,text:level==="last"?"Сегодня последний день плана":level==="soon"?"План заканчивается завтра":`Осталось ${n} ${plural(n,["день","дня","дней"])} плана, до ${f(until)}`}}

/* Итог дня: всё съеденное, включая еду вне плана, и приёмы впереди. part — есть приём с неизвестными КБЖУ, отклонение не считаем */
function total(d){const t=[0,0,0,0], put=m=>(m||[]).forEach((v,i)=>{t[i]+=num(v)}), T=d.target||{}; put(d.extra); (d.meals||[]).forEach(m=>put(m.mac));
  const part=(d.meals||[]).some(m=>!m.mac), k=num(T.kcal), p=num(T.p); if(!(k>0)||part) return {tot:t.map(r1),part,dev:null,level:null};
  const e=(t[0]-k)/k, q=p>0?(t[1]-p)/p:0;
  return {tot:t.map(r1),part,dev:{kcal:r1(e*100),p:r1(q*100)},level:Math.abs(e)<=OK+1e-9&&q>=OK_P-1-1e-9?"ok":Math.abs(e)<=WARN+1e-9&&q>=-0.1-1e-9?"warn":"bad"}}

/* Что сказать об итоге дня. Превышение показываем любое, отклонение больше 5 % — отдельной строкой */
function notes(d){const T=d.target||{}, out=[], gap=Math.round(num(d.tot[0])-num(T.kcal)), p=Math.round(num(T.p)-num(d.tot[1])), empty=(d.meals||[]).filter(m=>m.why).length;
  if(d.part) out.push({code:"part",level:"info",text:"Итог без порции из готовки: её КБЖУ пока неизвестны"});
  if(!d.level) return out;
  if(Math.abs(d.dev.kcal)>OK*100) out.push({code:gap>0?"over":"under",level:d.level,text:`${gap>0?"Больше":"Меньше"} цели на ${Math.abs(gap)} ккал${gap<0&&empty?`: ${empty} ${plural(empty,["приём пустой","приёма пустые","приёмов пустые"])}`:""}`});
  if(d.dev.p<(OK_P-1)*100) out.push({code:"protein",level:d.level,text:`Белка меньше цели на ${p} г`});
  return out}

/* Чего не хватает к датам. Партия с истёкшим к нужному дню сроком не считается, каждая партия отдаётся один раз.
   need — вся потребность, have — сколько из неё закроют запасы, g — не хватает, by — к какому дню, parts — по дням,
   late — лежит дома, но испортится раньше, swap — столько свободного есть в продуктах-заменах swaps (само не подставляется) */
function shortage(o){if(typeof o.ledger!=="function") throw new Error("week: нужна функция ledger");
  const G=o.group||(x=>x), needs=(o.needs||[]).filter(n=>num(n.g)>0), L=o.ledger({today:o.today,until:o.until,stock:o.stock||{},needs}), all={};
  needs.forEach(n=>{all[n.pid]=(all[n.pid]||0)+num(n.g)}); const sum=l=>r1(l.reduce((a,x)=>a+num(x.g),0));
  return L.short.filter(s=>s.g>MIN).map(s=>{const parts=[]; let alt=[]; s.parts.forEach(x=>{const y=parts.find(z=>z.iso===x.iso); if(y) y.g+=x.g; else parts.push({iso:x.iso,g:x.g})}); parts.sort((a,b)=>cmp(a.iso,b.iso)).forEach(x=>{x.g=r1(x.g)});
    alt=L.left.filter(l=>l.pid!==s.pid&&G(l.pid)===G(s.pid)&&!(l.exp&&l.exp<parts[0].iso));
    return {pid:s.pid,need:r1(all[s.pid]),have:r1(all[s.pid]-s.g),g:r1(s.g),by:parts[0].iso,parts,
      late:sum(L.left.concat(L.expired).filter(l=>l.pid===s.pid)),swap:sum(alt),swaps:[...new Set(alt.map(l=>l.pid))].sort()}})
    .sort((a,b)=>cmp(a.by,b.by)||cmp(a.pid,b.pid))}

/* Итог черновика: empty — пустых приёмов, off — дни мимо цели, full — план целиком, buy — сколько продуктов не хватает, nothing — блюд нет вообще */
function verdict(V,date){const f=date||(x=>x), D=V.days, L=D.flatMap(d=>d.meals), empty=L.filter(m=>m.why).length, off=D.filter(d=>d.level&&d.level!=="ok"), live=L.filter(m=>!m.eaten), nothing=live.length>0&&live.every(m=>m.why);
  const e=empty?`${empty} ${plural(empty,["приём пустой","приёма пустые","приёмов пустые"])}`:"", o=off.length?`${off.length} ${plural(off.length,["день","дня","дней"])} мимо цели${off.length<D.length?": "+off.map(d=>f(d.iso)).join(", "):""}`:"";
  const buy=V.short?V.short.products.length:0, b=buy&&!nothing?`. Из запасов план не выполнить: не хватает ${buy} ${plural(buy,["продукта","продуктов","продуктов"])}`:"";
  return {empty,off:off.map(d=>d.iso),nothing,buy,full:!empty&&!off.length,text:(nothing?"Составить план не из чего: подходящих блюд нет":empty?"План неполный: "+[e,o].filter(Boolean).join("; "):o?"Все приёмы заполнены, но "+o:"Все приёмы заполнены, каждый день в пределах 5 % от цели")+b}}
// что ещё сказать о черновике
function remarks(p){const out=[], rel=new Set((p.relaxed||[]).map(x=>x.what)); if(rel.has("cost")) out.push("Часть блюд дороже выбранного бюджета: подходящих не хватило"); if(rel.has("time")) out.push("Часть блюд готовится дольше выбранного времени: подходящих не хватило");
  (p.issues||[]).forEach(i=>{if(i.code==="extra_portions") out.push(`«${i.name}»: ${i.n} ${plural(i.n,["порция не поместилась","порции не поместились","порций не поместились"])} в план`); else if(i.code==="lock_excluded") out.push("В закреплённом блюде есть исключённый продукт"); else if(i.code==="low_variety"&&i.n>0) out.push(`Разных основных блюд мало: ${i.n}`)});
  return [...new Set(out)]}

/* «Было → станет». A и B — {V: неделя из view, res: резерв {pid:г}, shop: список покупок {pid:{g,t}}, cooks: [{key,name,date,when,n}]}.
   Дни, приёмы и готовки — только изменившиеся; продукты — где разница заметна. same — не меняется ничего */
function compare(A,B){const mk=m=>m?[m.dish||"",m.name,num(m.k)||1,m.why?m.why.code:"",m.from||"",m.cook?m.cook.date:""].join("|"):"";
  const days=B.V.days.map(d=>{const a=A.V.days.find(x=>x.iso===d.iso)||{meals:[],tot:[0,0,0,0]}, meals=d.meals.map(m=>({slot:m.slot,title:m.title,was:a.meals.find(x=>x.slot===m.slot)||null,now:m})).filter(x=>mk(x.was)!==mk(x.now)); return {iso:d.iso,target:d.target,was:a,now:d,meals}}).filter(x=>x.meals.length||x.was.tot.some((v,i)=>Math.abs(v-x.now.tot[i])>0.5));
  const diff=(a,b,g)=>[...new Set(Object.keys(a).concat(Object.keys(b)))].map(pid=>({pid,was:r1(g(a[pid])),now:r1(g(b[pid]))})).filter(x=>Math.abs(x.was-x.now)>MIN).sort((x,y)=>(y.now-y.was)-(x.now-x.was)||cmp(x.pid,y.pid));
  const by=V=>Object.fromEntries(V.short.products.map(p=>[p.pid,p.g])), ck=c=>[c.date,c.when||"",c.name,c.n].join("|"), ca=new Map(A.cooks.map(c=>[c.key,c])), cb=new Map(B.cooks.map(c=>[c.key,c]));
  const cooks=[...new Set([...ca.keys(),...cb.keys()])].map(k=>({was:ca.get(k)||null,now:cb.get(k)||null})).filter(x=>!x.was||!x.now||ck(x.was)!==ck(x.now)).sort((x,y)=>cmp((x.now||x.was).date,(y.now||y.was).date)||(x.was?0:1)-(y.was?0:1));
  const out={days,cooks,short:diff(by(A.V),by(B.V),num),res:diff(A.res,B.res,num),shop:diff(A.shop,B.shop,x=>num(x&&x.g)),shopN:[Object.keys(A.shop).length,Object.keys(B.shop).length],shortN:[A.V.short.products.length,B.V.short.products.length]};
  out.same=!days.some(d=>d.meals.length)&&!cooks.length; return out}

function view(o){const out=(o.days||[]).map(d=>{const meals=d.meals.map(m=>Object.assign({},m,{why:m.eaten?null:reason(m,d.iso,o.date)})); const x=Object.assign({},d,{meals},total(d)); x.notes=notes(x); return x});
  const portions=out.flatMap(d=>d.meals.filter(m=>m.why).map(m=>({iso:d.iso,slot:m.slot,title:m.title,dish:m.dish,name:m.name,lock:!!m.lock,why:m.why})));
  const L=o.days||[]; return {status:status(o.today,L.filter(d=>d.plan).map(d=>d.iso),o.date),days:out,
    short:{products:shortage(Object.assign({},o,{until:L.length?L[L.length-1].iso:o.today})),portions}}}

const WEEK={view,compare,verdict,remarks,reason,status,total,notes,shortage};
if(typeof module!=="undefined"&&module.exports) module.exports=WEEK; else root.WEEK=WEEK;
})(typeof window!=="undefined"?window:globalThis);
