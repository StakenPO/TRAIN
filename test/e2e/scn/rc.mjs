import fs from 'node:fs';
const LIDL = `LIDL
Musterstraße 1
EUR
Hähnchenbrustfilet 1kg 7,99 A
Eier Bodenhaltung 10St 2,19 A
Magerquark 500g 0,89 A
2 x 0,89
Magerquark 500g 1,78 A
Skyr Natur 450g 1,49 A
Preisvorteil -0,20
Jasmin Reis 1kg 2,49 A
Buttertoast 500g 1,29 A
Pfand 0,25 B
Bananen 1,23 A
0,765 kg x 1,61 EUR/kg
Summe 19,40
Kartenzahlung 19,40`;
const KAUF = `KAUFLAND
HAEHN.BRUSTFIL.
K-CL MAGERQUARK
GURKEN
TK BROKKOLI 450G
SUMME
4,99 A
0,89 A
0,49 A
1,29 A
7,66`;
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  a.log('lidl', await a.ev(`JSON.stringify(rcParse(${JSON.stringify(LIDL)}))`));
  a.log('kauf', await a.ev(`JSON.stringify(rcParse(${JSON.stringify(KAUF)}))`));
  await a.ev('mode="food";tab="shop";render()'); await a.click('[data-act=rc_open]'); await a.type('#rcIn', LIDL); await a.click('[data-act=rc_parse]'); await a.sleep(300);
  a.log('matched', await a.ev('JSON.stringify(ctx.rc.map(x=>[x.raw,x.pid,x.n,x.g,x.price]))'));
  await a.shot('rc', true);
  const st0 = await a.ev('JSON.stringify(Object.fromEntries(Object.keys(ST().items).map(k=>[k,stG(k)])))');
  await a.click('[data-act=rc_ok]'); a.log('stock before', st0); a.log('stock after', await a.ev('JSON.stringify(Object.fromEntries(Object.keys(ST().items).map(k=>[k,stG(k)])))'));
  a.log('prices', await a.ev('JSON.stringify(S.products.filter(p=>p.price).map(p=>[p.name,p.price.eur,p.price.g]))'), 'map', await a.ev('JSON.stringify(S.rcMap)'));
  await a.click('[data-act=rc_open]'); await a.type('#rcIn', KAUF); await a.click('[data-act=rc_parse]'); await a.sleep(300);
  a.log('kauf matched', await a.ev('JSON.stringify(ctx.rc.map(x=>[x.raw,x.pid,x.g,x.price]))')); await a.shot('rc2', true);
};
