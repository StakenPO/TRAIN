import fs from 'node:fs';
const T = `Donaustraße 6
86165 Augsburg
EUR
Dovgan Fam.2,5% Fett    2,29 x  7   16,03 A
Lidl Plus Rabatt                    -1,61
Del.Kochhinterschin.    1,49 x  2    2,98 A
Lidl Plus Rabatt                    -0,60
Fr.Eier.a. Bodenhal.    2,49 x  2    4,98 A
Lidl Plus Rabatt                    -0,50
Jasmin Reis                          1,99 A
Penne Rigate                         0,69 A
Thunfischsteak          1,29 x  3    3,87 A
Red Bull Sea Blue                    0,99 B
Pfand 0,25 M                         0,25 B
Weizen Sandwi. Toast                 1,19 A
Kühltasche mit                       1,99 B
Hähnchenbrustfilet      9,99 x  3   29,97 A
--------------------------------------------
zu zahlen                           62,22
Karte                               62,22
MWST%   MWST + Netto = Brutto
A 7 %   3,86  55,13  58,99`;
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  await a.ev('mode="food";tab="shop";render()'); await a.click('[data-act=rc_open]'); await a.type('#rcIn', T); await a.click('[data-act=rc_parse]'); await a.sleep(300);
  for (const r of JSON.parse(await a.ev('JSON.stringify(ctx.rc.map(x=>[x.raw,x.pid?(rcProd(x.pid).name):"—",x.n,Math.round(x.g),x.price]))'))) a.log(r.join(" | "));
  a.log('sum', await a.ev('ctx.rc.reduce((s,x)=>s+x.price,0).toFixed(2)'));
  a.log('spaghetti', await a.ev('JSON.stringify(CATALOG.find(c=>c.id==="c_spaghetti"))'));
  await a.shot('rc4', true);
};
