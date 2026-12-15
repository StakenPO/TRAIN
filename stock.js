/* RATIO · партии запасов: чистые функции над записью запаса s.stock.items[pid].
   Запись в прежнем формате {g, added, exp, min, cat} остаётся: g — сумма партий, exp — ближайший срок, added — самая ранняя дата.
   Прежние версии приложения читают и меняют только эти поля; партии лежат рядом в it.lots = [{id, g, in, exp}]
   и после чужих правок сверяются с g (reconcile).
   Расход — по FEFO: сначала партия с ближайшим сроком, без срока — последней, при равных — более ранняя. */
(function(root){
"use strict";
const num=v=>{const n=+v; return isFinite(n)?n:0};
const r1=v=>Math.round(v*10)/10;
const EPS=0.05;
const live=it=>(it.lots||[]).filter(l=>num(l.g)>EPS);
// порядок расхода
function fefo(a,b){const ea=a.exp||"9999", eb=b.exp||"9999"; if(ea!==eb) return ea<eb?-1:1; const ia=a.in||"", ib=b.in||""; if(ia!==ib) return ia<ib?-1:1; return a.id<b.id?-1:a.id>b.id?1:0}
const minIso=list=>list.filter(Boolean).sort()[0]||null;
// прежние поля по партиям
function sync(it){const L=live(it); it.lots=L; it.g=r1(L.reduce((a,l)=>a+num(l.g),0));
  if(L.length){it.exp=minIso(L.map(l=>l.exp)); const a=minIso(L.map(l=>l.in)); if(a) it.added=a} return it}
// завести партии у записи без них: одна партия на весь остаток
function init(it,newId){if(Array.isArray(it.lots)) return false; const g=r1(num(it.g));
  it.lots=g>EPS?[{id:newId(),g,in:it.added||null,exp:it.exp||null}]:[]; return true}
// положить: новая партия или добавить в существующую (тот же id)
function put(it,g,o,newId){g=r1(num(g)); if(!(g>0)) return null; o=o||{}; let l=o.id&&(it.lots||[]).find(x=>x.id===o.id);
  if(l) l.g=r1(num(l.g)+g); else {l={id:o.id||newId(),g,in:o.in||null,exp:o.exp||null}; it.lots.push(l)}
  sync(it); return [l.id,g]}
// взять по FEFO; возвращает части [[lotId,g,exp,in]] для возврата в те же партии
function take(it,g){let left=r1(num(g)); const out=[];
  for(const l of live(it).sort(fefo)){if(left<=EPS) break; const t=r1(Math.min(num(l.g),left)); l.g=r1(num(l.g)-t); left=r1(left-t); out.push([l.id,t,l.exp||null,l.in||null])}
  sync(it); return out}
// взять из одной партии (отмена покупки, порча): не больше, чем в ней осталось
function takeLot(it,lotId,g){const l=(it.lots||[]).find(x=>x.id===lotId); if(!l) return null; const t=r1(Math.min(num(l.g),g==null?num(l.g):num(g)));
  l.g=r1(num(l.g)-t); sync(it); return t>0?[lotId,t,l.exp||null,l.in||null]:null}
// вернуть взятое в те же партии (если партии уже нет — она заводится заново с прежними сроками)
function putBack(it,parts){(parts||[]).forEach(([id,g,exp,inn])=>{let l=it.lots.find(x=>x.id===id); if(l) l.g=r1(num(l.g)+num(g)); else it.lots.push({id,g:r1(num(g)),in:inn||null,exp:exp||null})}); sync(it)}
// сверка после прежней версии: остаток и срок поменяли без партий. Возвращает описание изменений или null
function reconcile(it,newId,today){let ch=null; if(init(it,newId)) ch={init:true};
  const exp0=minIso(live(it).map(l=>l.exp)); // ближайший срок до сверки: если прежняя версия срок не трогала, он равен it.exp
  const sum=r1(live(it).reduce((a,l)=>a+num(l.g),0)), g=r1(Math.max(0,num(it.g))), exp=it.exp||null, d=r1(g-sum);
  if(d>EPS){it.lots.push({id:newId(),g:d,in:today,exp:live(it).length?null:exp}); ch=Object.assign(ch||{},{add:d})}
  else if(d<-EPS){take(it,-d); ch=Object.assign(ch||{},{take:-d})}
  sync(it);
  // срок поменяли в прежней версии: там он один на весь продукт — так и понимаем, он относится ко всем партиям
  if(!(ch&&ch.init)&&live(it).length&&exp!==exp0&&exp!==(it.exp||null)){live(it).forEach(l=>l.exp=exp); sync(it); ch=Object.assign(ch||{},{exp})}
  if(!live(it).length) it.exp=exp;
  return ch}
// проверка записи: партии сходятся с прежними полями
function check(it){const e=[], L=live(it); if(!Array.isArray(it.lots)) return ["нет партий"];
  if(Math.abs(L.reduce((a,l)=>a+num(l.g),0)-num(it.g))>EPS) e.push("сумма партий не равна остатку");
  if(it.lots.some(l=>num(l.g)<0)) e.push("отрицательная партия");
  if(L.length&&(it.exp||null)!==minIso(L.map(l=>l.exp))) e.push("срок не совпадает с ближайшей партией");
  if(new Set(it.lots.map(l=>l.id)).size!==it.lots.length) e.push("повтор ID партии");
  return e}
// резерв под план: need {pid:g} — сколько нужно по меню на ближайшие дни
function reserve(have,need){const res=Math.min(Math.max(0,num(have)),Math.max(0,num(need))); return {have:r1(num(have)),res:r1(res),free:r1(Math.max(0,num(have)-res)),short:r1(Math.max(0,num(need)-num(have)))}}
// сумма движений журнала по продукту (для проверок)
const logSum=(log,pid)=>r1((log||[]).filter(e=>e&&e.pid===pid).reduce((a,e)=>a+num(e.d),0));

/* ---------- Архив журнала: все записи навсегда, по месяцам ----------
   Запись хранится компактно: [id,t,pid,d,why,k,lots,rev,x], x — прочие поля (op, rd). Объединение — по ID записи;
   если запись с тем же ID разная (склейка «Правка»), остаётся более поздняя по времени. Архив никогда не уменьшается. */
function strHash(t){let h=0; for(let i=0;i<t.length;i++) h=(h*31+t.charCodeAt(i))|0; return (h>>>0).toString(36)}
// записи без ID (из прежних версий): постоянный ID по содержанию; одинаковые записи различаются номером
function ensureIds(log){const seen={}; let ch=0; (log||[]).forEach(e=>{if(!e||e.id) return; const b="o"+strHash([e.t,e.pid,e.d,e.why].join("|")), n=seen[b]=(seen[b]||0)+1; e.id=n>1?b+"_"+n:b; ch++}); return ch}
const monthOf=t=>{const d=new Date(num(t)); return d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0")};
const BASE=["id","t","pid","d","why","k","lots","rev"];
function pack(e){const x={}; Object.keys(e).forEach(k=>{if(!BASE.includes(k)) x[k]=e[k]}); return [e.id,num(e.t),e.pid,num(e.d),e.why||"",e.k||"",e.lots||0,e.rev||0].concat(Object.keys(x).length?[x]:[])}
function unpack(a){const e={id:a[0],t:a[1],pid:a[2],d:a[3],why:a[4]}; if(a[5]) e.k=a[5]; if(a[6]) e.lots=a[6]; if(a[7]) e.rev=a[7]; if(a[8]) Object.assign(e,a[8]); return e}
// объединить два списка записей одного месяца; возвращает новый список, отсортированный по времени
function union(A,B){const m=new Map(); (A||[]).concat(B||[]).forEach(a=>{if(!Array.isArray(a)||!a[0]) return; const o=m.get(a[0]); if(!o||a[1]>o[1]||(a[1]===o[1]&&JSON.stringify(a)>JSON.stringify(o))) m.set(a[0],a)});
  return [...m.values()].sort((x,y)=>x[1]-y[1]||(x[0]<y[0]?-1:x[0]>y[0]?1:0))}
// положить записи журнала в архив аккаунта {месяц:[...]}; возвращает месяцы, в которых что-то изменилось
function arcAdd(acc,log){const ch=new Set(), by={}; (log||[]).forEach(e=>{if(e&&e.id){const m=monthOf(e.t); (by[m]=by[m]||[]).push(pack(e))}});
  Object.keys(by).forEach(m=>{const old=acc[m]||[], nu=union(old,by[m]); if(JSON.stringify(nu)!==JSON.stringify(old)){acc[m]=nu; ch.add(m)}}); return [...ch]}
// все ли записи a есть в b (по ID и не старее)
function covers(b,a){const m=new Map((b||[]).map(x=>[x[0],x])); return (a||[]).every(x=>{const y=m.get(x[0]); return y&&y[1]>=x[1]})}

const STOCK={fefo,sync,init,put,take,takeLot,putBack,reconcile,check,reserve,logSum,live,EPS,ensureIds,monthOf,pack,unpack,union,arcAdd,covers,strHash};
if(typeof module!=="undefined"&&module.exports) module.exports=STOCK; else root.STOCK=STOCK;
})(typeof window!=="undefined"?window:globalThis);
