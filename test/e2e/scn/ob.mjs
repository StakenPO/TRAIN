export default async a => {
  await a.go(); await a.ev('localStorage.clear()'); await a.go();
  a.log('onboard?', await a.ev('JSON.stringify(S.onboard)'), 'tabs hidden', await a.ev('getComputedStyle(document.querySelector(".tabs")).display'));
  await a.shot('ob0');
  await a.click('[data-act=ob_next]'); a.log('msg:', await a.ev('document.getElementById("obMsg").innerText'));
  await a.type('#obName','Аня'); await a.click('[data-act=ob_goal][data-v=cut]'); a.log('name kept:', await a.ev('document.getElementById("obName").value'));
  await a.shot('ob0b');
  await a.click('[data-act=ob_next]'); await a.shot('ob1');
  await a.click('[data-act=ob_set][data-k=sex][data-v=f]');
  await a.type('#obAge','28'); await a.click('[data-act=ob_next]'); a.log('msg1:', await a.ev('document.getElementById("obMsg").innerText'));
  await a.type('#obH','168'); await a.type('#obW','64.5'); await a.click('[data-act=ob_next]');
  a.log('profile', await a.ev('JSON.stringify(S.profile)'));
  await a.shot('ob2');
  await a.click('[data-act=ob_steps][data-v="8500"]'); await a.click('[data-act=ob_set][data-k=trainings][data-v="3"]'); await a.click('[data-act=ob_next]');
  await a.shot('ob3');
  await a.click('[data-act=ob_done]');
  a.log('after done', await a.ev('JSON.stringify({ob:S.onboard,name:ROOT.accounts[ROOT.active].name,prods:S.products.length,days:S.train.days.length,w:S.weights,upd:ROOT.updatedAt>0,tab})'));
  await a.shot('today');
  for (const [m,t] of [['food','day'],['food','products'],['food','shop'],['train','workout'],['train','program'],['body','analytics']]) {
    await a.click(`[data-act=mode][data-v=${m}]`); const has = await a.ev(`!!document.querySelector('[data-act=tab][data-tab=${t}]')`); if (has) await a.click(`[data-act=tab][data-tab=${t}]`); await a.shot(`e_${m}_${t}`) }
};
