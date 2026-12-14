import fs from 'node:fs';
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  for (let r=0;r<4;r++){
  await a.ev(`(()=>{ST().items={}; const put=(c,g)=>{const id=P(c)?c:ensureProd(c); stSet(id,g,"t")};
      put("tvorog",1500); put("ham",400); put("c_skyr",1000); put("c_spaghetti",500); put("c_basmati",1000); put("egg",1080); put("tuna",300); put("bread",750); put("chicken",2000); put("c_porkneck",1000); put("oil",1000);
      S.eaten.done=[]; wkReset(); buildWeek("home"); commit()})()`);
  a.log(await a.ev(`wkIsos().map(i=>{const dm=DM(i); if(!dm) return "—"; const g=id=>dm.meals.reduce((t,m)=>t+m.items.filter(it=>vkOf(it.pid)===id).reduce((x,it)=>x+num(it.g),0),0);
    const mx=Math.max(...dm.meals.map(m=>m.items.filter(it=>vkOf(it.pid)==="egg").reduce((x,it)=>x+num(it.g),0)));
    return "яиц "+Math.round(g("egg")/60)+"(макс "+Math.round(mx/60)+") творог+скир "+Math.round(g("tvorog")+g("c_skyr"))+" ккал "+Math.round(dm.meals.reduce((t,m)=>t+sumItems(m.items)[0],0))}).join(" | ")`));
  a.log(await a.ev('JSON.stringify(buildWeek.last)'));}
};
