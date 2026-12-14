import fs from 'node:fs';
export default async a => {
  await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  // 1 undo weight delete
  await a.click('[data-act=mode][data-v=body]'); await a.click('[data-act=tab][data-tab=analytics]');
  await a.ev('tab="weight";render()'); const n0=await a.ev('S.weights.length'); await a.click('[data-act=w_del]'); await a.sleep(100);
  a.log('w_del', n0, await a.ev('S.weights.length'), 'toast', await a.ev('document.getElementById("toast").innerText'));
  await a.click('[data-act=undo]'); a.log('after undo', await a.ev('S.weights.length'));
  // 2 save fail
  await a.ev('Storage.prototype._set=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){if(k==="ration_v2") throw new DOMException("q","QuotaExceededError"); return this._set(k,v)}');
  await a.ev('commit()'); a.log('warn shown', await a.ev('!!document.getElementById("saveWarn")')); await a.shot('savewarn', false);
  await a.ev('Storage.prototype.setItem=Storage.prototype._set; commit()'); a.log('warn gone', await a.ev('!document.getElementById("saveWarn")'));
  // 5 quick add
  await a.click('[data-act=mode][data-v=today]'); await a.ev('sheetExtra()'); await a.sleep(300); await a.shot('extra', false);
  await a.click('[data-act=x_quick]'); a.log('msg', await a.ev('document.getElementById("qMsg").innerText'));
  await a.type('#qK','600'); await a.type('#qP','30'); await a.click('[data-act=x_quick]'); a.log('extras', await a.ev('JSON.stringify(extrasToday().map(x=>[x.name,x.kcal,x.p]))'), await a.ev('document.getElementById("toast").innerText'));
  // 6 search
  await a.click('[data-act=td_add]'); await a.click('[data-act=gs_open]'); await a.type('#gsQ','кур'); await a.sleep(200); await a.shot('search', false);
  a.log('groups', await a.ev('[...document.querySelectorAll("#gsRes .grp")].map(x=>x.innerText).join(" | ")'));
  await a.type('#gsQ','скир'); await a.sleep(100); const had=await a.ev('S.products.length'); 
  if(await a.ev('!!document.querySelector("#gsRes [data-act=addcat]")')){await a.click('#gsRes [data-act=addcat]'); a.log('addcat', had, await a.ev('S.products.length'), 'still open', !(await a.ev('document.getElementById("sheet").hidden')))}
  await a.click('[data-act=close]'); await a.sleep(300);
  // 4 records: make a session, finish, then new session with heavier weight
  await a.click('[data-act=mode][data-v=train]'); await a.click('[data-act=tab][data-tab=workout]'); await a.click('[data-act=t_start]');
  await a.ev('(()=>{const A=TR().active; A.ex[0].sets[0].w="50"; A.ex[0].sets[0].reps="8"; A.ex[0].sets[0].done=true; commit()})()');
  await a.ev('(()=>{const A=TR().active; A.end=Date.now(); TR().sessions.push(A); TR().active=null; commit()})()');
  await a.click('[data-act=t_start]'); await a.ev('(()=>{const A=TR().active; A.ex[0].sets[0].w="55"; A.ex[0].sets[0].reps="6"; A.ex[0].sets[0].done=true; commit()})()');
  a.log('pr pill', await a.ev('document.querySelector(".exhint .pill.ok")?.innerText')); await a.shot('active_pr', false);
  await a.ev('(()=>{const A=TR().active; A.end=Date.now(); TR().sessions.push(A); TR().active=null; commit()})()');
  await a.click('[data-act=tab][data-tab=history]'); await a.shot('history');
};
