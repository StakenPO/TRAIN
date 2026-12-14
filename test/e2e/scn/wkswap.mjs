import fs from 'node:fs';
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  await a.ev(`(()=>{ST().items={}; const put=(c,g)=>{const id=P(c)?c:ensureProd(c); stSet(id,g,"t")};
      put("tvorog",1500); put("ham",400); put("c_skyr",1000); put("c_spaghetti",500); put("c_basmati",1000); put("egg",1080); put("tuna",300); put("bread",750); put("chicken",2000); put("c_porkneck",1000); put("oil",1000);
      S.eaten.done=[]; wkReset(); buildWeek("home"); commit()})()`);
  const wk=()=>a.ev('wkIsos().map(i=>DM(i)?DM(i).meals.map(m=>m.slot[0]+":"+m.name).join(" | "):"—").join("\\n")');
  a.log('ДО\n'+await wk()); a.log('short', await a.ev('wkShortDay()'));
  // вторник: заменить обед. Сначала смотрим, что предлагает выбор
  await a.ev('mode="food";tab="day";selDay=wdOf(isoAdd(isoToday(),1));render()'); await a.sleep(200);
  await a.click('.meal[data-key=meal-lunch] [data-act=choose]'); await a.sleep(300);
  a.log('chooser', await a.ev('[...document.querySelectorAll("#chList .opt")].slice(0,6).map(o=>o.querySelector(".ttl").innerText+" ["+(o.innerText.includes("Хватит запасов")?"✓":"✗")+"]").join(" ; ")'));
  a.log('chH', await a.ev('chH'));
  // выбираем блюдо, которое съест много курицы: первое ✓ с «Куриное»
  await a.ev('(()=>{const o=[...document.querySelectorAll("#chList .opt")].find(o=>/Куриное|Свиная/.test(o.querySelector(".ttl").innerText)&&o.innerText.includes("Хватит")); (o||document.querySelector("#chList .opt")).click()})()'); await a.sleep(500);
  a.log('toast', await a.ev('document.getElementById("toast").innerText.split("\\n")[0]'));
  a.log('ПОСЛЕ\n'+await wk()); a.log('short', await a.ev('wkShortDay()'));
  a.log('lunch-day meals keep hs', await a.ev('DM(isoAdd(isoToday(),1)).meals.map(m=>m.dish).join(",")'));
  // берём блюдо НЕ из запасов (жадное) — пересборка следующих дней
  await a.ev('chH=false'); await a.click('.meal[data-key=meal-dinner] [data-act=choose]'); await a.sleep(300);
  await a.ev('document.querySelector("[data-act=chf][data-k=h][data-v=\\"0\\"]")?.click()'); await a.sleep(200);
  await a.ev('(()=>{const o=[...document.querySelectorAll("#chList .opt")].find(o=>/Свиная шея · рис|Куриное филе · рис/.test(o.querySelector(".ttl").innerText)); if(o) o.click(); else document.querySelector("#chList .opt").click()})()'); await a.sleep(500);
  a.log('toast2', await a.ev('document.getElementById("toast").innerText.split("\\n")[0]'));
  a.log('short2', await a.ev('wkShortDay()'));
  await a.click('[data-act=undo]'); await a.sleep(300); a.log('after undo short', await a.ev('wkShortDay()'));
};
