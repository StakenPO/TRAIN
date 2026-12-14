import fs from 'node:fs';
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  await a.ev(`(()=>{const d=TR().days[0]; [50,55].forEach((w,i)=>TR().sessions.push({id:"s"+i,name:d.name,focus:d.focus,start:Date.now()-(3-i)*864e5,end:Date.now()-(3-i)*864e5+3600e3,date:dateKey,ex:[{name:d.ex[0].name,sets:[{w:String(w),reps:"8",done:true}]},{name:d.ex[1].name,sets:[{w:String(w+10),reps:"6",done:true}]}]})); commit()})()`);
  await a.ev('mode="train";tab="history";render()'); await a.sleep(400);
  a.log(await a.ev('[...document.querySelectorAll(".grp")].map(x=>x.innerText).join(" | ")'));
  await a.ev('document.querySelectorAll(".grp")[0].scrollIntoView()'); await a.shot('rec', false);
  await a.ev('mode="body";tab="calendar";render();scrollTo(0,0)'); await a.sleep(300); await a.shot('cal', false) };
