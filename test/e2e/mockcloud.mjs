// Подмена облака claude.use("db") для сценариев: документы по пути в localStorage той же страницы.
// Основной документ (…/state) — ключ mock_cloud (как раньше), остальные — mock_doc:<путь>.
// Включается ключом mock_on; mock_down — «нет связи»: чтение и запись падают с ошибкой. Счётчик записей документов, кроме основного, — mock_sets.
export const CLOUD = `(()=>{ if(!localStorage.getItem("mock_on")) return;
  const key=p=>/\\/state$/.test(p)?"mock_cloud":"mock_doc:"+p, down=()=>{if(localStorage.getItem("mock_down")) throw new Error("offline")};
  window.claude={use:async n=>n==="db"?{doc:p=>({get:async()=>{down(); const t=localStorage.getItem(key(p)); return {exists:!!t,data:()=>JSON.parse(t)}},
    set:async v=>{down(); localStorage.setItem(key(p),JSON.stringify(v)); if(key(p)!=="mock_cloud") localStorage.setItem("mock_sets",String(+(localStorage.getItem("mock_sets")||0)+1))}})}:{id:async()=>"u-test"}}})()`;
