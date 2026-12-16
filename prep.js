/* RATIO — Meal Prep: чистые функции этапа 4 (без DOM и без хранилища).
   Сроки хранения готовых блюд, раскладка «использовано / из запасов / извне», порция контейнера,
   размещение ещё не приготовленных порций по дням меню (чтобы резерв не считался дважды). */
(function(){
"use strict";
const num=v=>{const x=parseFloat(String(v==null?"":v).replace(",",".")); return isFinite(x)?x:0};
const r1=x=>Math.round(x*10)/10;
// даты YYYY-MM-DD без часового пояса
const isoAdd=(iso,n)=>{const [y,m,d]=iso.split("-").map(Number); const t=new Date(Date.UTC(y,m-1,d+n)); return t.toISOString().slice(0,10)};
const days=(a,b)=>{const p=s=>{const [y,m,d]=s.split("-").map(Number); return Date.UTC(y,m-1,d)}; return Math.round((p(b)-p(a))/864e5)};

/* Сроки — консервативные ориентиры, а не гарантия безопасности. Холодильник не теплее +4 °C, остывшее блюдо — в холодильник
   в течение 2 часов. Правило считается по составу конкретного рецепта: берётся самый короткий срок среди его ингредиентов. */
const FRIDGE_MAX=3, FREEZER=30, THAW=1;
const KEEP_RULES=[
  [/(^|[^а-яё])рис(?![а-яё])|(^|[^а-яё])рисов/, 1, "рис"],
  [/рыб|лосос|тунец|тунц|треск|минтай|форел|скумбр|сельд|кревет|морепрод|кальмар|мид[иы]|сёмг|семг|горбуш|хек|пангасиус|дорад|сибас/, 2, "рыба или морепродукты"],
  [/фарш/, 2, "фарш"],
  [/яйц|яичн|омлет/, 2, "яйца"],
  [/творог|кварк|сливк|сметан|йогурт|молок|кефир|соус/, 2, "молочное или соус"]
];
// names — названия ингредиентов рецепта (по-русски). Возвращает {days, why}
function keepFor(names){let best={days:FRIDGE_MAX,why:"готовое блюдо — не больше "+FRIDGE_MAX+" дней"};
  (names||[]).forEach(n=>{const s=String(n||"").toLowerCase(); KEEP_RULES.forEach(([re,d,why])=>{if(re.test(s)&&d<best.days) best={days:d,why}})});
  return best}

/* Строка ингредиента при приготовлении: использовано в блюде (use), из запасов (stock), извне (ext = use − stock).
   Из запасов — не больше, чем есть (have) и чем использовано. */
function split(use,stock,have){use=Math.max(0,r1(num(use))); have=Math.max(0,num(have));
  let st=stock==null||stock===""?Math.min(use,have):Math.max(0,num(stock)); st=r1(Math.min(st,use,have));
  return {use,stock:st,ext:r1(use-st)}}

/* Контейнер по фактическим ингредиентам. rows: [{pid,use}], n — порций, w — итоговый вес (необязательно).
   items — на одну порцию (тот же формат, что у контейнеров прежних версий), w — вес порции */
function portion(rows,n,w){n=num(n); if(!(n>0)) return null;
  const by={}; (rows||[]).forEach(x=>{if(x&&x.pid&&num(x.use)>0) by[x.pid]=(by[x.pid]||0)+num(x.use)});
  const items=Object.entries(by).map(([pid,g])=>[pid,Math.round(g/n*10)/10]).filter(x=>x[1]>0);
  const W=num(w); return {items,n,w:W>0?Math.round(W/n):null,total:W>0?Math.round(W):null}}

/* Размещение будущих порций по приёмам: batches [{from, fromPos, exp, n}] — с дня from до exp включительно,
   taken {iso:{slot:x}} — уже занятые (настоящими контейнерами), done — съеденные сегодня приёмы.
   Правило то же, что у контейнеров: ближайший срок первым, при избытке — два приёма в день. Возвращает {iso:{slot:1}} */
function alloc(o){const out={}, today=o.today, sl=o.slots||[], H=o.horizon||7, taken=o.taken||{}, done=o.done||[];
  (o.batches||[]).slice().sort((a,b)=>a.exp<b.exp?-1:a.exp>b.exp?1:0).forEach(b=>{let left=Math.floor(num(b.n)+1e-9);
    const k0=Math.max(0,days(today,b.from||today));
    for(let k=k0;k<H&&left>0;k++){const iso=isoAdd(today,k); if(b.exp&&iso>b.exp) break; const o2=out[iso]=out[iso]||{}, t=taken[iso]||{};
      const per=b.exp&&left>days(iso,b.exp)+1?2:1;
      for(let j=0;j<per&&left>0;j++){const key=sl.find((x,i)=>!(k===k0&&i<(b.fromPos||0))&&!o2[x]&&!t[x]&&!(iso===today&&done.includes(x))); if(!key) break; o2[key]=1; left--}}});
  return out}

/* Порции готовки или контейнера по заранее названным приёмам (план недели): cells [{iso,pos}] по порядку, pos — место среди обеда и ужина.
   Возвращает для каждого приёма null (порция есть) или причину: early — раньше готовки, late — позже срока, none — порции кончились */
function assign(o){let left=Math.floor(num(o.n)+1e-9);
  return (o.cells||[]).map(c=>{if(c.iso<o.from||c.iso===o.from&&o.fromPos>0&&c.pos<o.fromPos) return "early"; if(o.exp&&c.iso>o.exp) return "late"; if(left<=0) return "none"; left--; return null})}

const PREP={keepFor,split,portion,alloc,assign,isoAdd,days,FRIDGE_MAX,FREEZER,THAW,KEEP_RULES};
if(typeof module!=="undefined"&&module.exports) module.exports=PREP; else (typeof window!=="undefined"?window:globalThis).PREP=PREP;
})();
