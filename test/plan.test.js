// Подбор меню на 2000 случайных дней: node test/plan.test.js
// Проверяет не только «попали в норму», но и что порции реальные: каждый ингредиент в пределах своей роли
// (белковая часть и гарнир ×0,5–2,2, овощи до ×1,8, масло/сыр/соусы до ×1,3, лук и приправы до ×1,3 от рецепта)
// и не больше разумной порции. Если норму без раздувания не собрать, приём должен быть помечен как неподходящий.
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
// Потолки, как в приложении (index.html: MAXG и DAYMAXG) — второй прогон проверяет совместную работу
const APP_MAX={chicken:260,c_turkey:260,c_beef5:260,c_beefstrips:260,c_porkfilet:260,egg:180,c_quark:300,c_skyr:300,rice:130,penne:130,c_oats:100,oil:15,bread:110};
const APP_DAY={egg:240,c_quark:500,c_skyr:500,c_oats:120,oil:30,bread:230};
// шаг округления: штуки (яйцо 60 г) и ложки могут чуть перешагнуть потолок, но не больше одного шага
const stepOf=id=>{const u=MENU.UNITS[id]; return u&&u.pc?u.pc*u.step:u&&u.sp?u.sp[0]:5};

function run(N,appCaps,label,need){
  let ok=0, kcalOk=0, protOk=0, worstK=0, worstP=0, relaxedDays=0, sumCost=0, unfitDays=0, silentMiss=0; const t0=Date.now(); const fails=[], hard=[], roleMax={};
  const recentPool=dishes.map(d=>d.id);
  for(let i=0;i<N;i++){
    const kcal=Math.round(1700+rnd()*1400), p=Math.round(kcal*(0.2+rnd()*0.12)/4), f=Math.round(kcal*0.25/9);
    const slots=pick(SLOTSETS).map(([key,share])=>({key,share}));
    const recent=Array.from({length:Math.floor(rnd()*10)},()=>pick(recentPool));
    const dislike=Array.from({length:Math.floor(rnd()*6)},()=>pick(recentPool));
    const opt={slots,T:{kcal,p,f},dishes,ing,price,time:pick(["fast","mid","any"]),budget:pick(["cheap","mid","any"]),weekend:rnd()<0.28,
      recent,dislike,noBuy:rnd()<0.5?["c_eggwhite"]:[],rnd};
    if(appCaps){opt.maxG=id=>APP_MAX[id]||Infinity; opt.dayMaxG=id=>APP_DAY[id]||Infinity; opt.uniqMain=true}
    const r=MENU.planDay(opt);
    if(!r){hard.push(`день ${i}: меню не собрано`); continue}
    const dk=Math.abs(r.tot[0]-kcal), dp=p-r.tot[1];
    if(dk<=50) kcalOk++; if(dp<=0) protOk++; if(r.ok) ok++; else if(fails.length<8) fails.push(`день ${i}: ${kcal} ккал/${p} г белка → ${Math.round(r.tot[0])}/${Math.round(r.tot[1])}: ${r.meals.map(m=>m.dish.id).join(",")}${r.unfit.length?" · не подходит: "+r.unfit.map(u=>u.dish+" ("+u.why+")").join(", "):""}`);
    worstK=Math.max(worstK,dk); worstP=Math.max(worstP,dp); sumCost+=r.cost; if(Object.keys(r.relaxed).length) relaxedDays++;
    if(r.unfit.length) unfitDays++;
    // сильный промах без объяснения недопустим: либо норма, либо блюдо помечено как неподходящее
    if((dk>120||dp>12)&&!r.unfit.length) silentMiss++;
    // правила, которые не должны нарушаться никогда
    const ids=r.meals.map(m=>m.dish.id);
    if(new Set(ids).size!==ids.length) hard.push(`день ${i}: блюдо повторяется в один день`);
    if(r.meals.some(m=>dislike.includes(m.dish.id))) hard.push(`день ${i}: блюдо из «Не нравится»`);
    if(r.meals.some(m=>recent.includes(m.dish.id))) hard.push(`день ${i}: повтор из последних 3 дней`);
    if(opt.noBuy.length&&r.meals.some(m=>m.items.some(([id])=>opt.noBuy.includes(id)))) hard.push(`день ${i}: продукт из «Не покупаю»`);
    if(r.meals.length!==slots.length) hard.push(`день ${i}: не все приёмы`);
    const day={};
    r.meals.forEach(m=>{const sl=slots.find(s=>s.key===m.key), want=kcal*sl.share, share=m.mac[0]/want;
      if(!m.unfit&&(share<0.7||share>1.35)) hard.push(`день ${i}: ${m.dish.id} — ${Math.round(share*100)}% от доли приёма без пометки «не подходит»`);
      if(m.unfit&&!m.unfit.text) hard.push(`день ${i}: ${m.dish.id} помечен без объяснения`);
      m.items.forEach(([id,g])=>{const b=(m.dish.items.find(z=>z[0]===id)||[0,g])[1], x=ing(id), role=MENU.roleOf(id,x), hi=MENU.ROLE_LIM[role][1], k=g/b;
        roleMax[role]=Math.max(roleMax[role]||0,k);
        if(g>b*hi+stepOf(id)+0.01) hard.push(`день ${i}: ${id} (${role}) ×${k.toFixed(2)} от рецепта, предел ×${hi}`);
        const am=Math.min(MENU.absMax(id,x,role),appCaps?APP_MAX[id]||Infinity:Infinity);
        if(g>am+stepOf(id)+0.01) hard.push(`день ${i}: ${id} ${g} г — больше разумной порции ${am} г`);
        day[id]=(day[id]||0)+g})});
    if(appCaps) Object.entries(APP_DAY).forEach(([id,lim])=>{if((day[id]||0)>lim+stepOf(id)+0.01) hard.push(`день ${i}: ${id} ${day[id]} г за день при лимите ${lim}`)});
  }
  const pct=x=>(x/N*100).toFixed(1)+"%";
  console.log(`[${label}] Дней: ${N}, за ${Date.now()-t0} мс. Норма выполнена: ${pct(ok)} (калории ±50: ${pct(kcalOk)}, белок ≥ нормы: ${pct(protOk)}).`);
  console.log(`  Худшее отклонение: ${Math.round(worstK)} ккал, нехватка белка до ${Math.round(Math.max(0,worstP))} г. Дней с пометкой «не подходит»: ${unfitDays}. Сильных промахов без пометки: ${silentMiss}.`);
  console.log(`  Фильтр ослаблен в ${pct(relaxedDays)} дней. Средняя цена дня ${(sumCost/N).toFixed(2)} €. Наибольший множитель по ролям: ${Object.entries(roleMax).map(([k,v])=>k+" ×"+v.toFixed(2)).join(", ")}`);
  fails.forEach(x=>console.log("  "+x));
  hard.slice(0,15).forEach(x=>console.log("  ✗ "+x));
  // Пороги — доля дней в норме без раздувания; нарушения правил и промахи без объяснения недопустимы
  const good=hard.length===0&&silentMiss===0&&ok/N>=need[0]&&kcalOk/N>=need[1]&&protOk/N>=need[2];
  if(!good) console.log(`  ✗ ниже порога: норма ${need[0]*100}%, калории ${need[1]*100}%, белок ${need[2]*100}%, нарушений ${hard.length}, промахов без пометки ${silentMiss}`);
  return good;
}
// С потолками приложения (мясо до 260 г, рис до 130 г, масло до 15 г на приём) 3000 ккал в 3 приёма собрать нельзя —
// такие дни честно помечаются «не подходит», поэтому порог ниже.
const pass=run(2000,false,"без потолков приложения",[0.97,0.99,0.98])&run(600,true,"с потолками приложения",[0.96,0.975,0.975]);
console.log(pass?"OK":"ОШИБКА");
process.exit(pass?0:1);
