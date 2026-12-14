import fs from 'node:fs';
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  for (const eco of [false,true,true,true]) { await a.ev(`wkReset(); buildWeek(${eco})`); a.log(eco?'eco':'var', 'products', await a.ev('Object.keys(shopNeed()).length'), 'cost', await a.ev('(()=>{const ah=needAhead(7);return shopCost(Object.keys(shopNeed()).map(id=>{const x=shopState(id,ah[id]||0);return [id,(x.bp||{}).g||0]})).sum.toFixed(2)})()'), 'kcal dev', await a.ev('wkIsos().map(i=>{const d=wdOf(i);return Math.round(S.slots.reduce((a,s)=>a+sumItems(mealOnDate(s,i).items)[0],0)-dayTarget(d).kcal)}).join(",")')) }
};
