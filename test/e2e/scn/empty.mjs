export default async a => {
  await a.go(); await a.ev('localStorage.clear()'); await a.go();
  await a.click('[data-act=ob_goal][data-v=cut]'); await a.click('[data-act=ob_next]');
  await a.type('#obAge','25'); await a.type('#obH','180'); await a.type('#obW','85'); await a.click('[data-act=ob_next]');
  await a.click('[data-act=ob_next]'); await a.click('[data-act=ob_done]');
  for (const [m,t,x] of [['food','shop',''],['food','stock',''],['food','products',''],['food','cook',''],['food','stock','stView="plan"'],['train','history',''],['body','analytics',''],['body','weight',''],['body','calendar',''],['body','photos',''],['body','compare','']]) {
    await a.ev(`mode="${m}";tab="${t}";${x};render();window.scrollTo(0,0)`); await a.sleep(400); await a.shot(`e_${t}${x?'_plan':''}`, true) }
};
