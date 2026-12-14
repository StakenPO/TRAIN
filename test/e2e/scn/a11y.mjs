const AUDIT = `(()=>{const out=[];
 const txt=e=>{let t=""; e.childNodes.forEach(n=>{if(n.nodeType===3) t+=n.textContent; else if(n.nodeType===1&&n.getAttribute("aria-hidden")!=="true") t+=txt(n)+(n.tagName==="IMG"?(n.alt||""):"")}); return t};
 const name=e=>(e.getAttribute("aria-label")||"").trim()||(e.getAttribute("title")||"").trim()||txt(e).replace(/\\s+/g," ").trim();
 const vis=e=>e.offsetParent!==null||getComputedStyle(e).position==="fixed";
 document.querySelectorAll('button,a,[role=button],[data-act]:not(input):not(select):not(label)').forEach(e=>{if(!vis(e)) return; const n=name(e); if(!n||/^[✕✓↺+−×·…<>]$/.test(n)) out.push("BTN "+(e.dataset.act||e.tagName)+" ["+n+"] "+e.outerHTML.slice(0,90))});
 document.querySelectorAll('input:not([type=hidden]),select,textarea').forEach(e=>{if(!vis(e)&&e.type!=="checkbox") return; const lab=(e.id&&document.querySelector('label[for="'+e.id+'"]'))||e.closest("label"); const n=(e.getAttribute("aria-label")||"")||(lab?txt(lab).trim():""); if(!n) out.push("INPUT "+(e.id||e.dataset.tw||e.className)+" ph="+(e.placeholder||"")+" "+e.outerHTML.slice(0,90))});
 document.querySelectorAll('img').forEach(e=>{if(!e.hasAttribute("alt")) out.push("IMG "+e.outerHTML.slice(0,80))});
 return [...new Set(out)]})()`;
export default async a => {
  await a.go(); await a.ev('localStorage.clear()'); await a.go();
  const seen = new Set(); const rep = async where => { const r = await a.ev(AUDIT); r.forEach(x => { if (!seen.has(x)) { seen.add(x); a.log(where.padEnd(18), x) } }) };
  await rep('ob0'); await a.click('[data-act=ob_goal][data-v=cut]'); await a.click('[data-act=ob_next]'); await rep('ob1');
  await a.type('#obAge','25'); await a.type('#obH','180'); await a.type('#obW','85'); await a.click('[data-act=ob_next]'); await rep('ob2');
  await a.click('[data-act=ob_next]'); await rep('ob3'); await a.click('[data-act=ob_start][data-v=tpl]'); await a.click('[data-act=ob_done]');
  await a.ev(`(()=>{for(let i=10;i>0;i--){const d=new Date();d.setDate(d.getDate()-i);S.weights.push({date:isoOf(d),w:85+Math.sin(i)})} commit()})()`);
  const screens = [['today',''],['food','day'],['food','products'],['food','dishes'],['food','shop'],['food','stock'],['train','workout'],['train','program'],['train','history'],['body','analytics'],['body','weight'],['body','calendar'],['body','photos'],['body','compare']];
  for (const [m,t] of screens) { await a.click(`[data-act=mode][data-v=${m}]`); if (t) { const h = await a.ev(`!!document.querySelector('[data-act=tab][data-tab=${t}]')`); if (h) await a.click(`[data-act=tab][data-tab=${t}]`) } await rep(m+'/'+t) }
  await a.click('[data-act=profile]'); await rep('profile');
  for (const p of ['goal','body','food','calc','acc','remind','look','backup']) { await a.click(`[data-act=gpage][data-p=${p}]`); await rep('g/'+p); await a.click('[data-act=gback]') }
  await a.click('[data-act=back]');
  await a.click('[data-act=mode][data-v=today]'); await a.click('[data-act=td_add]'); await rep('sheet add'); await a.click('[data-act=close]'); await a.sleep(300);
  await a.click('[data-act=mode][data-v=food]'); await a.click('[data-act=tab][data-tab=day]'); await a.click('[data-act=item]'); await rep('sheet item'); await a.click('[data-act=close]'); await a.sleep(300);
  await a.click('[data-act=add]'); await rep('sheet addprod'); await a.click('[data-act=close]'); await a.sleep(300);
  await a.click('[data-act=mode][data-v=train]'); await a.click('[data-act=tab][data-tab=workout]'); await a.click('[data-act=t_start]'); await rep('active'); 
};
