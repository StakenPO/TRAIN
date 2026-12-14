import fs from 'node:fs';
// Аудит подбора меню: много прогонов, собираем все странности
export default async a => { await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  const res = await a.ev(`(()=>{
    const iss={}, ex={}; const hit=(k,msg)=>{const sk=k+" @"+String(msg).split(/[\/ ]/)[0]; iss[sk]=(iss[sk]||0)+1; (ex[k]=ex[k]||[]).length<4&&ex[k].push(msg)};
    const nm=pid=>{const p=P(pid)||srcOf(pid); return p?ruOf(p).split(" (")[0]:pid};
    const kc=(pid,g)=>{const p=P(pid)||srcOf(pid); return p?p.kcal*g/100:0};
    const checkDay=(iso,label,stock)=>{const dm=DM(iso); if(!dm){hit("нет меню",label); return}
      const d=wdOf(iso), T=dayTarget(d); const tot=[0,0]; const per={}; const mains=[]; const names=[];
      const done=iso===isoToday()?S.eaten.done:[];
      dm.meals.forEach(m=>{ if(done.includes(m.slot)) return; const mk=m.items.reduce((t,it)=>t+kc(it.pid,num(it.g)),0), mp=sumItems(m.items)[1];
        tot[0]+=mk; tot[1]+=mp; names.push(m.name);
        const si=S.slots.findIndex(s=>s.key===m.slot), sh=slotShares(d)[si]||0.25;
        if(mk>T.kcal*sh*1.9&&mk>500) hit("приём сильно больше доли",label+" "+m.slot+" "+m.name+" "+Math.round(mk)+" при доле "+Math.round(T.kcal*sh));
        if(mk<T.kcal*sh*0.45) hit("приём слишком маленький",label+" "+m.slot+" "+m.name+" "+Math.round(mk)+" при доле "+Math.round(T.kcal*sh));
        m.items.forEach(it=>{const g=num(it.g); if(!(g>0)||!isFinite(g)) hit("0/NaN граммов",label+" "+m.name+" "+nm(it.pid)+" "+it.g);
          const cap=maxGOf(it.pid); if(g>cap*1.1) hit("порция выше потолка",label+" "+m.name+": "+nm(it.pid)+" "+Math.round(g)+" г (потолок "+cap+")");
          if(cap===Infinity&&g>450) hit("огромная порция без потолка",label+" "+m.name+": "+nm(it.pid)+" "+Math.round(g)+" г");
          const k=vkOf(it.pid); per[k]=(per[k]||0)+g});
        const mn=m.items.slice().sort((x,y)=>sumItems([y])[1]-sumItems([x])[1])[0]; if(mn) mains.push(vkOf(mn.pid))});
      Object.entries(per).forEach(([k,g])=>{const lim=dayMaxGOf(k); if(g>lim*1.1) hit("за день больше лимита",label+": "+nm(k)+" "+Math.round(g)+" г (лимит "+lim+")");
        if(lim===Infinity&&g>700) hit("за день очень много одного продукта",label+": "+nm(k)+" "+Math.round(g)+" г")});
      const dup=names.filter((n,i)=>names.indexOf(n)!==i); if(dup.length) hit("одно блюдо дважды в день",label+": "+dup.join(","));
      const md=mains.filter((n,i)=>mains.indexOf(n)!==i); if(md.length) hit("главный продукт дважды в день",label+": "+md.map(nm).join(",")+" | "+names.join(" / "));
      const ate=iso===isoToday()?factToday():[0,0]; const tk=T.kcal, full=tot[0]+ate[0];
      if(!stock&&Math.abs(full-tk)>tk*0.08) hit("ккал дня мимо нормы >8%",label+": "+Math.round(full)+" / "+Math.round(tk));
      if(stock&&full<tk*0.85) hit("(запасы) день недобран",label+": "+Math.round(full)+" / "+Math.round(tk));
      if(!stock&&tot[1]+ate[1]<T.p*0.85) hit("белка мало <85%",label+": "+Math.round(tot[1]+ate[1])+" / "+Math.round(T.p));
      return per};
    const seeds=[
      {}, // без запасов
      {tvorog:1500,ham:400,c_skyr:1000,c_spaghetti:500,c_basmati:1000,egg:1080,tuna:300,bread:750,chicken:2000,c_porkneck:1000,oil:1000},
      {chicken:1000,c_basmati:1000,egg:600,c_oats:500,c_skyr:500,oil:500},
      {egg:1800,bread:500,c_quark:1500,c_oats:1000},
      {c_turkey:1500,c_potato:2500,c_broccoli:1000,c_quark:1000,c_banana:1000,oil:500}];
    const putAll=obj=>{ST().items={}; Object.entries(obj).forEach(([c,g])=>{if(!CATALOG.find(x=>x.id===c)) return; const id=P(c)?c:ensureProd(c); stSet(id,g,"t")})};
    const kcalT=[S.profile.kcal];
    let runs=0;
    seeds.forEach((sd,si)=>{ putAll(sd); const stockOn=Object.keys(sd).length>0;
      for(const mode of stockOn?["home","eco","var"]:["eco","var"]) for(let r=0;r<3;r++){
        S.eaten.done=[]; wkReset(); buildWeek(mode); runs++;
        // проверка расхода запасов в режиме home
        const used={};
        wkIsos().forEach((iso,k)=>{const per=checkDay(iso,"s"+si+"/"+mode+"/д"+k,mode==="home"); if(mode==="home"&&per) Object.entries(per).forEach(([kk,g])=>used[kk]=(used[kk]||0)+g)});
        if(mode==="home") Object.entries(used).forEach(([k,g])=>{const have=Object.keys(ST().items).filter(id=>vkOf(id)===k).reduce((t,id)=>t+stG(id),0); if(g>have*1.05+10) hit("(запасы) неделя ест больше, чем есть",nm(k)+" "+Math.round(g)+" из "+Math.round(have))});
      }
      // меню на день: обычное и «из того, что дома»
      for(const h of stockOn?[false,true]:[false]) for(let r=0;r<4;r++){ dmHome=h; const d=wdOf(isoAdd(isoToday(),1+r)); const res=dmBuild(d); if(!res){hit("меню дня не собралось","s"+si+(h?"/дома":"")); continue} const iso=isoAdd(isoToday(),1+r); dmStore(iso,res); checkDay(iso,"s"+si+"/день"+(h?"/дома":"")+r,h); runs++}
      dmHome=false;
    });
    return JSON.stringify({runs,iss,ex},null,1)})()`);
  a.log(res);
};
