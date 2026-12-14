import fs from 'node:fs';
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  await a.ev('mode="food";tab="shop";render()'); await a.sleep(300); await a.shot('shop0', true);
  const n0=await a.ev('Object.keys(shopNeed()).length'); 
  const t0=Date.now(); await a.click('[data-act=wk_build]'); await a.sleep(1500); a.log('built days', await a.ev('wkMenuDays()'), 'ms', Date.now()-t0, 'need items', n0, '->', await a.ev('Object.keys(shopNeed()).length'));
  await a.shot('week', false); await a.click('[data-act=close]'); await a.sleep(300); await a.shot('shop1', true);
  a.log('dishes', await a.ev('JSON.stringify(wkIsos().map(i=>DM(i)?DM(i).meals.map(m=>m.name).join(" | "):"-"))'));
  // price on product
  await a.ev('sheetShopItem(Object.keys(shopNeed())[0])'); await a.sleep(300); await a.shot('item', false);
  await a.type('#shEur','3.49'); await a.ev('document.getElementById("shEur").dispatchEvent(new Event("change",{bubbles:true}))');
  a.log('price', await a.ev('JSON.stringify(P(Object.keys(shopNeed())[0]).price)'));
  await a.click('[data-act=close]'); await a.sleep(300);
  await a.click('[data-act=sh_all]'); a.log('bought', await a.ev('Object.keys(SH().bought).length'), 'toast', await a.ev('document.getElementById("toast").innerText'));
  await a.click('[data-act=wk_reset]'); a.log('reset days', await a.ev('wkMenuDays()'));
};
