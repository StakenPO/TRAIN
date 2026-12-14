export default async a => { await a.go(); await a.ev('localStorage.clear()'); await a.go();
  await a.ev('S.onboard=null; delete S.onboard; S.profile.weight=80; S.profile.height=180; S.profile.age=30; commit()');
  a.log('empty plan', await a.ev('planEmpty()'));
  await a.ev('mode="food";tab="day";selDay=todayIdx;render()'); await a.sleep(200);
  await a.click('[data-act=dm_make]'); await a.sleep(400);
  a.log('menu', await a.ev('dmDraft&&dmDraft.res?dmDraft.res.meals.map(m=>m.key+":"+m.dish.name+" "+Math.round(m.mac[0])).join(" | "):"NONE"'));
  await a.click('[data-act=dm_ok]'); a.log('today kcal', await a.ev('Math.round(S.slots.reduce((t,s)=>t+sumItems(mealFor(s,todayIdx).items)[0],0))'), 'target', await a.ev('Math.round(dayTarget(todayIdx).kcal)'));
  await a.ev('render()'); await a.shot('blankday', true);
  // week
  await a.ev('tab="shop";render()'); await a.click('[data-act=wk_build]'); await a.sleep(300); await a.click('[data-act=wk_build][data-ok]'); await a.sleep(2500); a.log('week days', await a.ev('wkMenuDays()'), 'shop', await a.ev('Object.keys(shopNeed()).length'));
  // stock scan: own product with code
  await a.ev('S.products.push({id:"pX",name:"Тест кварк",kcal:70,p:12,f:0.2,c:4,code:"4056489000001"});commit()');
  await a.ev('openSheet("x","");ctx={mode:"stscan"}'); await a.ev('stScanCode("4056489000001")'); await a.sleep(300);
  a.log('stock sheet', await a.ev('document.getElementById("sheetTitle").innerText'), 'stQ', await a.ev('!!document.getElementById("stQ")'));
  await a.type('#stQ','500'); await a.click('[data-act=st_save]'); a.log('stock pX', await a.ev('stG("pX")'));
};
