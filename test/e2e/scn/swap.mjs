import fs from 'node:fs';
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  // дома: басмати (не жасмин), курица, БЕЗ брокколи, но есть стручковая фасоль
  await a.ev(`(()=>{ST().items={}; const put=(c,g)=>{const id=P(c)?c:ensureProd(c); stSet(id,g,"t")};
    put("chicken",1500); put("c_basmati",1000); put("oil",500); commit()})()`);
  a.log('homeOf rice', await a.ev('homeOf("rice")'), 'sub', await a.ev('P(stockSub("rice",100)).name'));
  await a.ev('sheetDbDish("pm17")'); await a.sleep(300); // Курица, рис и брокколи
  a.log('pm17 rows', await a.ev('[...document.querySelectorAll("#sheet .list .row")].map(r=>r.innerText.replace(/\\n/g," ")).join(" || ")'));
  a.log('pm17 hint', await a.ev('[...document.querySelectorAll("#sheet .hint,#sheet .note")].map(x=>x.innerText).join(" || ")'));
  await a.shot('swap_sheet', false);
  const ch0 = await a.ev('homeOf("chicken")'), r0 = await a.ev('homeOf("rice")');
  await a.click('[data-act=prep_cooked]'); await a.sleep(100); await a.click('[data-act=ck_ok]'); await a.sleep(300);
  a.log('cooked: chicken', ch0,'->', await a.ev('homeOf("chicken")'), 'rice', r0, '->', await a.ev('homeOf("rice")'), 'basmati', await a.ev('stG(ownId("c_basmati"))'));
  await a.ev('(()=>{rdUncook(RD().slice(-1)[0]); commit()})()'); await a.sleep(300);
  // теперь кладём овощную смесь — брокколи заменится
  await a.ev('(()=>{stSet(ensureProd("veg"),750,"t"); commit()})()');
  await a.ev('sheetDbDish("pm17")'); await a.sleep(300);
  a.log('with veg mix', await a.ev('[...document.querySelectorAll("#sheet .list .row")].map(r=>r.innerText.replace(/\\n/g," ")).join(" || ")'));
  // неделя из запасов: в меню должен быть басмати, не жасмин
  await a.ev('S.eaten.done=[]; wkReset(); buildWeek("home"); commit()');
  a.log('week rice ids', await a.ev('[...new Set(wkIsos().flatMap(i=>DM(i)?DM(i).meals.flatMap(m=>m.items.map(it=>(P(it.pid)||{}).name)):[]))].join(", ")'));
  a.log('week', await a.ev('JSON.stringify(buildWeek.last)'));
  // Съел — списание басмати
  await a.ev('S.eaten.done=[]; commit()'); const b0=await a.ev('stG(ownId("c_basmati"))');
  await a.ev('(()=>{const s=S.slots.find(x=>mealFor(x,todayIdx).items.some(it=>grpKey(it.pid)==="g:rice")); if(!s) return; S.eaten.done.push(s.key); stockEatSlot(s.key); commit()})()');
  a.log('eat basmati', b0, '->', await a.ev('stG(ownId("c_basmati"))'));
  // счётчик в списке
  await a.ev('mode="food";tab="dishes";dbMeal="prep";render()'); await a.sleep(200);
  a.log('list', await a.ev('document.querySelector(".grp:last-of-type")?.innerText'), await a.ev('[...document.querySelectorAll(".dcard")].slice(0,5).map(c=>c.querySelector(".ttl").innerText+" ["+c.querySelector(".dfoot span:last-child").innerText+"]").join(" ; ")'));
};
