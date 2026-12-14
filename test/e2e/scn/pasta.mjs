import fs from 'node:fs';
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  await a.ev('sheetSearch()'); await a.sleep(200); await a.type('#gsQ','макароны'); await a.ev('gsRun()'); await a.sleep(200);
  a.log(await a.ev('document.getElementById("gsRes").innerText.replace(/\\n/g," / ").slice(0,300)'));
  await a.ev('document.getElementById("gsQ").value="спагетти";gsRun()'); a.log(await a.ev('document.getElementById("gsRes").innerText.replace(/\\n/g," / ").slice(0,300)'));
};
