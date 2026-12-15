/* RATIO · единый каталог продуктов: один продукт — один ID.
   Чистые функции без интерфейса и без глобального состояния: всё получают аргументами (s — данные аккаунта, CAT — справочник).
   Здесь: где в данных хранятся ссылки на продукты, поиск продукта с учётом старых ID (s.alias),
   поиск дублей, объединение с полной записью изменений и отмена, нормализация ID при миграции, проверки сохранности.

   Правила:
   — продукт из справочника хранится под ID справочника (c_oats, chicken); свои продукты — под ID вида p…;
   — старые ID ведут на новые через s.alias {старый: новый}; цепочек и циклов нет, каждый новый ID — живой продукт или справочник;
   — автоматически объединяются только полные дубли: один продукт справочника, одно название, те же КБЖУ, штучный вес, упаковка,
     цена, штрихкоды, единица в покупках и срок годности в запасах. Всё остальное — «Возможные дубли», решает пользователь;
   — разные продукты справочника не объединяются никогда. */
(function(root){
"use strict";
const clone=o=>o===undefined?undefined:JSON.parse(JSON.stringify(o));
const num=v=>{const n=+v; return isFinite(n)?n:0};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const isObj=o=>!!o&&typeof o==="object"&&!Array.isArray(o);
const isTok=id=>typeof id==="string"&&/^p[0-9a-z]{6,}$/.test(id); // ID, созданные приложением ("p"+время): уникальные

/* ---------- Справочник ---------- */
function catIndex(CAT){const m=new Map(); (CAT||[]).forEach(c=>c&&c.id&&!m.has(c.id)&&m.set(c.id,c)); return m}
// какой это продукт справочника (или null, если свой)
function ident(p,CI){if(!p) return null; if(p.catId&&CI.has(p.catId)) return p.catId; if(CI.has(p.id)) return p.id; return null}

/* ---------- Где хранятся ссылки на продукты ----------
   Места бывают четырёх видов:
   items — массив позиций {pid,g} или [pid,g]; при объединении одинаковые позиции складываются (если comb);
   list  — массив ID (без повторов);
   val   — одно значение;
   map   — объект с ID в ключах; при совпадении ключей записи сливаются по правилу kind. */
function sites(s){const out=[];
  const items=(p,a,comb)=>{if(Array.isArray(a)) out.push({t:"items",p,comb})};
  const slots=(p,arr)=>Array.isArray(arr)&&arr.forEach((sl,i)=>sl&&Array.isArray(sl.variants)&&sl.variants.forEach((v,j)=>v&&items([...p,i,"variants",j,"items"],v.items,true)));
  const meals=(p,arr)=>Array.isArray(arr)&&arr.forEach((m,j)=>m&&items([...p,j,"items"],m.items,true));
  slots(["slots"],s.slots);
  if(isObj(s.plans)) Object.keys(s.plans).forEach(g=>s.plans[g]&&slots(["plans",g,"slots"],s.plans[g].slots));
  slots(["planUndo"],s.planUndo);
  (Array.isArray(s.dishes)?s.dishes:[]).forEach((d,i)=>d&&items(["dishes",i,"items"],d.items,true));
  if(isObj(s.dayMenus)) Object.keys(s.dayMenus).forEach(iso=>s.dayMenus[iso]&&meals(["dayMenus",iso,"meals"],s.dayMenus[iso].meals));
  if(s.mplan&&Array.isArray(s.mplan.days)) s.mplan.days.forEach((d,i)=>d&&meals(["mplan","days",i,"meals"],d.meals));
  (Array.isArray(s.mtpl)?s.mtpl:[]).forEach((t,k)=>t&&Array.isArray(t.days)&&t.days.forEach((d,i)=>d&&meals(["mtpl",k,"days",i,"meals"],d.meals)));
  if(isObj(s.extras)) Object.keys(s.extras).forEach(iso=>Array.isArray(s.extras[iso])&&s.extras[iso].forEach((x,i)=>{if(!x) return;
    if(x.pid!=null) out.push({t:"val",p:["extras",iso,i,"pid"]}); items(["extras",iso,i,"items"],x.items,true); items(["extras",iso,i,"used"],x.used,false)}));
  const st=s.stock;
  if(isObj(st)){ if(isObj(st.items)) out.push({t:"map",p:["stock","items"],kind:"stock"});
    if(Array.isArray(st.log)) st.log.forEach((l,i)=>l&&l.pid!=null&&out.push({t:"val",p:["stock","log",i,"pid"]}));
    if(isObj(st.used)) Object.keys(st.used).forEach(k=>items(["stock","used",k],st.used[k],false));
    if(Array.isArray(st.excl)) out.push({t:"list",p:["stock","excl"]});
    if(Array.isArray(st.ready)) st.ready.forEach((b,i)=>b&&items(["stock","ready",i,"items"],b.items,true)) }
  const sh=s.shop;
  if(isObj(sh)){ ["have","bought","unit"].forEach(k=>isObj(sh[k])&&out.push({t:"map",p:["shop",k],kind:k}));
    items(["shop","extra"],sh.extra,false);
    if(Array.isArray(sh.sets)) sh.sets.forEach((x,i)=>x&&items(["shop","sets",i,"items"],x.items,true)) }
  if(isObj(s.pantry)) out.push({t:"map",p:["pantry"],kind:"keep"});
  if(isObj(s.rcMap)) Object.keys(s.rcMap).forEach(k=>out.push({t:"val",p:["rcMap",k]}));
  if(Array.isArray(s.noBuy)) out.push({t:"list",p:["noBuy"]});
  if(s.eaten&&isObj(s.eaten.fit)) Object.keys(s.eaten.fit).forEach(k=>isObj(s.eaten.fit[k])&&out.push({t:"map",p:["eaten","fit",k],kind:"keep"}));
  return out}
const itId=it=>Array.isArray(it)?it[0]:it&&it.pid;
function siteIds(s,x){const v=get(s,x.p); if(x.t==="val") return v==null?[]:[v]; if(x.t==="map") return Object.keys(v||{});
  if(x.t==="list") return (v||[]).filter(id=>id!=null); return (v||[]).map(itId).filter(id=>id!=null)}
// все ссылки: [{id, where}]
function refs(s){const out=[]; sites(s).forEach(x=>siteIds(s,x).forEach(id=>out.push({id:String(id),where:x.p.join(".")}))); return out}

/* ---------- Пути в данных; элемент пути {id} — продукт по ID в массиве ---------- */
function step(o,k){if(o==null) return undefined; if(isObj(k)) return Array.isArray(o)?o.find(x=>x&&x.id===k.id):undefined; return o[k]}
function get(s,p){return p.reduce(step,s)}
function has(s,p){const par=get(s,p.slice(0,-1)), k=p[p.length-1]; if(par==null) return false; if(isObj(k)) return Array.isArray(par)&&par.some(x=>x&&x.id===k.id); return Object.prototype.hasOwnProperty.call(par,k)}
// записать значение (undefined — удалить); idx — куда вставить продукт, если его не было
function put(s,p,v,idx){const par=get(s,p.slice(0,-1)), k=p[p.length-1];
  if(isObj(k)){const i=par.findIndex(x=>x&&x.id===k.id);
    if(v===undefined){if(i>=0) par.splice(i,1); return}
    if(i>=0) par[i]=v; else par.splice(idx==null?par.length:Math.min(idx,par.length),0,v); return}
  if(v===undefined) delete par[k]; else par[k]=v}
// изменение с записью «было/стало» для отмены
function setRec(s,p,v,rec,at){const c={p:clone(p)}; if(has(s,p)) c.b=clone(get(s,p));
  const k=p[p.length-1]; if(isObj(k)){const arr=get(s,p.slice(0,-1)), i=arr.findIndex(x=>x&&x.id===k.id); c.i=i>=0?i:at!=null?at:arr.length}
  if(v!==undefined) c.a=clone(v); put(s,p,clone(v),c.i); rec.push(c)}

// переставить ключи объекта в порядке keys (остальные — в конце), не меняя значений
function reorder(o,keys){const all=Object.keys(o), vals=Object.assign({},o); all.forEach(k=>delete o[k]);
  keys.forEach(k=>{if(Object.prototype.hasOwnProperty.call(vals,k)) o[k]=vals[k]}); all.forEach(k=>{if(!Object.prototype.hasOwnProperty.call(o,k)) o[k]=vals[k]})}
/* ---------- Слияние записей ---------- */
const minIso=(a,b)=>!a?b:!b?a:(a<b?a:b);
function mergeStock(k,d){const o=Object.assign({},d,k);
  o.g=Math.round((num(k.g)+num(d.g))*10)/10;
  if(k.added||d.added) o.added=minIso(k.added,d.added);
  if(k.exp||d.exp) o.exp=minIso(k.exp,d.exp); else if("exp" in k||"exp" in d) o.exp=k.exp!==undefined?k.exp:d.exp;
  if(k.min==null&&d.min!=null) o.min=d.min;
  // партии (этап 3): обе записи сохраняют свои партии
  if(Array.isArray(k.lots)||Array.isArray(d.lots)) o.lots=(k.lots||[]).concat(d.lots||[]).map(l=>Object.assign({},l));
  return o}
function mergeEntry(kind,k,d){
  if(kind==="stock") return mergeStock(k||{},d||{});
  if(kind==="have") return Math.round((num(k)+num(d))*10)/10;
  if(kind==="bought") return !!(k||d);
  return k!==undefined?k:d} // unit, pantry, fit: остаётся запись основного продукта
// переименовать ID по карте map {старый: новый}; keep — чьи записи главнее при совпадении
function applyMap(s,map,rec){const ids=Object.keys(map); if(!ids.length) return; const mp=id=>Object.prototype.hasOwnProperty.call(map,id)?map[id]:id;
  sites(s).forEach(x=>{const v=get(s,x.p);
    if(x.t==="val"){if(v==null||mp(v)===v) return;
      // запись журнала запасов помнит исходный продукт (pid0): по ней на этапе партий журнал делится обратно
      if(x.p[0]==="stock"&&x.p[1]==="log"){const e=x.p.slice(0,-1).concat("pid0"); if(!has(s,e)) setRec(s,e,v,rec)}
      setRec(s,x.p,mp(v),rec); return}
    if(x.t==="list"){if(!v.some(id=>mp(id)!==id)) return; const out=[]; v.forEach(id=>{const n=mp(id); if(!out.includes(n)) out.push(n)}); setRec(s,x.p,out,rec); return}
    if(x.t==="map"){const keys=Object.keys(v); if(!keys.some(id=>mp(id)!==id)) return;
      // по одному ключу: отмена не мешает изменениям других продуктов; порядок ключей при отмене возвращается
      rec.push({p:clone(x.p),order:keys.slice()});
      keys.forEach(id=>{const n=mp(id); if(n===id) return; const cur=get(s,x.p);
        setRec(s,[...x.p,n],Object.prototype.hasOwnProperty.call(cur,n)?mergeEntry(x.kind,cur[n],cur[id]):cur[id],rec); setRec(s,[...x.p,id],undefined,rec)});
      const ord=[]; keys.forEach(id=>{const n=mp(id); if(!ord.includes(n)) ord.push(n)}); reorder(get(s,x.p),ord); return}
    // items
    if(!v.some(it=>{const id=itId(it); return id!=null&&mp(id)!==id})) return;
    // без сложения одинаковых позиций — меняем только ID в позиции (отмене не мешают правки других позиций)
    const ids=v.map(it=>{const id=itId(it); return id==null?null:mp(id)+"|"+Array.isArray(it)}).filter(Boolean);
    if(!x.comb||new Set(ids).size===ids.length){v.forEach((it,i)=>{const id=itId(it); if(id!=null&&mp(id)!==id) setRec(s,[...x.p,i,Array.isArray(it)?0:"pid"],mp(id),rec)}); return}
    const out=[]; v.forEach(it=>{const id=itId(it), n=id==null?id:mp(id), arr=Array.isArray(it);
      const nx=arr?[n].concat(it.slice(1)):Object.assign({},it,id==null?{}:{pid:n});
      if(x.comb&&id!=null){const e=out.find(y=>itId(y)===n&&Array.isArray(y)===arr); if(e){if(arr) e[1]=Math.round((num(e[1])+num(nx[1]))*10)/10; else e.g=Math.round((num(e.g)+num(nx.g))*10)/10; return}}
      out.push(nx)});
    setRec(s,x.p,out,rec)})}

/* ---------- Старые ID ---------- */
function aliasOf(s){return isObj(s.alias)?s.alias:{}}
// старый ID → новый; цепочку не допускаем, но на всякий случай идём не больше 8 шагов
function canon(s,id){const A=aliasOf(s); let x=id, n=0; while(Object.prototype.hasOwnProperty.call(A,x)&&n<8){x=A[x]; n++} return x}
function aliasAdd(s,from,to,rec){if(from===to) return; if(!isObj(s.alias)) setRec(s,["alias"],{},rec);
  Object.keys(s.alias).forEach(k=>{if(s.alias[k]===from) setRec(s,["alias",k],to,rec)});
  if(Object.prototype.hasOwnProperty.call(s.alias,to)) setRec(s,["alias",to],undefined,rec);
  setRec(s,["alias",from],to,rec)}
// проверка таблицы: без циклов, цепочек и битых ссылок
function checkAlias(s,CAT){const A=aliasOf(s), CI=catIndex(CAT), own=new Set((s.products||[]).map(p=>p.id)), err=[];
  Object.keys(A).forEach(k=>{const v=A[k];
    if(k===v) err.push("сам на себя: "+k);
    else if(Object.prototype.hasOwnProperty.call(A,v)) err.push("цепочка: "+k+" → "+v+" → "+A[v]);
    else if(!own.has(v)&&!CI.has(v)) err.push("битая ссылка: "+k+" → "+v);
    if(own.has(k)) err.push("старый ID занят живым продуктом: "+k)});
  return err}

/* ---------- Поиск продукта ---------- */
// как раньше: не нашли — undefined
function own(s,id){const L=s.products||[]; const p=L.find(x=>x.id===id); if(p) return p; const c=canon(s,id); return c!==id?L.find(x=>x.id===c):undefined}
function ownOrCat(s,id){const L=s.products||[]; const p=L.find(x=>x.id===id||x.catId===id); if(p) return p; const c=canon(s,id); return c!==id?L.find(x=>x.id===c||x.catId===c):undefined}
// ссылки, которые не находят ни свой продукт, ни справочник
function unresolved(s,CAT){const CI=catIndex(CAT), bad=[];
  refs(s).forEach(r=>{if(r.id.startsWith("ready:")) return; if(own(s,r.id)||ownOrCat(s,r.id)||CI.has(canon(s,r.id))) return; bad.push(r)}); return bad}

/* ---------- Сравнение двух продуктов ---------- */
const normName=t=>String(t||"").toLowerCase().replace(/ё/g,"е").replace(/\([^)]*\)/g," ").replace(/[^a-zа-я0-9%]+/g," ").trim();
const codesOf=p=>[...new Set([p.code,...(Array.isArray(p.codes)?p.codes:[])].filter(Boolean).map(String))];
const near=(a,b,rel,abs)=>Math.abs(num(a)-num(b))<=Math.max(abs,rel*Math.max(Math.abs(num(a)),Math.abs(num(b))));
const perKg=pr=>pr&&num(pr.eur)>0&&num(pr.g)>0?num(pr.eur)/num(pr.g)*1000:0;
const FL={name:"Название",kcal:"Ккал",p:"Белки",f:"Жиры",c:"Углеводы",pieceG:"Вес 1 шт",pieceName:"Как называть штуку",packG:"Вес упаковки",price:"Цена",code:"Штрихкод",exp:"Срок годности дома",min:"Минимум дома",unit:"Единица в покупках",cat:"Категория дома"};
// конфликты полей; block — причина, по которой объединять нельзя совсем
function compare(s,a,b,CAT){const CI=catIndex(CAT), ia=ident(a,CI), ib=ident(b,CI), out=[], add=(f,va,vb)=>out.push({f,label:FL[f]||f,a:va,b:vb});
  const block=ia&&ib&&ia!==ib?"Это разные продукты справочника":null;
  if(normName(a.name)!==normName(b.name)) add("name",a.name,b.name);
  ["kcal","p","f","c"].forEach(f=>{if(!near(a[f],b[f],0.02,0.3)) add(f,a[f],b[f])});
  ["pieceG","packG"].forEach(f=>{if(num(a[f])>0&&num(b[f])>0&&!near(a[f],b[f],0,0.01)) add(f,a[f],b[f])});
  if(a.pieceName&&b.pieceName&&a.pieceName!==b.pieceName) add("pieceName",a.pieceName,b.pieceName);
  const pa=perKg(a.price), pb=perKg(b.price); if(pa&&pb&&!near(pa,pb,0.01,0.01)) add("price",a.price,b.price);
  const ca=codesOf(a), cb=codesOf(b); if(ca.length&&cb.length&&!same(ca.slice().sort(),cb.slice().sort())) add("code",ca.join(", "),cb.join(", "));
  const st=(s.stock&&s.stock.items)||{}, sa=st[a.id], sb=st[b.id];
  if(sa&&sb){ if((sa.exp||null)!==(sb.exp||null)) add("exp",sa.exp||"не указан",sb.exp||"не указан");
    if(sa.min!=null&&sb.min!=null&&num(sa.min)!==num(sb.min)) add("min",sa.min,sb.min);
    if(sa.cat&&sb.cat&&sa.cat!==sb.cat) add("cat",sa.cat,sb.cat) }
  const un=(s.shop&&s.shop.unit)||{}; if(un[a.id]&&un[b.id]&&un[a.id]!==un[b.id]) add("unit",un[a.id],un[b.id]);
  return {block,conflicts:out,identA:ia,identB:ib}}

/* ---------- Возможные дубли ---------- */
// пары {a,b,why,kind,safe,block,conflicts}; kind: same — один продукт справочника, code — штрихкод, name — название, link — свой продукт похож на продукт справочника
function findDups(s,CAT){const CI=catIndex(CAT), L=s.products||[], out=[], nd=new Set((s.prodNotDup||[]).map(x=>[].concat(x).sort().join("|")));
  const skip=(a,b)=>nd.has([a,b].sort().join("|"));
  for(let i=0;i<L.length;i++) for(let j=i+1;j<L.length;j++){const a=L[i], b=L[j]; if(!a||!b||skip(a.id,b.id)) continue;
    const ia=ident(a,CI), ib=ident(b,CI), why=[];
    if(ia&&ia===ib) why.push("same");
    const ca=codesOf(a), cb=codesOf(b); if(ca.some(c=>cb.includes(c))) why.push("code");
    if(normName(a.name)&&normName(a.name)===normName(b.name)) why.push("name");
    if(!why.length) continue; const c=compare(s,a,b,CAT);
    out.push({a:a.id,b:b.id,kind:why[0],why,block:c.block,conflicts:c.conflicts,safe:why[0]==="same"&&!c.block&&!c.conflicts.length})}
  // свой продукт без справочника с тем же названием и КБЖУ, что у продукта справочника, которого у пользователя нет
  L.forEach(p=>{if(!p||ident(p,CI)) return; const n=normName(p.name); if(n.length<3) return;
    CI.forEach(c=>{if(skip(p.id,c.id)||L.some(q=>q&&ident(q,CI)===c.id)) return;
      if(normName(c.name)!==n&&normName(c.de||"")!==n) return;
      if(!["kcal","p","f","c"].every(f=>near(p[f],c[f],0.1,1))) return;
      const cf=["kcal","p","f","c"].filter(f=>!near(p[f],c[f],0.02,0.3)).map(f=>({f,label:FL[f],a:p[f],b:c[f]}));
      out.push({a:c.id,b:p.id,kind:"link",why:["link"],block:null,conflicts:cf,safe:false,cat:true})})});
  return out}

/* ---------- Объединение ----------
   keepId — какой ID остаётся (ID справочника главнее своего), dropId уходит; opt.main — чьи значения полей главные (по умолчанию keepId).
   Чего у главного нет — берётся у второго. Второй продукт целиком и обе записи в запасах (как были до объединения) сохраняются в merged у результата,
   чтобы ничего не потерялось. Все ссылки dropId → keepId, старый ID — в s.alias. Возвращает запись для отмены {changes,…}. */
function merge(s,keepId,dropId,CAT,opt){opt=opt||{}; const CI=catIndex(CAT), L=s.products, rec=[], t=opt.t||Date.now();
  const D=L.find(p=>p.id===dropId); if(!D) throw new Error("нет продукта "+dropId);
  const K=L.find(p=>p.id===keepId), link=!K;
  if(link&&!CI.has(keepId)) throw new Error("нет продукта "+keepId);
  const cmp=K?compare(s,K,D,CAT):{block:ident(D,CI)&&ident(D,CI)!==keepId?"Это разные продукты справочника":null,conflicts:[]};
  if(cmp.block) throw new Error(cmp.block);
  const st=(s.stock&&s.stock.items)||{}, dropIdx=L.indexOf(D);
  let N;
  if(link) N=Object.assign({},D,{id:keepId,catId:keepId});
  else{const M=opt.main===dropId?D:K, O=M===K?D:K;
    N=Object.assign({},O,M,{id:keepId});
    const cs=[...new Set([...codesOf(M),...codesOf(O)])]; delete N.codes; if(cs.length){N.code=M.code||cs[0]; if(cs.length>1) N.codes=cs}
    if(perKg(O.price)&&(!perKg(M.price)||num(O.price.t)>num(M.price.t))) N.price=clone(O.price);
    const I=ident(K,CI)||ident(D,CI); if(I&&!N.catId&&I!==keepId) N.catId=I;
    N.merged=[...(Array.isArray(K.merged)?clone(K.merged):[]),...(Array.isArray(D.merged)?clone(D.merged):[]),
      Object.assign(clone(O),{merged:undefined,at:t},st[K.id]||st[D.id]?{stock:clone(Object.assign({},st[K.id]?{[K.id]:st[K.id]}:{},st[D.id]?{[D.id]:st[D.id]}:{}))}:{})];
    N.merged=clone(N.merged)} // clone убирает merged:undefined
  if(link){setRec(s,["products",{id:dropId}],undefined,rec); setRec(s,["products",{id:keepId}],N,rec,dropIdx)}
  else{setRec(s,["products",{id:keepId}],N,rec); setRec(s,["products",{id:dropId}],undefined,rec)}
  applyMap(s,{[dropId]:keepId},rec);
  aliasAdd(s,dropId,keepId,rec);
  return {t,keep:keepId,drop:dropId,names:[K?K.name:N.name,D.name],link,conflicts:cmp.conflicts,changes:rec}}
// какой ID оставить у пары: ID справочника, иначе первый
function keepOf(s,a,b,CAT){const CI=catIndex(CAT); if(CI.has(a)&&!CI.has(b)) return [a,b]; if(CI.has(b)&&!CI.has(a)) return [b,a]; return [a,b]}
// отмена: только если всё, что поменяло объединение, с тех пор не менялось
function undoCheck(s,u){const bad=[]; (u.changes||[]).forEach(c=>{if(c.order) return; const now=has(s,c.p)?get(s,c.p):undefined; if(!same(now,c.a)) bad.push(c.p.map(x=>isObj(x)?x.id:x).join("."))}); return bad}
function undo(s,u){const bad=undoCheck(s,u); if(bad.length) return {ok:false,bad};
  for(let i=u.changes.length-1;i>=0;i--){const c=u.changes[i]; if(c.order){const o=get(s,c.p); if(o) reorder(o,c.order); continue} put(s,c.p,"b" in c?clone(c.b):undefined,c.i)}
  return {ok:true}}

/* ---------- Нормализация при миграции ----------
   1) полные дубли одного продукта справочника объединяются (основной — тот, что уже под ID справочника, иначе первый);
   2) свой продукт со ссылкой на справочник получает ID справочника, если этот ID свободен.
   Ничего неоднозначного не трогает. Возвращает отчёт. */
function canonicalize(s,CAT,opt){opt=opt||{}; const CI=catIndex(CAT), rep={merged:[],renamed:[]}, rec=[];
  if(!Array.isArray(s.products)) return rep;
  for(let guard=0;guard<500;guard++){let did=false;
    // сначала переименования (их отменять не нужно), потом объединения — так у каждого объединения своя чистая запись отмены
    const p=s.products.find(p=>{const I=ident(p,CI); return I&&p.id!==I&&!CI.has(p.id)&&!s.products.some(q=>q.id===I)&&!s.products.some(q=>q!==p&&ident(q,CI)===I)});
    if(p){const I=ident(p,CI), from=p.id, idx=s.products.indexOf(p), N=Object.assign({},p,{id:I,catId:I});
      setRec(s,["products",{id:from}],undefined,rec); setRec(s,["products",{id:I}],N,rec,idx);
      applyMap(s,{[from]:I},rec); aliasAdd(s,from,I,rec); rep.renamed.push({from,to:I,name:p.name}); continue}
    const d=findDups(s,CAT).find(x=>x.safe);
    if(d){const A=s.products.find(p=>p.id===d.a), B=s.products.find(p=>p.id===d.b), I=ident(A,CI);
      const keep=B.id===I?B:A.id===I?A:A, drop=keep===A?B:A;
      const r=merge(s,keep.id,drop.id,CAT,{t:opt.t}); rep.merged.push({keep:keep.id,drop:drop.id,name:keep.name,undo:r}); rec.push(...r.changes); did=true}
    if(!did) break}
  rep.changes=rec; return rep}

/* ---------- Проверки сохранности ---------- */
// по каждому продукту (через карту старых ID): сколько дома, сроки, записи журнала (число и сумма), минимум
function stockFacts(s,map){map=map||(id=>id); const st=s.stock||{}, it=st.items||{}, out={};
  const o=id=>out[id]=out[id]||{g:0,exp:[],added:"",log:0,logSum:0};
  Object.keys(it).forEach(id=>{const x=o(map(id)); x.g=Math.round((x.g+num(it[id].g))*10)/10; if(it[id].exp) x.exp.push(it[id].exp); if(it[id].added) x.added=minIso(x.added,it[id].added)});
  (st.log||[]).forEach(l=>{if(!l) return; const x=o(map(String(l.pid))); x.log++; x.logSum=Math.round((x.logSum+num(l.d))*10)/10});
  Object.values(out).forEach(x=>{x.exp=[...new Set(x.exp)].sort()});
  return out}
// КБЖУ каждого набора позиций (варианты рациона, свои блюда, меню, планы)
function itemFacts(s,CAT){const CI=catIndex(CAT), out={};
  sites(s).filter(x=>x.t==="items").forEach(x=>{const v=get(s,x.p)||[]; let k=0,p=0;
    v.forEach(it=>{const id=itId(it); if(id==null||String(id).startsWith("ready:")) return; const g=num(Array.isArray(it)?it[1]:it.g);
      const pr=own(s,id)||ownOrCat(s,id)||CI.get(canon(s,id)); if(pr){k+=num(pr.kcal)*g/100; p+=num(pr.p)*g/100}});
    out[x.p.join(".")]=[Math.round(k*10)/10,Math.round(p*10)/10]});
  return out}
// любые упоминания ID в данных (значения и ключи), кроме служебных мест; для проверки, что старые ID не остались
function findIds(s,ids,skip){skip=skip||["alias","merged","prodUndo","prodMig","prodNotDup","pid0"]; const set=new Set(ids), out=[];
  (function walk(o,p){if(o==null||typeof o!=="object") return; Object.keys(o).forEach(k=>{if(skip.includes(k)) return; const v=o[k], q=p.concat(k);
    if(!Array.isArray(o)&&set.has(k)) out.push(q.join("."));
    if(typeof v==="string"&&set.has(v)) out.push(q.join(".")); else walk(v,q)})})(s,[]);
  return out}

const PRODUCTS={isTok,catIndex,ident,sites,refs,get,canon,aliasAdd,checkAlias,own,ownOrCat,unresolved,normName,codesOf,
  compare,findDups,merge,keepOf,undo,undoCheck,canonicalize,applyMap,stockFacts,itemFacts,findIds,FL};
if(typeof module!=="undefined"&&module.exports) module.exports=PRODUCTS; else root.PRODUCTS=PRODUCTS;
})(typeof window!=="undefined"?window:globalThis);
