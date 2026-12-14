import fs from 'node:fs';
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  // запасы как после закупки из чека
  await a.ev(`(()=>{const put=(c,g)=>{const id=P(c)?c:ensureProd(c); stPut(id,g,"t")};
    put("tvorog",1500); put("ham",400); put("c_skyr",450); put("c_spaghetti",500); put("c_basmati",1000); put("egg",1080); put("tuna",300); put("bread",750); put("chicken",2000); put("c_porkneck",1000); put("oil",900); put("c_oats",500); commit()})()`);
  await a.ev('mode="food";tab="shop";render()'); await a.sleep(200);
  await a.click('[data-act=wk_mode][data-v=home]'); await a.click('[data-act=wk_build]'); await a.sleep(2500);
  a.log('toast', await a.ev('document.getElementById("toast").innerText.split("\\n")[0]'));
  a.log(await a.ev('JSON.stringify(wkIsos().map(i=>DM(i)?DM(i).meals.map(m=>m.slot[0]+":"+m.name).join(" | "):"—"),null,1)'));
  a.log('dup dishes', await a.ev('(()=>{const all=wkIsos().flatMap(i=>DM(i)?DM(i).meals.map(m=>m.dish):[]); return all.length+" total, "+new Set(all).size+" unique"})()'));
  a.log('kcal/day', await a.ev('wkIsos().map(i=>Math.round(S.slots.reduce((t,s)=>t+sumItems(mealOnDate(s,i).items)[0],0))).join(",")'));
  await a.shot('wkhome', false);
  // правка КБЖУ из окна запаса
  await a.ev('sheetStock(findOwn("c_porkneck").id)'); await a.sleep(200); await a.click('[data-act=st_prod]'); await a.sleep(200);
  a.log('form', await a.ev('document.getElementById("sheetTitle").innerText'), await a.ev('document.getElementById("pfK").value'));
  await a.type('#pfK','230'); await a.click('[data-act=saveprod]'); await a.sleep(200);
  a.log('back to', await a.ev('document.getElementById("sheetTitle").innerText'), 'kcal', await a.ev('findOwn("c_porkneck").kcal'), 'stock', await a.ev('stG(findOwn("c_porkneck").id)'));
};
