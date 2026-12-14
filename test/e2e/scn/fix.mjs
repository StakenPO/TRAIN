import fs from 'node:fs';
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  const day = () => a.ev('JSON.stringify(S.slots.map(s=>[s.key,S.eaten.done.includes(s.key),Math.round(sumItems(mealFor(s,todayIdx).items)[0])]))');
  await a.ev('S.eaten.done=["breakfast"];S.eaten.part={};commit()');
  a.log('target', await a.ev('dayTarget(todayIdx).kcal'), 'plan', await day(), 'fact', await a.ev('Math.round(factToday()[0])'));
  // съел вне плана 600 ккал
  await a.ev('(()=>{ensureToday(); (S.extras[dateKey]=S.extras[dateKey]||[]).push({id:"x1",name:"Дёнер",kcal:600,p:30,f:25,c:60}); commit()})()');
  a.log('after extra', await day(), 'off', await a.ev('S.eaten.fitOff'));
  a.log('day total planned', await a.ev('Math.round(factToday()[0]+S.slots.filter(s=>!S.eaten.done.includes(s.key)).reduce((t,s)=>t+sumItems(mealFor(s,todayIdx).items)[0],0))'));
  await a.ev('mode="food";tab="day";selDay=todayIdx;render()'); await a.sleep(200); await a.shot('dayfit', true);
  // пропустил обед
  await a.ev('document.querySelector("[data-act=sk_open][data-k=lunch]").click()'); await a.sleep(200); await a.shot('skip', false);
  await a.click('[data-act=sk_skip]'); a.log('after skip', await day(), 'part', await a.ev('JSON.stringify(S.eaten.part)'));
  a.log('btn', await a.ev('document.querySelector("[data-act=eat][data-k=lunch]").innerText'));
  a.log('day total planned', await a.ev('Math.round(factToday()[0]+S.slots.filter(s=>!S.eaten.done.includes(s.key)).reduce((t,s)=>t+sumItems(mealFor(s,todayIdx).items)[0],0))'));
  // удалить extra → вернётся
  await a.ev('S.extras[dateKey]=[];S.eaten.done=["breakfast"];S.eaten.part={};commit()'); a.log('restored', await day(), 'fit', await a.ev('JSON.stringify(S.eaten.fit||null)'));
  // цена с запятой
  await a.ev('sheetShopItem(Object.keys(shopNeed())[0])'); a.log('price type', await a.ev('document.getElementById("shEur").type'));
  await a.type('#shEur','1,29'); await a.ev('document.getElementById("shEur").dispatchEvent(new Event("change",{bubbles:true}))'); a.log('price', await a.ev('JSON.stringify(P(Object.keys(shopNeed())[0]).price)'));
  await a.ev('closeSheet()');
  // меню из запасов
  await a.ev(`(()=>{["chicken","rice","egg","c_quark","bread","c_oats","c_skyr","c_banana"].forEach(c=>{const id=P(c)?c:ensureProd(c); stPut(id,3000,"t")}); commit()})()`);
  await a.ev('dmHome=true; dmBuild(todayIdx+1>6?0:todayIdx+1); sheetDmDraft()'); await a.sleep(300); await a.shot('dmhome', false);
  a.log("home kcal", await a.ev("dmDraft.res.meals.map(m=>m.key+\":\"+Math.round(m.mac[0])).join(\" \")+\" T=\"+Math.round(dmDraft.T.kcal)")); a.log("home menu", await a.ev('dmDraft.res?dmDraft.res.meals.map(m=>m.dish.name+" ["+m.items.filter(([c,g])=>g>15&&homeOf(c)<g*0.6).map(x=>x[0]).join(",")+"]").join(" | "):"none"'));
};
