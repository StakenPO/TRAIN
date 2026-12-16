/* RATIO 2 — общие детали интерфейса: значки, фото, кольцо, переключатели, строки. Данных не читает. */
(function(){
"use strict";
const I={
  home:'<path d="M4 11.2 12 4.5l8 6.7V19a1.5 1.5 0 0 1-1.5 1.5H15V15a3 3 0 0 0-6 0v5.5H5.5A1.5 1.5 0 0 1 4 19z"/>',
  ration:'<path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0zM8 21h8"/><path d="M8.5 8c0-1.4 1-1.4 1-3M12 8c0-1.4 1-1.4 1-3M15.5 8c0-1.4 1-1.4 1-3"/>',
  shop:'<path d="M3.5 5h2.2l1.9 10.2a1.8 1.8 0 0 0 1.8 1.5h7.7a1.8 1.8 0 0 0 1.8-1.4L20.5 8.5H6.4"/><circle cx="10" cy="20" r="1"/><circle cx="17" cy="20" r="1"/>',
  user:'<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>',
  back:'<path d="M14.5 5.5 8 12l6.5 6.5"/>', chev:'<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>', check:'<path d="m5.5 12.5 4.2 4.2 8.8-9.2"/>',
  heart:'<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  cal:'<rect x="4" y="5.5" width="16" height="15" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  more:'<circle cx="6" cy="12" r="1.1"/><circle cx="12" cy="12" r="1.1"/><circle cx="18" cy="12" r="1.1"/>',
  search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  filt:'<path d="M4 7.5h9M17.5 7.5H20M4 16.5h2.5M11 16.5h9"/><circle cx="15.2" cy="7.5" r="2.2"/><circle cx="8.8" cy="16.5" r="2.2"/>',
  swap:'<path d="M7 4v15M7 4 3.5 7.5M7 4l3.5 3.5M17 20V5M17 20l3.5-3.5M17 20l-3.5-3.5"/>',
  rep:'<path d="M4.5 11a7.5 7.5 0 0 1 13-4.3L20 9M20 4v5h-5M19.5 13a7.5 7.5 0 0 1-13 4.3L4 15M4 20v-5h5"/>',
  trash:'<path d="M5 7h14M10 7V5h4v2M7 7l.8 12.5h8.4L17 7"/>',
  lock:'<rect x="5.5" y="11" width="13" height="9" rx="2.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
  book:'<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v18H7.5A2.5 2.5 0 0 1 5 18.5zM5 18.5A2.5 2.5 0 0 1 7.5 16H19"/>',
  pot:'<path d="M4.5 10h15v7a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3zM2.5 12h2M19.5 12h2M9 6.5c0-1.4 1-1.4 1-3M14 6.5c0-1.4 1-1.4 1-3"/>',
  spark:'<path d="m12 3.5 2 6.5 6.5 2-6.5 2-2 6.5-2-6.5-6.5-2 6.5-2z"/>',
  chart:'<path d="M4 20h16M7 16.5v-5M12 16.5V6M17 16.5v-8"/>',
  weight:'<rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M8 10a4.5 4.5 0 0 1 8 0M12 11l1.5-2"/>',
  gym:'<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  box:'<path d="M3 5.5h18V9H3zM4.2 9l1.1 10a1.5 1.5 0 0 0 1.5 1.3h10.4a1.5 1.5 0 0 0 1.5-1.3L19.8 9M9.5 13h5"/>',
  bell:'<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 21h4"/>', save:'<path d="M12 4v10M8 10.5l4 4 4-4M5 17v2.5h14V17"/>',
  users:'<circle cx="9" cy="9" r="3.2"/><path d="M3 19.5a6 6 0 0 1 12 0M15.5 6.2a3 3 0 0 1 0 5.6M17 14.5a6 6 0 0 1 4 5"/>',
  edit:'<path d="m5 19 1-4L16.5 4.5l3 3L9 18zM14.5 6.5l3 3"/>', sliders:'<path d="M6 4v7M6 15v5M12 4v3M12 11v9M18 4v9M18 17v3M4 13h4M10 9h4M16 15h4"/>',
  calc:'<rect x="5" y="3.5" width="14" height="17" rx="3"/><path d="M8.5 7.5h7M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/>',
  cam:'<rect x="3.5" y="7" width="17" height="12.5" rx="3"/><path d="m8.5 7 1.3-2.5h4.4L15.5 7"/><circle cx="12" cy="13" r="3.2"/>',
  leaf:'<path d="M5.5 18C4 10 9 5 19.5 4.5 20 15 14.5 20 5.5 18zM4 20.5c2-5 5.5-8.5 10-10.5"/>',
  fridge:'<rect x="5.5" y="3" width="13" height="18" rx="2.5"/><path d="M5.5 10h13M9 6v1.5M9 13v3"/>',
  scan:'<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M8 8.5v7M12 8.5v7M16 8.5v7"/>',
  old:'<path d="M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5M12 8v4.5l3 1.8"/>', warn:'<path d="M12 4 3 19.5h18zM12 10v4.5M12 17h.01"/>'};
const D={meat:'<path d="M14.5 4.5c3.5 0 5.5 2.5 5.5 5.3 0 4-4.5 6.2-8 6.2-1.5 0-2 .7-3 1.8-1.3 1.5-3.3 1.5-4.2.5s-.8-2.8.7-4c1-.9 1.7-1.5 1.7-3 0-3.6 3.3-6.8 7.3-6.8z"/><circle cx="14.5" cy="9.5" r="2"/>',
  fish:'<path d="M3.5 12c3-4.5 8.5-6 13-2.5L20.5 7v10l-4-2.5C12 18 6.5 16.5 3.5 12zM8 11.5h.01"/>', dairy:'<path d="M8.5 3.5h7M9.5 3.5V7L7 11v8a1.5 1.5 0 0 0 1.5 1.5h7A1.5 1.5 0 0 0 17 19v-8l-2.5-4V3.5M7 13h10"/>', veg:I.leaf,
  grain:'<path d="M12 21V9M12 9c-3-1-3-4 0-6 3 2 3 5 0 6zM12 14c-3 .5-5-1-5-4 3 0 5 1 5 4zM12 14c3 .5 5-1 5-4-3 0-5 1-5 4zM12 19c-3 .5-5-1-5-4 3 0 5 1 5 4zM12 19c3 .5 5-1 5-4-3 0-5 1-5 4z"/>',
  frozen:'<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5"/>', pantry:'<path d="M8 3.5h8V7H8zM7 7h10v12a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19zM7 11h10M7 16h10"/>', other:I.box};
const nb=" ";
const ico=(n,c)=>`<svg class="i${c?" "+c:""}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const dico=k=>`<span class="dico ${k}" aria-hidden="true"><svg class="i" viewBox="0 0 24 24">${D[k]||D.other}</svg></span>`;
const cap=t=>t?t[0].toUpperCase()+t.slice(1):"", k0=v=>String(r(v)).replace(/\B(?=(\d{3})+(?!\d))/g,nb), d1=v=>String(Math.round(v*10)/10).replace(".",",");
const K={wrap:'<path d="M8 3.5h8a2.5 2.5 0 0 1 2.5 2.5L16 20a1.5 1.5 0 0 1-1.5 1h-5A1.5 1.5 0 0 1 8 20L5.5 6A2.5 2.5 0 0 1 8 3.5zM6.5 11l11-3M7.5 16.5l9.4-2.6"/>',pasta:'<path d="M8 3v5.5a4 4 0 0 0 8 0V3M12 3v18M4.5 15.5c2 2 4 2 5 0M14.5 15.5c1 2 3 2 5 0"/>',
  bake:'<path d="M4 9.5h16l-1.3 8a2 2 0 0 1-2 1.5H7.3a2 2 0 0 1-2-1.5zM2.5 9.5h19M7 9.5c0-5 10-5 10 0M9 13.5v2M12 13.5v2M15 13.5v2"/>',breakfast:'<path d="M12 4c5.5 0 8.5 3 8.5 7.5S17.5 20 13 19.5 3.5 18 3.5 12 7 4 12 4z"/><circle cx="12" cy="11.5" r="3.2"/>',meat:D.meat,fish:D.fish,salad:I.leaf,bowl:I.ration};
const photo=(f,c,eager,k)=>`<span class="pho${c?" "+c:""}${!f&&K[k]?" k-"+k:""}">${f?`<img src="${esc(f)}" alt="" decoding="async"${eager?"":' loading="lazy"'}>`:K[k]?`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${K[k]}</svg>`:ico("ration")}</span>`;
const ring=(p,size,over)=>{const R=42, L=2*Math.PI*R, v=Math.max(0,Math.min(1,p||0)), t=r((p||0)*100); return `<span class="rng${over?" over":""}${v?"":" z"}" style="--s:${size}" role="img" aria-label="${t} % нормы"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${R}"/><circle class="v" cx="50" cy="50" r="${R}" stroke-dasharray="${L.toFixed(1)}" style="stroke-dashoffset:${(L*(1-v)).toFixed(1)}"/></svg><b class="num">${t}%</b></span>`};
// переключение вида — черта под словом, выбор варианта — подложка; отметка едет за выбранным
const TABSEG=["seg","span","per","old","shd"];
const seg=(name,opts,cur)=>{const i=opts.findIndex(([v])=>String(v)===String(cur)); return `<div class="sg${TABSEG.includes(name)?" vw":""}${i<0?" no":""}" style="--n:${opts.length};--i:${Math.max(0,i)}" role="group">${opts.map(([v,l])=>`<button data-n="${name}" data-v="${v}" aria-pressed="${String(v)===String(cur)}">${l}</button>`).join("")}</div>`};
const step=(n,v,label,o)=>`<div class="stp"><button data-n="${n}" data-d="-1" aria-label="Меньше: ${label}"${o&&o.min?" disabled":""}>${ico("minus")}</button><b aria-live="polite">${v}</b><button data-n="${n}" data-d="1" aria-label="Больше: ${label}"${o&&o.max?" disabled":""}>${ico("plus")}</button></div>`;
const kbju=m=>`<div class="nu"><span class="k"><b class="num">${k0(m[0])}</b>ккал</span><span class="p"><b class="num">${r(m[1])}${nb}г</b>белки</span><span class="f"><b class="num">${r(m[2])}${nb}г</b>жиры</span><span class="c"><b class="num">${r(m[3])}${nb}г</b>углев.</span></div>`;
const row=(icon,t,sub,attr)=>`<button class="ln" ${attr}>${ico(icon)}<span class="tx"><b>${t}</b>${sub?`<small>${sub}</small>`:""}</span>${ico("chev","ch")}</button>`;
const head=(t,right,sub)=>`<header class="hd"><div><h1>${t}</h1>${sub?`<p>${sub}</p>`:""}</div>${right||""}</header>`;
const bar=(t,right)=>`<header class="bk"><button class="rb" data-n="back" aria-label="Назад">${ico("back")}</button><h1>${t}</h1>${right||"<span></span>"}</header>`;
const empty=(ic,t,s,b)=>`<section class="em">${ico(ic)}<b>${t}</b><p>${s}</p>${b||""}</section>`;
const find=(id,ph,label)=>`<label class="sr">${ico("search")}<input id="${id}" type="search" placeholder="${ph}" autocomplete="off" enterkeyhint="search" aria-label="${label||ph}"></label>`;
window.UI={ico,dico,cap,k0,d1,nb,photo,ring,seg,step,kbju,row,head,bar,empty,find};
})();
