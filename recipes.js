/* RATIO · единые рецепты: одна модель и один поиск для блюд базы, старых встроенных рецептов и своих блюд.
   Чистые функции: всё получают аргументами (base — общая база блюд приложения, s — данные аккаунта).
   Правила:
   — ID рецептов не меняются: база — как в menu.js и index.html (z1, pm1, b_oats), свои — "my:"+id блюда;
   — рецепты базы только читаются; своя версия — отдельное своё блюдо со ссылкой на исходное (s.recMeta[id].base);
   — новые сведения о своих рецептах (исходное блюдо, вес готовой порции, число порций) лежат в s.recMeta {id блюда: {...}},
     а не в самих блюдах: прежняя версия приложения при правке блюда собирает его заново и чужих полей не сохранила бы;
   — дубли рецептов только находятся и показываются, ничего не скрывается и не удаляется. */
(function(root){
"use strict";
const num=v=>{const n=+v; return isFinite(n)?n:0};
const isObj=o=>!!o&&typeof o==="object"&&!Array.isArray(o);
const OWN="my:";
const metaOf=(s,id)=>isObj(s.recMeta)&&isObj(s.recMeta[id])?s.recMeta[id]:{};

/* ---------- Модель ---------- */
// рецепт базы (как в DISHDB): {id,m,name,t,bulk,items:[[pid,g]],tip,prep,old}
// (у рецептов библиотеки library.js — ещё cat, steps, extra, photo и lib:true; у остальных раздел и фото добавляет приложение)
function fromBase(d){return {id:d.id,src:d.lib?"lib":d.old?"legacy":"base",name:d.name,m:d.m,t:num(d.t)||20,items:d.items.map(([id,g])=>[id,num(g)]),
  serv:1,cookedG:d.prep&&num(d.prep.portion)>0?num(d.prep.portion):null,tip:d.tip||"",steps:Array.isArray(d.steps)?d.steps:null,base:null,bulk:d.bulk||0,prep:d.prep||null,
  cat:d.cat||null,extra:d.extra||(d.prep&&d.prep.spices)||[],photo:d.photo||null}}
// своё блюдо (как в s.dishes): {id,name,items:[{pid,g}],steps,m,t}
function fromOwn(s,ds){const mt=metaOf(s,ds.id);
  return {id:OWN+ds.id,dish:ds.id,src:"own",name:ds.name,m:ds.m||"any",t:num(ds.t)||20,items:(ds.items||[]).map(it=>[it.pid,num(it.g)]),
    serv:num(mt.serv)>0?num(mt.serv):1,cookedG:num(mt.cookedG)>0?num(mt.cookedG):null,tip:"",steps:ds.steps||"",base:mt.base||null,bulk:0,prep:null,cat:mt.cat||null,extra:[],photo:null}}
// запись library.js → запись базы (как в DISHDB)
function libDish(d,photo){return {id:d.id,m:d.m,name:d.name,t:d.t,bulk:d.bulk||0,items:d.it,tip:"",prep:null,lib:true,cat:d.cat,extra:d.extra||[],steps:d.steps,photo:photo||null}}
function list(base,s){return base.map(fromBase).concat((s.dishes||[]).map(ds=>fromOwn(s,ds)))}
// поиск по любому виду ссылки: id базы, my:id, d:id и r:id (план из запасов), rd:id (контейнер), hs:… (блюдо из запасов, собирается на лету)
function find(base,s,id){if(id==null) return null; id=String(id);
  if(id.startsWith("r:")) id=id.slice(2); else if(id.startsWith("d:")) id=OWN+id.slice(2);
  if(id.startsWith(OWN)){const ds=(s.dishes||[]).find(x=>x.id===id.slice(OWN.length)); return ds?fromOwn(s,ds):null}
  if(id.startsWith("rd:")){const b=((s.stock&&s.stock.ready)||[]).find(x=>x.id===id.slice(3)); return b?{id,src:"ready",name:b.name,items:b.items}:null}
  if(id.startsWith("hs:")) return {id,src:"home",dynamic:true};
  const d=base.find(x=>x.id===id); return d?fromBase(d):null}
// КБЖУ всего рецепта по продуктам (prod(id) → продукт с kcal,p,f,c на 100 г)
function macros(rec,prod){return rec.items.reduce((a,[id,g])=>{const p=prod(id); if(!p) return a; const k=num(g)/100; return [a[0]+num(p.kcal)*k,a[1]+num(p.p)*k,a[2]+num(p.f)*k,a[3]+num(p.c)*k]},[0,0,0,0])}
const r1=v=>Math.round(v*10)/10;
// КБЖУ каждого рецепта: {id: [ккал,б,ж,у]}
function facts(base,s,prod){const out={}; list(base,s).forEach(r=>{out[r.id]=macros(r,prod).map(r1)}); return out}

/* ---------- Где хранятся ссылки на рецепты ---------- */
function refs(s){const out=[], add=(id,where)=>{if(id!=null&&id!=="") out.push({id:String(id),where})};
  const slots=(p,arr)=>Array.isArray(arr)&&arr.forEach((sl,i)=>sl&&Array.isArray(sl.variants)&&sl.variants.forEach((v,j)=>{if(!v) return;
    if(v.recipe) add(v.recipe,`${p}.${i}.variants.${j}.recipe`); if(v.dish) add(OWN+v.dish,`${p}.${i}.variants.${j}.dish`)}));
  slots("slots",s.slots); if(isObj(s.plans)) Object.keys(s.plans).forEach(g=>s.plans[g]&&slots(`plans.${g}.slots`,s.plans[g].slots)); slots("planUndo",s.planUndo);
  if(isObj(s.dayMenus)) Object.keys(s.dayMenus).forEach(iso=>{const dm=s.dayMenus[iso]; dm&&Array.isArray(dm.meals)&&dm.meals.forEach((m,j)=>m&&add(m.dish,`dayMenus.${iso}.meals.${j}.dish`))});
  const meals=(p,days)=>Array.isArray(days)&&days.forEach((d,i)=>d&&Array.isArray(d.meals)&&d.meals.forEach((m,j)=>{if(m&&m.cid&&!String(m.cid).startsWith("v:")) add(m.cid,`${p}.${i}.meals.${j}.cid`)}));
  if(s.mplan) meals("mplan.days",s.mplan.days); (Array.isArray(s.mtpl)?s.mtpl:[]).forEach((t,k)=>t&&meals(`mtpl.${k}.days`,t.days));
  ((s.stock&&s.stock.ready)||[]).forEach((b,i)=>b&&b.dish&&add(b.dish,`stock.ready.${i}.dish`));
  (Array.isArray(s.favRec)?s.favRec:[]).forEach((id,i)=>add(id,`favRec.${i}`));
  (Array.isArray(s.dislike)?s.dislike:[]).forEach((id,i)=>add(id,`dislike.${i}`));
  if(isObj(s.recMeta)) Object.keys(s.recMeta).forEach(k=>{const b=metaOf(s,k).base; if(b) add(b,`recMeta.${k}.base`)});
  return out}
// ссылки, которые не находят рецепт (блюда из запасов hs: собираются на лету — их не проверяем)
function unresolved(base,s){return refs(s).filter(r=>{const x=find(base,s,r.id); return !x})}
// ингредиенты рецептов, которые не находят продукт
function missingProducts(base,s,prod){const out=[]; list(base,s).forEach(r=>r.items.forEach(([id])=>{if(!prod(id)) out.push({recipe:r.id,product:id})})); return out}

/* ---------- Своя версия блюда из базы ---------- */
// новое своё блюдо в прежнем формате s.dishes и сведения для s.recMeta; исходный рецепт не меняется
function makeVersion(rec,newId,ownPid,steps){
  const dish={id:newId,name:"Моё: "+rec.name,items:rec.items.map(([id,g])=>({pid:ownPid(id),g:num(g)})),steps:steps||"",m:rec.m==="d"?"l":(["b","l","s","any"].includes(rec.m)?rec.m:"any"),t:num(rec.t)||20};
  const meta={base:rec.id}; if(rec.cookedG) meta.cookedG=rec.cookedG;
  return {dish,meta}}
function versionsOf(s,baseId){return (s.dishes||[]).filter(ds=>metaOf(s,ds.id).base===baseId)}

/* ---------- Каталог: метки и фильтры ---------- */
// метки считаются из состава и КБЖУ, руками не проставляются. o: {prod, ident(id) → ID справочника, meat:[…], fish:[…], known(id)}
const TAGS=[["fast","До 20 минут"],["protein","Много белка"],["light","До 450 ккал"],["nomeat","Без мяса и рыбы"],["batch","Готовится впрок"]];
function tagsOf(rec,o){const m=macros(rec,o.prod), ids=rec.items.map(([id])=>o.ident(id)), out=[];
  if(rec.t<=20) out.push("fast");
  if(m[1]>=25&&m[0]>0&&m[1]*4/m[0]>=0.3) out.push("protein");
  if(m[0]>0&&m[0]<=450) out.push("light");
  // состав неизвестен хотя бы частично — метку «без мяса» не ставим
  if(ids.length&&ids.every(id=>o.known(id)&&!o.meat.includes(id)&&!o.fish.includes(id))) out.push("nomeat");
  if(rec.bulk>0||rec.prep) out.push("batch");
  return out}
// отбор по каталогу. rows: [{rec, mac:[к,б,ж,у], tags, text (для поиска, строчными), home (хватает дома), miss (скольких продуктов не хватает; null — неизвестно), fav}]; порядок сохраняется
// q: {q, cat, m (b|m|s), tags:[…] — нужны все, maxT, minP, maxK, maxF, maxC, home, missMax, prep, fav, own}
function filter(rows,q){q=q||{}; const W=String(q.q||"").toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter(x=>{const c=x.rec;
    if(W.length&&!W.every(w=>x.text.includes(w))) return false;
    if(q.cat&&c.cat!==q.cat) return false;
    if(q.m&&c.m!=="any"&&!(q.m==="m"?(c.m==="l"||c.m==="d"):c.m===q.m)) return false;
    if(q.tags&&!q.tags.every(t=>x.tags.includes(t))) return false;
    if(num(q.maxT)>0&&c.t>num(q.maxT)) return false;
    if(num(q.minP)>0&&x.mac[1]<num(q.minP)) return false;
    if(num(q.maxK)>0&&x.mac[0]>num(q.maxK)) return false;
    if(num(q.maxF)>0&&x.mac[2]>num(q.maxF)) return false;
    if(num(q.maxC)>0&&x.mac[3]>num(q.maxC)) return false;
    if(q.missMax!=null&&(x.miss==null||x.miss>q.missMax)) return false;
    if(q.prep&&!c.prep) return false;
    return !(q.home&&!x.home||q.fav&&!x.fav||q.own&&c.src!=="own")})}

/* ---------- Дубли (только отчёт) ---------- */
// одинаковый состав: те же продукты (ident(id) — к одному виду, например ID справочника), граммы ±10%
function sameItems(a,b,ident){if(a.length!==b.length) return false; const m=new Map(); a.forEach(([id,g])=>{const k=ident(id); m.set(k,(m.get(k)||0)+num(g))});
  const n=new Map(); b.forEach(([id,g])=>{const k=ident(id); n.set(k,(n.get(k)||0)+num(g))});
  if(m.size!==n.size) return false; for(const [k,g] of m){const h=n.get(k); if(h==null||Math.abs(h-g)>0.1*Math.max(g,h)) return false} return true}
// пары рецептов с одинаковым составом: {a,b,kind: legacy — старый встроенный и база, own — своё блюдо и база, base — два рецепта базы}
function dupReport(base,s,ident){const L=list(base,s), out=[];
  for(let i=0;i<L.length;i++) for(let j=i+1;j<L.length;j++){const a=L[i], b=L[j]; if(a.base===b.id||b.base===a.id) continue;
    if(sameItems(a.items,b.items,ident)) out.push({a:a.id,b:b.id,names:[a.name,b.name],kind:a.src==="own"||b.src==="own"?"own":a.src==="legacy"||b.src==="legacy"?"legacy":"base"})}
  return out}

const RCP={OWN,TAGS,libDish,tagsOf,filter,fromBase,fromOwn,list,find,macros,facts,refs,unresolved,missingProducts,makeVersion,versionsOf,sameItems,dupReport,metaOf};
if(typeof module!=="undefined"&&module.exports) module.exports=RCP; else root.RCP=RCP; // имя RCP: RECIPES в index.html — старые встроенные рецепты
})(typeof window!=="undefined"?window:globalThis);
