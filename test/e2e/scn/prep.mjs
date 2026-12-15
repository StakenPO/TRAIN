import fs from 'node:fs';
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  await a.ev(`(()=>{ST().items={}; const put=(c,g)=>{const id=P(c)?c:ensureProd(c); stSet(id,g,"t")};
    put("chicken",2000); put("rice",1000); put("c_broccoli",750); put("oil",900); put("c_basmati",1000); commit()})()`);
  await a.ev('mode="food";tab="dishes";dbMeal="prep";render()'); await a.sleep(300);
  a.log('count', await a.ev('document.querySelectorAll(".dcard").length'), await a.ev('document.querySelector(".rhead h2").innerText'));
  a.log('top', await a.ev('[...document.querySelectorAll(".dcard")].slice(0,3).map(c=>c.querySelector(".ttl").innerText+" ["+c.querySelector(".dfoot").innerText.replace(/\\n/g," ")+"]").join(" ; ")'));
  await a.shot('prep_list', false);
  await a.ev('document.querySelector(".dcard").click()'); await a.sleep(300);
  a.log('sheet', await a.ev('document.getElementById("sheetTitle").innerText'), '|', await a.ev('document.querySelector(".lblcmp").innerText.replace(/\\n/g," ")'));
  await a.shot('prep_sheet', false);
  await a.click('[data-act=prep_n][data-d="1"]'); await a.click('[data-act=prep_n][data-d="1"]'); a.ok(await a.ev('prepN===5&&/^5/.test(document.getElementById("rpN").innerText)'), 'пять порций'); await a.sleep(200);
  a.log('5 порций', await a.ev('(document.querySelector(".hint")||{}).innerText'));
  const id = await a.ev('dishById([...document.querySelectorAll("[data-act=prep_n]")][0].dataset.id).id');
  const before = await a.ev('stG(ownId("chicken"))');
  await a.click('[data-act=prep_n][data-d="-1"]'); await a.click('[data-act=prep_n][data-d="-1"]'); a.ok(await a.ev('prepN===3'), 'три порции'); await a.sleep(200);
  await a.click('[data-act=prep_cooked]'); await a.sleep(100); await a.click('[data-act=ck_ok]'); await a.sleep(300);
  a.log('chicken', before, '->', await a.ev('stG(ownId("chicken"))'), 'контейнер', await a.ev('RD().slice(-1)[0].n'));
  await a.ev('(()=>{rdUncook(RD().slice(-1)[0]); commit()})()'); await a.sleep(300); a.log('undo chicken', await a.ev('stG(ownId("chicken"))'));
  // недостающее в покупки
  await a.ev(`sheetDbDish("pm4")`); await a.sleep(200); await a.click('[data-act=prep_shop]'); await a.sleep(300);
  a.log('shop extra', await a.ev('SH().extra.map(x=>(P(x.pid)||{}).name+" "+Math.round(x.g)).join(", ")'));
  // избранное
  await a.ev(`sheetDbDish("pm4")`); await a.sleep(200); await a.click('[data-act=prep_fav]'); await a.sleep(200); a.log('fav', await a.ev('JSON.stringify(S.favRec)'));
  // как готовить
  await a.click('[data-act=cook_db]'); await a.sleep(200); a.log('steps', await a.ev('document.querySelectorAll(".steps li").length'));
  // меню на неделю: участвуют ли prep-блюда
  await a.ev('S.eaten.done=[]; wkReset(); buildWeek("var"); commit()');
  a.log('prep in week', await a.ev('wkIsos().flatMap(i=>DM(i)?DM(i).meals:[]).filter(m=>String(m.dish).startsWith("pm")).length'), 'of', await a.ev('wkIsos().flatMap(i=>DM(i)?DM(i).meals:[]).length'));
  await a.ev('S.eaten.done=[]; wkReset(); buildWeek("home"); commit()');
  a.log('home week', await a.ev('wkIsos().map(i=>DM(i)?DM(i).meals.map(m=>m.name).join(" / "):"—").slice(0,3).join("\\n")'));
  a.log('overflow', await a.ev('document.documentElement.scrollWidth>innerWidth'));
};
