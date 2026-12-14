import fs from 'node:fs';
export default async a => {
  await a.go(); await a.ev('localStorage.clear()'); await a.go();
  await a.type('#obName','Тест'); await a.click('[data-act=ob_goal][data-v=cut]'); await a.click('[data-act=ob_next]');
  await a.type('#obAge','25'); await a.type('#obH','180'); await a.type('#obW','85'); await a.click('[data-act=ob_next]');
  await a.click('[data-act=ob_next]'); await a.click('[data-act=ob_start][data-v=tpl]'); await a.click('[data-act=ob_done]');
  await a.ev(`(()=>{for(let i=30;i>0;i--){const d=new Date();d.setDate(d.getDate()-i);S.weights.push({date:isoOf(d),w:+(86-i*0.05+Math.sin(i)*0.4).toFixed(1)})} S.eaten.done.push("breakfast"); commit()})()`);
  fs.writeFileSync(process.env.SEEDOUT, await a.ev('localStorage.getItem("ration_v2")'));
};
