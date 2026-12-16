/* RATIO 2 — подключение прежнего движка.
   Расчёты, данные, миграции, запасы, покупки и готовка живут в одном месте — в index.html. Новая версия не копирует их,
   а берёт тот же самый скрипт и выполняет его на своей странице: функции и данные (S, ROOT) одни и те же.
   Прежние стили кладутся в слой legacy: любое правило новой версии сильнее. */
(function(){
"use strict";
const MODULES=["menu.js","products.js","recipes.js","library.js","stock.js","prep.js","planner.js","week.js"];
const load=src=>new Promise((ok,no)=>{const s=document.createElement("script"); s.src=src; s.async=false; s.onload=ok; s.onerror=()=>no(new Error("не загрузился "+src)); document.head.appendChild(s)});
async function start(){
  const [html]=await Promise.all([fetch("index.html",{cache:"no-cache"}).then(r=>{if(!r.ok) throw new Error("движок: "+r.status); return r.text()})].concat(MODULES.map(load)));
  const doc=new DOMParser().parseFromString(html,"text/html");
  const css=[...doc.querySelectorAll("style")].map(s=>s.textContent).join("\n");
  // самый большой встроенный скрипт — это и есть движок; регистрация sw.js — отдельный маленький
  const code=[...doc.querySelectorAll("script:not([src])")].map(s=>s.textContent).sort((a,b)=>b.length-a.length)[0]||"";
  if(!code.includes("function commit(")||!code.includes("function useRoot(")) throw new Error("движок: скрипт не найден");
  const st=document.createElement("style"); st.textContent="@layer legacy{\n"+css+"\n}"; document.head.prepend(st);
  window.__STANDALONE__=true;
  const s=document.createElement("script"); s.textContent=code+"\n;window.__ENGINE__=true;"; document.head.appendChild(s);
  if(!window.__ENGINE__) throw new Error("движок не запустился");
}
window.ENGINE={start,load};
})();
