// Подгонка граммов (solvePortions): node test/portions.test.js
// Конкретные случаи: старые ошибки (авокадо ×7,8, лук ×5) не повторяются, пределы ролей соблюдаются,
// а невыполнимая цель честно помечается «не подходит» вместо раздувания отдельных продуктов.
const fs=require("fs"), path=require("path");
const MENU=require("../menu.js");
const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
const CATALOG=new Function("window",html.slice(html.indexOf("const CATALOG=["),html.indexOf("/* ---------- Идеи блюд"))+";return CATALOG")({});
const byId=new Map(CATALOG.map(c=>[c.id,c])); MENU.ING.forEach(c=>{if(!byId.has(c.id)) byId.set(c.id,c)});
const ing=id=>byId.get(id), price=id=>(byId.get(id)||{}).eur||MENU.PRICE[id]||0;
const D=id=>{const d=MENU.DISHES.find(x=>x.id===id); if(!d) throw new Error("нет блюда "+id); return {id:d.id,m:d.m,name:d.name,t:d.t,items:d.it}};
const stepOf=id=>{const u=MENU.UNITS[id]; return u&&u.pc?u.pc*u.step:u&&u.sp?u.sp[0]:5};
let fails=0; const check=(ok,msg)=>{if(!ok){fails++; console.log("✗ "+msg)}};
const solve=(picks,T,extra)=>MENU.solvePortions(picks.map(([id,share],i)=>({key:"m"+i,share,dish:D(id)})),Object.assign({T,ing,price},extra||{}));
const within=(r,label)=>r.meals.forEach(m=>m.items.forEach(([id,g])=>{const b=m.dish.items.find(z=>z[0]===id)[1], x=ing(id), role=MENU.roleOf(id,x), [lo,hi]=MENU.ROLE_LIM[role];
  check(g<=b*hi+stepOf(id)+0.01,`${label}: ${id} (${role}) ${g} г = ×${(g/b).toFixed(2)} от рецепта, предел ×${hi}`);
  check(g<=MENU.absMax(id,x,role)+stepOf(id)+0.01,`${label}: ${id} ${g} г больше разумной порции`);
  check(g>=Math.min(b*lo,MENU.absMax(id,x,role))-stepOf(id)-0.01||g===0,`${label}: ${id} урезан ниже ×${lo}`)}));

// 1. Старые ошибки: блюда с авокадо и луком на очень высокой и очень низкой норме
const withAv=MENU.DISHES.filter(d=>d.it.some(([id])=>id==="c_avocado"||id==="c_onion")).map(d=>d.id);
check(withAv.length>10,"мало блюд с авокадо или луком для проверки");
for(const kcal of [1500,2200,3100]) for(const id of withAv){const d=MENU.DISHES.find(x=>x.id===id), sh=d.m==="s"?0.15:d.m==="b"?0.3:0.4;
  const r=solve([[id,sh]],{kcal:kcal*sh/sh,p:kcal*0.3/4,f:70}); within(r,`${id} при ${kcal} ккал`)}

// 2. Все 159 блюд по одному на долю 35% от 1600 и 3200 ккал: пределы соблюдаются всегда
for(const d of MENU.DISHES) for(const kcal of [1600,3200]){const r=solve([[d.id,1]],{kcal:kcal*0.35,p:kcal*0.35*0.3/4,f:30}); within(r,`${d.id} на ${Math.round(kcal*0.35)} ккал`);
  const m=r.meals[0], want=kcal*0.35; if(!m.unfit) check(m.mac[0]>=want*0.7&&m.mac[0]<=want*1.35,`${d.id}: ${Math.round(m.mac[0])} ккал при цели ${Math.round(want)} без пометки «не подходит»`)}

// 3. Невыполнимая цель — пометка вместо раздувания
const pizza=solve([["pm40",0.1],["z1",0.9]],{kcal:1800,p:120,f:60});           // пицца на перекус 180 ккал
const pz=pizza.meals.find(m=>m.dish.id==="pm40");
check(pz.unfit&&pz.unfit.why==="big",`пицца на перекус в 180 ккал должна быть «не подходит (много)», вышло ${JSON.stringify(pz.unfit)} ${Math.round(pz.mac[0])} ккал`);
const snack=MENU.DISHES.filter(d=>d.m==="s").map(d=>[d.id,MENU.kcalRange({items:d.it},{ing})[1]]).sort((a,b)=>a[1]-b[1])[0];
const big=solve([[snack[0],1]],{kcal:1400,p:90,f:50});                          // самый лёгкий перекус как обед на 1400 ккал
check(big.meals[0].unfit&&big.meals[0].unfit.why==="small",`перекус ${snack[0]} на 1400 ккал должен быть «не подходит (мало)»`);
within(big,"лёгкий перекус на 1400 ккал");
const veg=solve([["pm25",1]],{kcal:700,p:70,f:25});                             // овощной бирьяни, а нужно 70 г белка
check(veg.meals[0].unfit&&veg.meals[0].unfit.why==="protein",`бирьяни при цели 70 г белка должен быть «мало белка», вышло ${JSON.stringify(veg.meals[0].unfit)}`);
within(veg,"бирьяни на 70 г белка");
for(const x of [pz,big.meals[0],veg.meals[0]]) check(x.unfit&&x.unfit.text&&x.unfit.text.length>10,"у пометки должно быть понятное объяснение");

// 4. Обычный день сходится и без пометок
const ok=solve([["z1",0.3],["o2",0.38],["o11",0.32]],{kcal:2200,p:160,f:70});
check(Math.abs(ok.tot[0]-2200)<=50&&ok.tot[1]>=160,`обычный день должен сойтись: ${ok.tot.map(Math.round)}`);
check(ok.meals.every(m=>!m.unfit),"обычный день без пометок");
within(ok,"обычный день");

// 5. Одинаковые данные — одинаковый результат; штучные продукты — целыми штуками
const a=JSON.stringify(solve([["z1",0.3],["o2",0.7]],{kcal:2000,p:150,f:60})), b=JSON.stringify(solve([["z1",0.3],["o2",0.7]],{kcal:2000,p:150,f:60}));
check(a===b,"результат должен быть детерминированным");
MENU.DISHES.filter(d=>d.it.some(([id])=>id==="egg")).slice(0,8).forEach(d=>{const r=solve([[d.id,1]],{kcal:600,p:45,f:25}); const e=r.meals[0].items.find(([id])=>id==="egg"); if(e) check(Math.abs(e[1]/60-Math.round(e[1]/60))<1e-9,`${d.id}: яйца не целыми штуками (${e[1]} г)`)});

// 6. Потолки приложения (maxG, dayMaxG) по-прежнему соблюдаются
const capped=solve([["z1",0.3],["o2",0.38],["o11",0.32]],{kcal:3200,p:200,f:90},{maxG:id=>id==="chicken"?260:id==="rice"?130:id==="oil"?15:Infinity,dayMaxG:id=>id==="oil"?30:Infinity});
capped.meals.forEach(m=>m.items.forEach(([id,g])=>{if(id==="chicken") check(g<=260,"курица выше 260 г"); if(id==="rice") check(g<=130,"рис выше 130 г"); if(id==="oil") check(g<=15+5,"масло выше 15 г")}));
check(capped.meals.flatMap(m=>m.items).filter(([id])=>id==="oil").reduce((t,[,g])=>t+g,0)<=30+5,"масло за день выше 30 г");

console.log(fails?`Ошибок: ${fails}`:"OK: подгонка порций");
process.exit(fails?1:0);
