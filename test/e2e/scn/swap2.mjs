import fs from 'node:fs';
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  await a.ev(`(()=>{ST().items={}; const put=(c,g)=>{const id=P(c)?c:ensureProd(c); stSet(id,g,"t")};
    put("chicken",1500); put("c_basmati",1000); put("oil",500); put("veg",750); commit(); S.eaten.done=[]; wkReset(); buildWeek("home"); commit()})()`);
  a.log(await a.ev('wkIsos().slice(0,3).map(i=>DM(i)?DM(i).meals.map(m=>m.slot[0]+":"+m.dish+" "+m.name+" ["+m.items.map(it=>(P(it.pid)||{name:it.pid}).name.split(" ")[0]+Math.round(it.g)).join(",")+"]").join("\\n"):"—").join("\\n--\\n")'));
};
