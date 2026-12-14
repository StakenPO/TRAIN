import fs from 'node:fs';
export default async a => { const old = fs.readFileSync(process.env.SEED,'utf8');
  await a.go(); await a.ev('localStorage.clear()'); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(old)})`); await a.go();
  a.log('onboard?', await a.ev('!!S.onboard'), 'obm', await a.ev('document.body.classList.contains("obm")'), 'tab', await a.ev('tab'));
  const o = JSON.parse(old), st0 = Object.values(o.accounts)[0].state;
  a.log('same', await a.ev(`JSON.stringify([S.weights.length,S.products.length,S.dishes.length,S.train.days.length,S.slots.map(s=>s.variants.length).join()])`), JSON.stringify([st0.weights.length,st0.products.length,st0.dishes.length,st0.train.days.length,st0.slots.map(s=>s.variants.length).join()]));
  // export -> clear -> import
  const exp = await a.ev('exportText()'); await a.ev('localStorage.clear()'); await a.go();
  a.log('fresh onboard', await a.ev('!!S.onboard'));
  a.log('restore link', await a.ev('!!document.querySelector("label[for=bkFileIn]")')); await a.ev(`bkAsk(${JSON.stringify(exp)})`); await a.shot('restore'); await a.click('[data-act=bkok]');
  a.log('after import', await a.ev('JSON.stringify([!!S.onboard,S.weights.length,S.dishes.length,tab])'));
  // goal switch on blank account keeps empty plan
  await a.ev('localStorage.clear()'); await a.go(); await a.ev('delete S.onboard; switchGoal("bulk"); commit()'); a.log('blank bulk empty', await a.ev('planEmpty()'), await a.ev('S.planGoal'));
};
