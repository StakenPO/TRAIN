import fs from 'node:fs';
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  await a.ev(`(()=>{const [f]=lastWeek(); for(let k=0;k<7;k++){const d=isoAdd(f,k); S.dayLog=S.dayLog||{}; S.dayLog[d]={k:1900+k*20,p:160+k,f:60,c:180,tk:1969,tp:170,n:4,of:4,ex:0}}
    for(const k of [0,2,4]){const t=pDate(isoAdd(f,k)).getTime()+18*36e5; TR().sessions.push({id:"s"+k,start:t,end:t+36e5,date:isoAdd(f,k),name:"T",ex:[]})}
    S.weights=[{date:isoAdd(f,-3),w:86.2},{date:isoAdd(f,1),w:85.9},{date:isoAdd(f,5),w:85.6}];
    S.spend=[{iso:isoAdd(f,1),sum:62.22,n:9}]; commit()})()`);
  await a.go(); await a.ev('mode="today";render()'); await a.sleep(300); await a.shot('today', true);
  a.log('card', await a.ev('(document.querySelector("[data-key=wks]")||{}).innerText'));
  await a.ev('mode="body";tab="analytics";anP=AN_P[AN_P.length-1][0];render()'); await a.sleep(200);
  a.log('spend', await a.ev('document.getElementById("view").innerText.includes("Траты на еду")'));
  await a.ev("mode=\"today\";tab=\"today\";render()"); await a.click("[data-act=wks_hide]"); a.log('hidden', await a.ev('!document.querySelector("[data-key=wks]")'));
};
