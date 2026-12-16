/* RATIO 2 — движение. Данных не читает и не меняет: получает экран до и после перерисовки и показывает разницу.
   Правила: 150–350 мс, только transform и opacity, ничего не ждёт анимацию. При «уменьшении движения» всё меняется сразу. */
(function(){
"use strict";
const calm=()=>matchMedia("(prefers-reduced-motion: reduce)").matches, EASE="cubic-bezier(.2,.8,.2,1)", OUT="cubic-bezier(.4,0,1,1)";
const seen=r=>r.width>0&&r.bottom>-80&&r.top<innerHeight+80;
const play=(el,k,o)=>{try{return el.animate(k,Object.assign({duration:260,easing:EASE},o))}catch(e){return null}};
const keyed=root=>[...root.querySelectorAll("[data-key]")];

// до перерисовки: где стояли строки
function before(root){if(calm()) return null; const m=new Map(); keyed(root).forEach(e=>{const r=e.getBoundingClientRect(); if(seen(r)) m.set(e.dataset.key,{r,e,c:e.querySelector(".cb")?e.cloneNode(true):null})}); return {m,y:scrollY}}
// после: оставшиеся строки доезжают на новое место, купленная строка отмечается и гаснет
function after(root,b,fx){if(!b||calm()) return; const now=new Map(keyed(root).map(e=>[e.dataset.key,e]));
  if(fx){const el=root.querySelector("[data-fx]"); if(el) slide(el,fx); return}
  let n=0; b.m.forEach((o,k)=>{const e=now.get(k); if(e){if(n>24) return; const r=e.getBoundingClientRect(), dy=o.r.top-r.top; if(Math.abs(dy)>2&&Math.abs(dy)<innerHeight&&seen(r)){n++; play(e,[{transform:`translateY(${dy}px)`},{transform:"none"}],{duration:300})} else if(o.c&&!seen(r)) ghost(o)} else if(o.c) ghost(o)});
  now.forEach((e,k)=>{if(!b.m.has(k)&&e.matches(".ml")&&seen(e.getBoundingClientRect())) play(e,[{opacity:0,transform:"scale(.97)"},{opacity:1,transform:"none"}])})}
function ghost(o){const g=o.c, cb=g.querySelector(".cb"); g.removeAttribute("data-key"); g.querySelectorAll("[id]").forEach(x=>x.removeAttribute("id")); g.setAttribute("aria-hidden","true"); g.inert=true; g.classList.add("on"); if(cb) cb.setAttribute("aria-pressed","true");
  const w=document.createElement("div"); w.className="fly"; w.style.cssText=`left:${o.r.left}px;top:${o.r.top}px;width:${o.r.width}px;height:${o.r.height}px`; w.append(g); document.getElementById("fx").append(w);
  const a=play(w,[{opacity:1,transform:"none"},{opacity:1,transform:"none",offset:.35},{opacity:0,transform:"translateX(1.5rem)"}],{duration:340}); if(a) a.onfinish=a.oncancel=()=>w.remove(); else w.remove()}
const slide=(el,d)=>play(el,[{opacity:0,transform:d==="l"?"translateX(-1.6rem)":d==="r"?"translateX(1.6rem)":"translateY(.5rem)"},{opacity:1,transform:"none"}],{duration:280});
// новый экран: вперёд — справа, назад — слева, раздел — мягко снизу
let entT=0;
function enter(root,dir){root.dataset.dir=dir||"tab"; root.classList.remove("in"); void root.offsetWidth; root.classList.add("in"); clearTimeout(entT); entT=setTimeout(()=>root.classList.remove("in"),1300)}
// фото проявляются по мере загрузки
function photos(root){if(calm()) return; root.querySelectorAll("img").forEach(i=>{if(i.complete||i.dataset.ld) return; i.dataset.ld="1"; i.classList.add("ld"); const f=()=>{i.classList.remove("ld")}; i.addEventListener("load",f,{once:true}); i.addEventListener("error",f,{once:true})})}
// итог большого дела: знак поверх экрана, нажатиям не мешает
function done(text){const h=document.getElementById("fx"); if(!h) return; const d=document.createElement("div"); d.className="donefx"; d.setAttribute("aria-hidden","true"); d.innerHTML=`<div><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" pathLength="1"/><path d="m20 33 8.5 8.5L45 24" pathLength="1"/></svg><b></b></div>`; d.querySelector("b").textContent=text; h.append(d); setTimeout(()=>d.remove(),calm()?700:1250)}

/* График веса: палец или мышь показывает ближайшее взвешивание */
function probe(e){const s=e.target.closest&&e.target.closest(".lin"); if(!s||!s.dataset.p) return; const P=JSON.parse(s.dataset.p), r=s.getBoundingClientRect(), vw=s.viewBox.baseVal.width, x=(e.clientX-r.left)/r.width*vw; let q=P[0]; P.forEach(p=>{if(Math.abs(p[0]-x)<Math.abs(q[0]-x)) q=p});
  const g=s.querySelector(".pr"); if(!g) return; g.removeAttribute("hidden"); g.setAttribute("transform",`translate(${q[0]},0)`); g.querySelector("circle").setAttribute("cy",q[1]); const t=g.querySelector("text"); t.textContent=q[2]; t.setAttribute("text-anchor",q[0]<60?"start":q[0]>vw-60?"end":"middle")}
document.addEventListener("pointerdown",probe); document.addEventListener("pointermove",e=>{if(e.pointerType!=="touch"||e.buttons) probe(e)});
window.MO={before,after,enter,photos,done,slide,calm};
})();
