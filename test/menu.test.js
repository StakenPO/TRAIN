// Проверка базы блюд: node test/menu.test.js
const fs=require("fs"), path=require("path"), assert=require("assert");
const MENU=require("../menu.js");

// Каталог приложения берём прямо из index.html, чтобы проверять ровно то, что увидит пользователь
const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
const start=html.indexOf("const CATALOG=["), end=html.indexOf("/* ---------- Идеи блюд");
assert(start>0&&end>start,"не найден каталог в index.html");
const CATALOG=new Function("window",html.slice(start,end)+";return CATALOG")({});
const byId=new Map(CATALOG.map(c=>[c.id,c]));
MENU.ING.forEach(c=>{if(!byId.has(c.id)) byId.set(c.id,c)});

const lowP=[]; let fails=0; const check=(ok,msg)=>{if(!ok){fails++; console.log("✗ "+msg)}};

// Роли ингредиентов: у каждого продукта блюд есть роль и пределы
const ROLES=Object.keys(MENU.ROLE_LIM);
MENU.DISHES.forEach(d=>d.it.forEach(([id])=>{const r=MENU.roleOf(id,byId.get(id)); check(ROLES.includes(r),`${d.id}: у ${id} неизвестная роль ${r}`)}));
Object.values(MENU.ROLE_LIM).forEach(([a,b])=>check(a>0&&a<1&&b>1&&b<=2.2,"пределы роли вне 0–2,2"));
check(MENU.roleOf("oil",byId.get("oil"))==="fat"&&MENU.roleOf("c_onion",byId.get("c_onion"))==="flavor"&&MENU.roleOf("chicken",byId.get("chicken"))==="main"&&MENU.roleOf("rice",byId.get("rice"))==="side"&&MENU.roleOf("c_avocado",byId.get("c_avocado"))==="fat","роли базовых продуктов");
// свой продукт без записи в таблице: роль по составу
check(MENU.roleOf("p_x",{name:"Сливочное масло",kcal:740,p:0.7,f:82,c:0.6})==="fat"&&MENU.roleOf("p_y",{name:"Протеиновый пудинг",kcal:80,p:10,f:1,c:7})==="main","роль своего продукта по составу");

// Продукты: без повторов, разумные КБЖУ, у всех есть цена
const ids=MENU.ING.map(c=>c.id);
check(new Set(ids).size===ids.length,"повторяющиеся id продуктов");
for(const c of byId.values()){
  const k=c.p*4+c.f*9+c.c*4;
  check(Math.abs(k-c.kcal)<=Math.max(25,c.kcal*0.2),`КБЖУ не сходится с калориями: ${c.name} (${c.kcal} против ${Math.round(k)})`);
  check((c.eur||MENU.PRICE[c.id])>0,`нет цены: ${c.name}`);
}

// Блюда: всё из известных продуктов, калории в пределах для приёма
const RANGE={b:[380,650],l:[480,780],d:[450,780],s:[180,400]};
const dids=MENU.DISHES.map(d=>d.id);
check(new Set(dids).size===dids.length,"повторяющиеся id блюд");
// 82 обычных блюда + блюда Meal prep (MENU.PREP); число берём из базы, а не жёстко
check(MENU.DISHES.length===82+MENU.PREP.length,`ожидалось ${82+MENU.PREP.length} блюд, есть ${MENU.DISHES.length}`);
check(MENU.DISHES.filter(d=>d.prep).length===MENU.PREP.length,"у каждого блюда Meal prep должна быть пометка prep");
for(const d of MENU.DISHES){
  check(RANGE[d.m],`${d.id}: неизвестный приём ${d.m}`);
  check(d.t>0,`${d.id}: нет времени`);
  check(!d.it.some(([id])=>id==="c_eggwhite"),`${d.id}: жидкий белок не используем`);
  let kcal=0,p=0;
  for(const [id,g] of d.it){const c=byId.get(id); check(c,`${d.id}: нет продукта ${id}`); check(g>0,`${d.id}: граммы ${id}`); if(c){kcal+=c.kcal*g/100; p+=c.p*g/100}}
  const [lo,hi]=RANGE[d.m]||[0,1e9];
  if(!d.prep){ // обычные блюда: базовая порция уже под приём
    check(kcal>=lo&&kcal<=hi,`${d.id} «${d.name}»: ${Math.round(kcal)} ккал вне ${lo}–${hi}`);
    if(d.m!=="s") check(p>=20,`${d.id} «${d.name}»: мало белка (${Math.round(p)} г)`);
  } else { // Meal prep: порция как на этикетке; в пределах ролей ингредиентов она должна доходить до диапазона приёма
    const [kl,kh,ph]=MENU.kcalRange({items:d.it},{ing:id=>byId.get(id)});
    check(kh>=lo&&kl<=hi,`${d.id} «${d.name}»: в пределах ролей только ${Math.round(kl)}–${Math.round(kh)} ккал, нужно ${lo}–${hi}`);
    if(d.m!=="s") check(ph>=20,`${d.id} «${d.name}»: даже максимум даёт мало белка (${Math.round(ph)} г)`);
    if(ph<30&&d.m!=="s") lowP.push(`${d.id} «${d.name}» — до ${Math.round(ph)} г`);
  }
}
for(const [id,u] of Object.entries(MENU.UNITS)){
  check(byId.has(id),`единица для неизвестного продукта ${id}`);
  if(u.pc) check(u.pc>0&&u.f&&u.f.length>=3&&u.step>0,`штуки: ${id}`);
  if(u.sp) check(u.sp[0]>0&&u.sp[1]>u.sp[0],`ложки: ${id}`);
}
for(const id of byId.keys()) check(MENU.NAMES[id]&&MENU.NAMES[id][0]&&MENU.NAMES[id][1],`нет русского или немецкого названия: ${id}`);
for(const id of Object.keys(MENU.NAMES)) check(byId.has(id),`название для неизвестного продукта ${id}`);
for(const [id,pk] of Object.entries(MENU.PACKS)){check(byId.has(id),`упаковка для неизвестного продукта ${id}`); check(pk[0]>0&&pk[1].length===3&&pk[2],`упаковка: ${id}`)}
for(const id of byId.keys()) check(MENU.PACKS[id]||(MENU.UNITS[id]&&MENU.UNITS[id].pc),`неизвестно, как покупать: ${id}`);
for(const d of MENU.DISHES) check((MENU.STEPS[d.id]||[]).length>=1,`нет шагов: ${d.id}`);
for(const id of Object.keys(MENU.OLD_T)) check((MENU.STEPS[id]||[]).length>=1,`нет шагов у старой идеи: ${id}`);
check(MENU.fitsSlot(MENU.DISHES.find(d=>d.m==="l"),"dinner"),"обед должен подходить на ужин");
check(MENU.timeTag(20)==="fast"&&MENU.timeTag(21)==="mid"&&MENU.timeTag(46)==="long","метки времени");

if(lowP.length) console.log(`Блюда Meal prep с небольшим белком (подходят не под каждую цель, планировщик это учитывает): ${lowP.join("; ")}`);
console.log(fails?`Ошибок: ${fails}`:`OK: ${MENU.DISHES.length} блюд (${MENU.PREP.length} Meal prep), ${byId.size} продуктов`);
process.exit(fails?1:0);
