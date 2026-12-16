// Usage: node drv.mjs <root> <outdir> <scenario.mjs> [dark]
// ALT_ROOT (необязательно): вторая сборка приложения по адресу /alt/ — тот же адрес сайта, общие данные браузера (для проверок совместимости)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { pathToFileURL } from 'node:url';
const ROOT = path.resolve(process.argv[2]), OUT = process.argv[3], SCN = process.argv[4], DARK = process.argv[5] === 'dark';
fs.mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/json', '.json':'application/json' };
const ALT = process.env.ALT_ROOT ? path.resolve(process.env.ALT_ROOT) : null;
const srv = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); let base = ROOT;
  if (ALT && p.startsWith('/alt/')) { base = ALT; p = p.slice(4) }
  // /cf/ — то же приложение, но адреса страниц без .html, как на Cloudflare Pages
  if (p.startsWith('/cf/')) { const q0 = new URL(q.url, 'http://x').search, m = p.match(/^(.*\/)([a-z]+)\.html$/); if (m) { r.writeHead(307, { location: m[1] + (m[2] === 'index' ? '' : m[2]) + q0 }); return r.end() } p = p.slice(3); if (p === '/new') p = '/new.html' }
  if (p === '/') p = '/index.html';
  const f = path.join(base, p); if (!f.startsWith(base) || !fs.existsSync(f)) { r.writeHead(404); return r.end() }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r) });
const DPORT = 9400 + Math.floor(Math.random()*500);
await new Promise(res => srv.listen(0, '127.0.0.1', res)); const PORT = srv.address().port; // свободный порт выбирает система
const prof = path.join(OUT, '_prof'); fs.rmSync(prof, { recursive: true, force: true });
const chrome = spawn(process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port='+DPORT, '--user-data-dir=' + prof, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let targets; for (let i = 0; i < 60; i++) { try { targets = await (await fetch(`http://127.0.0.1:${DPORT}/json`)).json(); break } catch { await sleep(200) } }
const page = targets.find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pend = {}; const errs = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id] }
  if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map(a => a.value || a.description).join(' ')) };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })) });
const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) { const d = r.result.exceptionDetails; throw new Error('eval: ' + (d.exception?.description || d.text)) } return r.result?.result?.value };
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: DARK ? 'dark' : 'light' }] });
await send('Runtime.enable');
const URL0 = `http://127.0.0.1:${PORT}/`;
const api = {
  ev, send, sleep, errs, URL0,
  async go(p){ await send('Page.navigate', { url: URL0 + (!p || /^[?#]/.test(p) ? 'index.html' + (p || '') : p) }); await sleep(1500) },
  // час на часах страницы (дата настоящая): рацион, собранный после 16:00, начинается с завтра, поэтому сценарии не должны зависеть от времени запуска
  async clock(h){ await send('Page.enable'); if(api._clk) await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:api._clk}); api._clk=(await send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{const R=Date,d=new R();d.setHours(${h},0,0,0);const o=d.getTime()-R.now();class D extends R{constructor(...x){if(x.length)super(...x);else super(R.now()+o)}static now(){return R.now()+o}}window.Date=D})()`})).result.identifier },
  async click(sel){ const ok = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return false; e.click(); return true})()`); if(!ok) throw new Error('no element '+sel); await sleep(350) },
  async type(sel, v){ await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); e.value=${JSON.stringify(v)}; e.dispatchEvent(new Event('input',{bubbles:true}))})()`) },
  async shot(name, full=true){ const h = full ? await ev('Math.min(Math.max(document.documentElement.scrollHeight,844),2400)') : 844;
    const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70, captureBeyondViewport: full, clip: { x: 0, y: 0, width: 390, height: h, scale: 1 } });
    fs.writeFileSync(path.join(OUT, name + '.jpg'), Buffer.from(s.result.data, 'base64')) },
  async swipe(x1,y1,x2,y2,steps=8,ms=160){ await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x1,y:y1}]});
    for(let i=1;i<=steps;i++){ await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x1+(x2-x1)*i/steps,y:y1+(y2-y1)*i/steps}]}); await sleep(ms/steps) }
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await sleep(450) },
  async rect(sel){ return ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; e.scrollIntoView({block:'center'}); const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}})()`) },
  log: (...a) => console.log(...a),
  fails: [], ok(c, msg){ if(!c){ this.fails.push(msg); console.log('  ✗ '+msg) } },
};
let failed = false;
try { const mod = await import(pathToFileURL(path.resolve(SCN)).href); await mod.default(api) } catch (e) { failed = true; console.log('SCENARIO FAIL:', e.message) }
console.log('ERRORS:', JSON.stringify(errs)); if(api.fails.length) console.log('ASSERT FAIL:', api.fails.length);
const bad = errs.length || api.fails.length || failed;
ws.close(); chrome.kill(); srv.close(); process.exit(bad ? 1 : 0);
