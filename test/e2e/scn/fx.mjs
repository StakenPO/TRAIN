import fs from 'node:fs';
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  await a.ev('sheetExtra()'); await a.sleep(300); await a.shot('fx0', false);
  await a.click('[data-act=fx_grp][data-i="1"]'); await a.click('[data-act=fx_add][data-i="0"]'); await a.click('[data-act=fx_add][data-i="7"]'); await a.click('[data-act=fx_add][data-i="9"]');
  a.log(await a.ev('JSON.stringify([qK.value,qP.value,qN.value])')); await a.shot('fx1', false);
  await a.click('[data-act=x_quick]'); a.log(await a.ev('JSON.stringify(extrasToday().map(x=>[x.name,x.kcal,x.p,x.f,x.c]))'));
  await a.ev('sheetExtra()'); await a.sleep(200); await a.click('[data-act=fx_add][data-i="0"]'); await a.click('[data-act=fx_clr]'); a.log('cleared', await a.ev('qK.value===""&&!fxSum.innerText'));
};
