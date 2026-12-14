import fs from 'node:fs';
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  await a.ev(`(()=>{const t=isoAdd(isoToday(),1); ["chicken","rice","egg","c_quark"].forEach(c=>{const id=P(c)?c:ensureProd(c); stPut(id,2000,"t")}); ST().items[P("chicken")?"chicken":findOwn("chicken").id].exp=t; commit()})()`);
  await a.ev('mode="today";render()'); await a.sleep(300); await a.shot('today', false);
  a.log('exp card', await a.ev('!!document.querySelector("[data-key=expr]")'));
  await a.click('[data-act=exp_hide]'); a.log('after hide', await a.ev('!!document.querySelector("[data-key=expr]")'));
  // chooser
  await a.ev('mode="food";tab="day";render()'); await a.sleep(200);
  await a.click('[data-act=choose]'); await a.sleep(400); await a.shot('choose', false);
  a.log('chooser filter', await a.ev('!!document.querySelector("[data-act=chf][data-k=h]")'), 'first tags', await a.ev('[...document.querySelectorAll("#sheetBody .opt")].slice(0,3).map(x=>x.innerText.replace(/\\n/g," / ").slice(0,140)).join(" || ")'));
  await a.click('[data-act=chf][data-k=h][data-v="1"]'); await a.sleep(300); a.log('home only count', await a.ev('document.querySelectorAll("#sheetBody .opt").length')); await a.shot('choose2', false);
  await a.click('[data-act=close]'); await a.sleep(300);
  // fridge check
  await a.ev('mode="food";tab="stock";stView="home";render()'); await a.sleep(200);
  await a.click('[data-act=ck_open]'); await a.sleep(300); await a.shot('check', false);
  const ids = await a.ev('JSON.stringify(Object.keys(ST().items).filter(id=>stG(id)>0))');
  const [i1,i2] = JSON.parse(ids);
  await a.click(`[data-act=ck_set][data-id="${i1}"][data-v=half]`); await a.click(`[data-act=ck_set][data-id="${i2}"][data-v=none]`);
  await a.click('[data-act=ck_ok]'); a.log('after check', i1, await a.ev(`stG("${i1}")`), i2, await a.ev(`stG("${i2}")`));
  // min stock
  await a.ev(`sheetStock("${i2}")`); await a.sleep(300); await a.type('#stMin','500'); await a.click('[data-act=st_save]');
  a.log('min', await a.ev(`ST().items["${i2}"].min`));
  await a.ev('mode="food";tab="stock";render()'); await a.sleep(200); await a.shot('stock', true);
  await a.ev('tab="shop";render()'); await a.sleep(200);
  a.log('shop row', await a.ev(`(()=>{const b=document.querySelector('[data-act=sh_open][data-id="${i2}"]');return b?b.innerText.replace(/\\n/g," / "):"нет"})()`));
};
