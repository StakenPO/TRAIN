// Этап 0B: версия схемы, миграции, резервные копии (все аккаунты / один), импорт старых форматов, возврат копии.
import fs from 'node:fs';
export default async a => {
  const SEED = fs.readFileSync(process.env.SEED, 'utf8'); // данные v47: без номера схемы
  const OLD = process.env.OLDBK ? fs.readFileSync(process.env.OLDBK, 'utf8') : null; // необязательно: настоящая старая копия (локально, не в репозитории)
  const facts = `JSON.stringify(Object.fromEntries(Object.entries(ROOT.accounts).map(([id,x])=>[id,stateFacts(x.state)])))`;
  const lsSnaps = `Object.keys(localStorage).filter(k=>k.startsWith("ration_v2_before_")&&k!=="ration_v2_before_dishdb").sort()`;

  // 1. Первый запуск новой версии на данных v47: копия до обновления, схема 1, ничего не потеряно
  a.log('шаг 1');
  await a.go(); await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(SEED)})`); await a.go();
  const snaps1 = await a.ev(lsSnaps);
  const SCH = await a.ev("SCHEMA");
  a.ok(snaps1.length === 1 && snaps1[0].includes("schema" + SCH + "_"), `копия перед обновлением: ${snaps1}`);
  a.ok(await a.ev(`JSON.parse(localStorage.getItem(${JSON.stringify(snaps1[0])})).data===${JSON.stringify(SEED)}`), 'копия до обновления должна совпадать с данными байт в байт');
  a.ok(await a.ev('Object.values(ROOT.accounts).every(x=>x.state.schema===SCHEMA)'), 'все аккаунты на текущей схеме');
  a.ok(await a.ev('JSON.parse(localStorage.getItem("ration_v2")).accounts[ROOT.active].state.schema===SCHEMA'), 'обновлённые данные сохранены');
  a.ok(await a.ev("!!migNote()&&migNote().to===SCHEMA&&migNote().saved"), "после обновления есть пометка: предложить копию");
  // факты совпадают с исходными (исходные — через fix() без миграции)
  const fBefore = await a.ev(`(()=>{const r=JSON.parse(${JSON.stringify(SEED)}); return JSON.stringify(Object.fromEntries(Object.entries(r.accounts).map(([id,x])=>[id,stateFacts(fix(x.state))])))})()`);
  a.ok(fBefore === await a.ev(facts), 'данные после миграции совпадают с исходными');

  // 2. Повторный запуск: миграция не повторяется, данные не меняются
  a.log('шаг 2');
  const st1 = await a.ev('JSON.stringify(ROOT.accounts)'); await a.go();
  a.ok((await a.ev(lsSnaps)).length === 1, 'повторный запуск не делает новую копию');
  a.ok(st1 === await a.ev('JSON.stringify(ROOT.accounts)'), 'повторный запуск ничего не меняет');
  a.ok(await a.ev('JSON.stringify(migState(clone(S)))===JSON.stringify(S)'), 'миграция идемпотентна');

  // 3. Миграция с ошибкой: данные остаются прежними, причина видна
  a.log('шаг 3');
  const failRes = await a.ev(`(()=>{const keep=MIGS[1]; MIGS[1]={up:s=>{s.weights=[]; return s}};
    const r=fixRoot(JSON.parse(${JSON.stringify(SEED)})); const st=Object.values(r.accounts)[0].state; const out={schema:st.schema||0,w:st.weights.length,fail:migFail.slice()}; MIGS[1]=keep; return out})()`);
  a.ok(failRes.schema === 0 && failRes.w > 0 && failRes.fail.length === 1 && /weights/.test(failRes.fail[0]), `ошибочная миграция не применяется: ${JSON.stringify(failRes)}`);
  await a.ev('migFail=[]');

  // 4. Старые форматы: ration_v1 (одно состояние без аккаунтов), файл v2, «голое» состояние
  a.log('шаг 4');
  const v1state = await a.ev(`(()=>{const s=clone(Object.values(JSON.parse(${JSON.stringify(SEED)}).accounts)[0].state); ["stock","dayMenus","mplan","mtpl","dislike","noBuy","baseSchedule","favRec","dayLog","extras","weights"].forEach(k=>delete s[k]); delete s.schema; return JSON.stringify(s)})()`);
  await a.ev(`localStorage.clear(); localStorage.setItem("ration_v1", ${JSON.stringify(v1state)})`); await a.go();
  a.ok(await a.ev('Object.keys(ROOT.accounts).length===1&&S.schema===SCHEMA&&Array.isArray(S.weights)&&!!S.stock.items'), 'формат ration_v1 открывается и обновляется');
  a.ok((await a.ev(lsSnaps)).length === 1, 'для ration_v1 тоже есть копия до обновления');

  await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(SEED)})`); await a.go();
  const accN = await a.ev('Object.keys(ROOT.accounts).length');
  const v2file = JSON.stringify({ app: 'moy-racion', v: 2, exportedAt: '2026-11-11T10:00:00Z', root: JSON.parse(SEED) });
  for (const [label, txt] of [['файл v2', v2file], ['голое состояние', v1state], ...(OLD ? [['настоящая старая копия', OLD]] : [])]) {
    await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render()})()`); await a.sleep(100);
    if(!(await a.ev('!!document.getElementById("bkMsg")'))) a.log('нет bkMsg:', label, (await a.ev('mode+" "+tab+" "+gPage+" | "+document.body.innerText.slice(0,200)')).replace(/\n/g," | "));
    await a.ev(`bkAsk(${JSON.stringify(txt)})`); await a.sleep(150);
    const btns = await a.ev('[...document.querySelectorAll("#bkMsg [data-act]")].map(b=>b.dataset.act)');
    await a.ev(`document.querySelector("#bkMsg [data-act=${btns.includes('bkok') ? 'bkok' : 'bkok_one'}]").click()`); await a.sleep(300);
    a.ok(await a.ev('Object.values(ROOT.accounts).every(x=>x.state.schema===SCHEMA)&&S.slots.length>0'), `${label}: загружен и обновлён (${btns.join(",")})`);
    a.ok((await a.ev(lsSnaps)).some(k => /import_/.test(k)), `${label}: перед загрузкой сохранена копия`);
    a.ok(!(await a.ev('migFail.length')), `${label}: без ошибок миграции`);
  }

  // 5. Круг: экспорт → импорт → то же самое; экспорт одного аккаунта
  a.log('шаг 5');
  await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(SEED)})`); await a.go();
  await a.ev(`(()=>{const id="a2test"; ROOT.accounts[id]={name:"Друг",state:fix(blankState())}; ROOT.accounts[id].state.weights=[{date:"2026-12-01",w:70}]; delete ROOT.accounts[id].state.onboard; commit(false)})()`);
  const all = JSON.parse(await a.ev('exportText("all")')), one = JSON.parse(await a.ev('exportText("one")'));
  a.ok(all.v === 3 && all.schema === SCH && all.scope === 'all' && Object.keys(all.root.accounts).length === 2, 'копия «все аккаунты»: формат v3 и оба аккаунта');
  a.ok(one.scope === 'one' && Object.keys(one.root.accounts).length === 1 && Object.keys(one.root.accounts)[0] === await a.ev('ROOT.active'), 'копия «только этот аккаунт»: один текущий');
  const before = await a.ev('JSON.stringify(ROOT.accounts)');
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(JSON.stringify(all))}); document.querySelector("#bkMsg [data-act=bkok]").click()})()`); await a.sleep(300);
  a.ok(before === await a.ev('JSON.stringify(ROOT.accounts)'), 'экспорт → импорт возвращает те же данные');

  // 6. Один аккаунт из копии: добавить отдельным или заменить текущий — другой аккаунт не трогается
  a.log('шаг 6');
  const friend = await a.ev('JSON.stringify(ROOT.accounts.a2test)');
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(JSON.stringify(one))}); document.querySelector("#bkMsg [data-act=bkok_add]").click()})()`); await a.sleep(300);
  a.ok(await a.ev('Object.keys(ROOT.accounts).length') === 3 && /из копии/.test(await a.ev('ROOT.accounts[ROOT.active].name')), 'добавлен третий аккаунт «(из копии)»');
  a.ok(friend === await a.ev('JSON.stringify(ROOT.accounts.a2test)'), 'аккаунт «Друг» не изменился при добавлении');
  await a.ev('(()=>{ROOT.active="a2test"; S=ROOT.accounts.a2test.state; commit(false)})()');
  const mainId = Object.keys(all.root.accounts).find(k => k !== 'a2test'), mainBefore = await a.ev(`JSON.stringify(ROOT.accounts[${JSON.stringify(mainId)}])`);
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(JSON.stringify(one))}); document.querySelector("#bkMsg [data-act=bkok_one]").click()})()`); await a.sleep(300);
  a.ok(await a.ev('ROOT.accounts.a2test.name') === one.root.accounts[Object.keys(one.root.accounts)[0]].name && await a.ev('ROOT.accounts.a2test.state.weights.length') > 1, '«Заменить текущий»: данные и имя из копии');
  a.ok(mainBefore === await a.ev(`JSON.stringify(ROOT.accounts[${JSON.stringify(mainId)}])`), 'другой аккаунт не изменился при замене');

  // 7. Копия из более новой версии: предупреждение
  a.log('шаг 7');
  const newer = JSON.stringify({ app: 'moy-racion', v: 3, schema: 99, root: { v: 2, active: 'x', accounts: { x: { name: 'Новее', state: Object.assign(JSON.parse(v1state), { schema: 99 }) } } } });
  await a.ev(`(()=>{mode="today";tab="goal";gPage="backup";render(); bkAsk(${JSON.stringify(newer)})})()`); await a.sleep(100);
  a.ok(/более новой версии/.test(await a.ev('document.getElementById("bkMsg").innerText')), 'предупреждение о копии из более новой версии');

  // 8. «Вернуть данные до обновления»: из копии на телефоне
  a.log('шаг 8');
  await a.ev(`localStorage.clear(); localStorage.setItem("ration_v2", ${JSON.stringify(SEED)})`); await a.go();
  await a.ev('(()=>{S.weights=[]; commit(false)})()');
  await a.ev('(()=>{mode="today";tab="goal";gPage="backup";render()})()'); await a.sleep(200);
  a.ok(await a.ev('!!document.querySelector("[data-act=snap_ask]")'), 'в «Резервной копии» есть «Копии на телефоне»');
  await a.shot('snaps', true);
  await a.ev('document.querySelector("[data-act=snap_ask]").click()'); await a.sleep(100); await a.ev('document.querySelector("[data-act=snap_ok]").click()'); await a.sleep(300);
  a.ok(fBefore === await a.ev(facts), 'после возврата данные как до обновления (веса вернулись)');
  a.ok(await a.ev('S.schema===SCHEMA'), 'возвращённые данные снова на текущей схеме');
  a.ok((await a.ev(lsSnaps)).some(k => /import_/.test(k)), 'перед возвратом текущие данные тоже сохранены');

  // 9. Выбор «все / только этот» виден при нескольких аккаунтах
  a.log('шаг 9');
  await a.ev(`(()=>{ROOT.accounts.a3={name:"Друг",state:fix(blankState())}; commit(false); mode="today";tab="goal";gPage="backup";render()})()`); await a.sleep(200);
  a.ok(await a.ev('!!document.querySelector("[data-seg=bkscope]")'), 'есть выбор «Все аккаунты / Только этот»');
  a.ok(await a.ev('document.documentElement.scrollWidth<=innerWidth'), 'горизонтальная прокрутка');
};
