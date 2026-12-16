// Обычный адрес сайта открывает новую версию: с теми же данными, с ярлыками и без сети; прежняя — по адресу index.html
export default async a => { const { ev, send, sleep, URL0 } = a, ok = (c, m) => a.ok(c, m);
  const open = async (u, n = 80) => { await send('Page.navigate', { url: URL0 + u }); await sleep(600); for (let i = 0; i < n; i++) { if (await ev('/\\/new(\\.html)?$/.test(location.pathname)&&document.documentElement.classList.contains("ready")').catch(() => false)) return true; await sleep(250) } return false };
  // данные, записанные прежней версией, видны в новой
  await a.go('index.html'); ok(await ev('location.pathname.endsWith("/index.html")&&typeof render==="function"&&!window.CORE'), 'прежняя версия не открылась по своему адресу');
  await ev('S.onboard=null; applyTemplate("food"); S.profile.weight=77.7; commit(); saveLocal(); 0'); ok(await open(''), 'обычный адрес не открыл новую версию'); ok(await ev('S.profile.weight') === 77.7, 'данные прежней версии не видны');
  // ярлыки: действие ровно один раз
  await ev('S.eaten.done=[]; commit(); saveLocal(); 0'); ok(await open('?go=eat'), 'ярлык «Съел» не открылся'); await sleep(300); ok(await ev('S.eaten.done.length') === 1 && await ev('location.search') === '', 'ярлык «Съел» отметил приёмов: ' + await ev('S.eaten.done.length'));
  ok(await open('?go=weight'), 'ярлык «Вес» не открылся'); await sleep(300); ok(await ev('!document.getElementById("sheet").hidden'), 'ярлык «Вес» не открыл окно');
  ok(await open('?go=train'), 'ярлык «Тренировка» не открылся'); a.log('тренировка: ' + await ev('location.hash'));
  // без сети — с обычного адреса
  for (let i = 0; i < 60 && !await ev('navigator.serviceWorker.controller&&caches.keys().then(k=>k.some(x=>/^racion-v/.test(x)))'); i++) await sleep(250); await sleep(1500);
  await send('Network.enable'); await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }); const n = a.errs.length; ok(await open(''), 'без сети не открылось'); ok(await ev('S.profile.weight') === 77.7 && await ev('app.textContent.length') > 100, 'без сети нет данных'); a.errs.length = n;

  // Cloudflare: адреса без .html. Обычный адрес, прежняя версия, без сети — и обычный адрес, и обновление страницы, и прежняя
  const net = off => send('Network.emulateNetworkConditions', { offline: off, latency: 0, downloadThroughput: off ? 0 : -1, uploadThroughput: off ? 0 : -1 }), old = async () => { await send('Page.navigate', { url: URL0 + 'cf/?old' }); await sleep(2500); return ev('typeof render==="function"&&!window.CORE&&location.search==="?old"') };
  await net(false); ok(await open('cf/'), 'Cloudflare: не открылось'); ok(await ev('location.pathname') === '/cf/new', 'Cloudflare: другой адрес ' + await ev('location.pathname')); ok(await old(), 'Cloudflare: прежняя версия не открылась'); ok(await open('cf/'), 'Cloudflare: повторно не открылось'); await sleep(2500); ok(await ev('navigator.serviceWorker.controller.scriptURL.endsWith("/cf/sw.js")'), 'Cloudflare: нет работы без сети');
  const n2 = a.errs.length; await net(true); ok(await open('cf/'), 'Cloudflare, без сети: обычный адрес'); ok(await open('cf/new'), 'Cloudflare, без сети: обновление страницы'); ok(await old(), 'Cloudflare, без сети: прежняя версия'); ok(await open('cf/'), 'Cloudflare, без сети: ещё раз'); a.errs.length = n2; await net(false);
}
