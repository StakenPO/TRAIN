// Этап 0A в приложении: меню на день и на неделю собираются в пределах ролей ингредиентов,
// а неподходящее блюдо называется, а не раздувается.
import fs from 'node:fs';
export default async a => {
  await a.go(); await a.ev(`localStorage.setItem("ration_v2", ${JSON.stringify(fs.readFileSync(process.env.SEED,'utf8'))})`); await a.go();
  // проверка граммов всех меню на 7 дней по ролям (те же правила, что в test/plan.test.js)
  const check = `(()=>{const bad=[]; wkIsos().forEach(iso=>{const dm=DM(iso); if(!dm) return; dm.meals.forEach(m=>{const d=dishById(m.dish); if(!d||!d.items) return;
      m.items.forEach(it=>{const p=P(it.pid), cid=p&&p.catId?p.catId:it.pid, base=d.items.find(([c])=>c===cid||c===it.pid); if(!base) return;
        const x=srcOf(cid)||p, role=MENU.roleOf(cid,x), hi=MENU.ROLE_LIM[role][1], u=MENU.UNITS[cid], st=u&&u.pc?u.pc*u.step:u&&u.sp?u.sp[0]:5;
        if(num(it.g)>base[1]*hi+st+0.01) bad.push(iso+" "+m.name+": "+cid+" "+it.g+" г ×"+(num(it.g)/base[1]).toFixed(2)+" > ×"+hi)})})}); return bad})()`;
  for (const mode of ['var','eco']) {
    await a.ev(`(()=>{wkReset(); SH().wkMode="${mode}"; buildWeek("${mode}"); commit()})()`);
    const bad = await a.ev(check), n = await a.ev('wkIsos().filter(i=>DM(i)).length');
    a.log(`неделя ${mode}: дней с меню ${n}, нарушений пределов ${bad.length}, не подходит: ${await a.ev('(buildWeek.unfit||[]).length')}`);
    a.ok(n === 7, `неделя ${mode}: собрано ${n} дней из 7`); a.ok(!bad.length, `неделя ${mode}: ${bad.slice(0,3).join("; ")}`);
    // калории дней в разумных пределах от нормы
    const dev = await a.ev(`wkIsos().map(iso=>{const d=wdOf(iso), T=dayTarget(d).kcal, k=DM(iso).meals.reduce((t,m)=>t+sumItems(m.items)[0],0)+(iso===isoToday()?factToday()[0]:0); return Math.round(k-T)})`);
    a.log('  отклонение дней, ккал:', dev.join(', '));
    a.ok(dev.every(x => Math.abs(x) <= 150) || (await a.ev('(buildWeek.unfit||[]).length')) > 0, `неделя ${mode}: большой промах без пометки`);
  }
  // меню на день: черновик показывает пометку «не подходит», когда блюдо закреплено против нормы (пицца на перекус)
  const snack = await a.ev('(S.slots.find(s=>/snack|late/.test(s.key))||S.slots[S.slots.length-1]).key');
  await a.ev(`(()=>{dmHome=false; dmBuild(todayIdx,{"${snack}":"pm40"}); sheetDmDraft()})()`); await a.sleep(300);
  const hint = await a.ev('[...document.querySelectorAll(".sheet .hint.warn")].map(x=>x.innerText).join(" | ")');
  a.log('черновик с пиццей на перекус:', hint.slice(0,160));
  a.ok(/не подходит под норму/.test(hint), 'нет пометки «не подходит под норму» для пиццы на перекус');
  await a.shot('draft_unfit', false);
  // тост после сборки недели не ломается
  await a.ev('closeSheet(); mode="food"; tab="day"; render()'); await a.sleep(200);
  a.ok(await a.ev('document.documentElement.scrollWidth<=innerWidth'), 'горизонтальная прокрутка');
};
