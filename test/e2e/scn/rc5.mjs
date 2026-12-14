import fs from 'node:fs';
const T = fs.readFileSync(new URL('./rc5.txt', import.meta.url),'utf8');
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  await a.ev('mode="food";tab="shop";render()'); await a.click('[data-act=rc_open]'); await a.type('#rcIn', T); await a.click('[data-act=rc_parse]'); await a.sleep(300);
  for (const r of JSON.parse(await a.ev('JSON.stringify(ctx.rc.map(x=>[x.raw,x.pid?(rcProd(x.pid).name):"—",x.n,Math.round(x.g),x.price]))'))) a.log(r.join(" | "));
  a.log('sum', await a.ev('ctx.rc.reduce((s,x)=>s+x.price,0).toFixed(2)'));
  // запомнить вес курицы 1000 и проверить повтор
  await a.ev('(()=>{const c=ctx.rc.find(x=>/Hähnchen/.test(x.raw)); c.g=1000})()'); await a.click('[data-act=rc_ok]');
  await a.click('[data-act=rc_open]'); await a.type('#rcIn', T); await a.click('[data-act=rc_parse]'); await a.sleep(300);
  a.log('chicken again', await a.ev('JSON.stringify(ctx.rc.find(x=>/Hähnchen/.test(x.raw)))'));
};
