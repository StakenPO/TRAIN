// Подбор меню на 2000 случайных дней: node test/plan.test.js
const fs=require("fs"), path=require("path");
const MENU=require("../menu.js");
const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
const CATALOG=new Function("window",html.slice(html.indexOf("const CATALOG=["),html.indexOf("/* ---------- Идеи блюд"))+";return CATALOG")({});
const byId=new Map(CATALOG.map(c=>[c.id,c])); MENU.ING.forEach(c=>{if(!byId.has(c.id)) byId.set(c.id,c)});
const ing=id=>byId.get(id), price=id=>(byId.get(id)||{}).eur||MENU.PRICE[id]||0;
const dishes=MENU.DISHES.map(d=>({id:d.id,m:d.m,name:d.name,t:d.t,bulk:d.bulk,items:d.it}));

let seed=12345; const rnd=()=>{seed=(seed+0x6D2B79F5)|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296}; // mulberry32
const pick=a=>a[Math.floor(rnd()*a.length)];
const SLOTSETS=[
  [["breakfast",0.25],["lunch",0.32],["snack",0.15],["dinner",0.28]],
  [["breakfast",0.3],["lunch",0.38],["dinner",0.32]],
  [["breakfast",0.22],["lunch",0.28],["snack",0.13],["dinner",0.25],["late",0.12]]];

const N=2000; let ok=0, kcalOk=0, protOk=0, worstK=0, worstP=0, relaxedDays=0, sumCost=0, t0=Date.now(); const fails=[];
const recentPool=dishes.map(d=>d.id);
for(let i=0;i<N;i++){
  const kcal=Math.round(1700+rnd()*1400), p=Math.round(kcal*(0.2+rnd()*0.12)/4), f=Math.round(kcal*0.25/9);
  const slots=pick(SLOTSETS).map(([key,share])=>({key,share}));
  const recent=Array.from({length:Math.floor(rnd()*10)},()=>pick(recentPool));
  const dislike=Array.from({length:Math.floor(rnd()*6)},()=>pick(recentPool));
  const opt={slots,T:{kcal,p,f},dishes,ing,price,time:pick(["fast","mid","any"]),budget:pick(["cheap","mid","any"]),weekend:rnd()<0.28,
    recent,dislike,noBuy:rnd()<0.5?["c_eggwhite"]:[],rnd};
  const r=MENU.planDay(opt);
  if(!r){fails.push(`день ${i}: меню не собрано`); continue}
  const dk=Math.abs(r.tot[0]-kcal), dp=p-r.tot[1];
  if(dk<=50) kcalOk++; if(dp<=0) protOk++; if(r.ok) ok++; else if(fails.length<12) fails.push(`день ${i}: ${kcal} ккал/${p} г белка → ${Math.round(r.tot[0])}/${Math.round(r.tot[1])}: ${r.meals.map(m=>m.dish.id).join(",")}`);
  worstK=Math.max(worstK,dk); worstP=Math.max(worstP,dp); sumCost+=r.cost; if(Object.keys(r.relaxed).length) relaxedDays++;
  // правила, которые не должны нарушаться никогда
  const ids=r.meals.map(m=>m.dish.id);
  if(new Set(ids).size!==ids.length) fails.push(`день ${i}: блюдо повторяется в один день`);
  if(r.meals.some(m=>dislike.includes(m.dish.id))) fails.push(`день ${i}: блюдо из «Не нравится»`);
  if(r.meals.some(m=>recent.includes(m.dish.id))) fails.push(`день ${i}: повтор из последних 3 дней`);
  if(opt.noBuy.length&&r.meals.some(m=>m.items.some(([id])=>opt.noBuy.includes(id)))) fails.push(`день ${i}: продукт из «Не покупаю»`);
  if(r.meals.length!==slots.length) fails.push(`день ${i}: не все приёмы`);
  r.meals.forEach((m,mi)=>{const share=m.mac[0]/(kcal*slots[mi].share); if(share<0.5||share>1.7) fails.push(`день ${i}: ${m.dish.id} — ${Math.round(share*100)}% от доли приёма`);
    m.items.forEach(([id,g])=>{const b=(m.dish.items.find(z=>z[0]===id)||[0,g])[1]; if(g/b>2.7) fails.push(`день ${i}: ${id} ×${(g/b).toFixed(1)} от рецепта`)})});
}
const pct=x=>(x/N*100).toFixed(1)+"%";
console.log(`Дней: ${N}, за ${Date.now()-t0} мс. Норма выполнена: ${pct(ok)} (калории ±50: ${pct(kcalOk)}, белок ≥ нормы: ${pct(protOk)}).`);
console.log(`Худшее отклонение: ${Math.round(worstK)} ккал, нехватка белка до ${Math.round(Math.max(0,worstP))} г. Фильтр ослаблен в ${pct(relaxedDays)} дней. Средняя цена дня ${(sumCost/N).toFixed(2)} €.`);
const hard=fails.filter(x=>!/→/.test(x));
fails.slice(0,12).forEach(x=>console.log("  "+x));
const pass=hard.length===0&&ok/N>=0.99;
console.log(pass?"OK":"ОШИБКА");
process.exit(pass?0:1);
