import fs from 'node:fs';
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  await a.ev(`(()=>{ST().items={}; const put=(c,g)=>{const id=P(c)?c:ensureProd(c); stSet(id,g,"t")};
    put("chicken",2000); put("c_basmati",1000); put("veg",750); put("oil",500); put("egg",600); put("c_skyr",1000); put("bread",500); put("c_oats",500); S.eaten.done=[]; wkReset(); buildWeek("home"); commit()})()`);
  a.log('week before', await a.ev('wkIsos().slice(0,3).map(i=>DM(i)?DM(i).meals.map(m=>m.slot[0]+":"+m.name).join(" | "):"—").join("\\n")'));
  // готовим 4 порции «Курица, рис и брокколи»
  await a.ev('prepN=4; sheetDbDish("pm17")'); await a.sleep(200);
  const ch0=await a.ev('homeOf("chicken")');
  await a.click('[data-act=prep_cooked]'); await a.sleep(400);
  a.log('toast', await a.ev('document.getElementById("toast").innerText.split("\\n")[0]'), 'chicken', ch0, '->', await a.ev('homeOf("chicken")'));
  a.log('batch', await a.ev('JSON.stringify(RD().map(b=>[b.name,b.n,b.mac.map(Math.round),b.exp,b.items.map(([p,g])=>P(p).name.split(" ")[0]+g)]))'));
  a.log('alloc', await a.ev('JSON.stringify(rdAlloc())'));
  a.log('week after', await a.ev('wkIsos().slice(0,4).map(i=>DM(i)?DM(i).meals.map(m=>m.slot[0]+":"+m.name+(m.ready?"[🍱]":"")).join(" | ")+" = "+Math.round(DM(i).meals.reduce((t,m)=>t+sumItems(m.items)[0],0)):"—").join("\\n")'));
  // Съел обед сегодня (готовый)
  await a.ev('(()=>{const k=Object.keys(rdAlloc()[isoToday()]||{})[0]; window.__k=k})()'); const k=await a.ev('window.__k'); a.log('ready slot today', k);
  const n0=await a.ev('RD()[0].n'), ch1=await a.ev('homeOf("chicken")');
  await a.ev(`(()=>{S.eaten.done.push("${k}"); stockEatSlot("${k}"); commit()})()`);
  a.log('eat ready: n', n0, '->', await a.ev('RD()[0].n'), 'chicken unchanged', ch1, await a.ev('homeOf("chicken")'), 'fact', await a.ev('Math.round(factToday()[0])'));
  // отмена «Съел»
  await a.ev(`(()=>{S.eaten.done=S.eaten.done.filter(x=>x!=="${k}"); stockEatSlot("${k}"); commit()})()`); a.log('unEat n', await a.ev('RD()[0].n'));
  // из холодильника: «Вместо ужина»
  await a.ev('mode="food";tab="stock";stView="home";render()'); await a.sleep(200);
  a.log('fridge section', await a.ev('[...document.querySelectorAll(".grp")].map(g=>g.innerText).slice(0,3).join(" / ")'), await a.ev('document.querySelector("[data-act=rd_open]")?.innerText.replace(/\\n/g," ")'));
  await a.click('[data-act=rd_open]'); await a.sleep(200); await a.shot('rd_sheet', false);
  await a.ev('document.querySelector("[data-act=rd_eat][data-k=dinner]").click()'); await a.sleep(400);
  a.log('ate instead of dinner: n', await a.ev('RD()[0].n'), 'dinner part', await a.ev('partOf("dinner")'), 'extras', await a.ev('extrasToday().map(x=>x.name+" "+Math.round(x.kcal)).join(",")'), 'toast', await a.ev('document.getElementById("toast").innerText.split("\\n")[0]'));
  a.log('future still consistent', await a.ev('JSON.stringify(rdAlloc())'), await a.ev('wkIsos().slice(0,4).map(i=>DM(i)?DM(i).meals.filter(m=>m.ready).map(m=>m.slot).join(","):"").join(" | ")'));
  // удалить extra → порция вернулась
  await a.ev('(()=>{const x=extrasToday().find(e=>e.ready); stockUndoExtra(x); S.extras[dateKey]=extrasToday().filter(e=>e!==x); commit()})()'); a.log('after delete extra n', await a.ev('RD()[0].n'));
  // покупки: ready не требует продуктов
  a.log('need chicken next 7d', await a.ev('Math.round(Object.entries(needAhead(7)).filter(([id])=>grpKey(id)==="g:chicken").reduce((t,[,g])=>t+g,0))'));
  a.log('overflow', await a.ev('document.documentElement.scrollWidth>innerWidth'));
};
