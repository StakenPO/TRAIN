// Сценарии в настоящем Chrome без окна: node test/e2e/run.mjs [имя ...]
// Нужен Google Chrome (путь можно задать переменной CHROME). Сеть не нужна: страница отдаётся локально.
// Сценарий не прошёл, если упал, если в консоли страницы была ошибка или не выполнилась проверка a.ok().
// Многие старые сценарии — «дымовые»: проверяют, что действия проходят без ошибок, и печатают итоги для просмотра.
import { spawnSync } from 'node:child_process'; import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..', '..');
const ALL = ['compat','f2','fx','hist','empty','a11y','ob','wk','wk2','rc','rc4','rc5','fr','act','wks','pasta','fix','blank',
  'wkhome','wkswap','prep','swap','swap2','eggs','ready','perf','portions','schema','golden','catalog','compat49','recipes','compat50','stock','compat52','stock2','mealprep','compat100','library','catview','recipage','compat55','weekplan','planguard','compat61','weeklock','weekview','weekdraft','weekcard','weekkeep','weekrecalc','compat62','owndish','v2','v2base','v2once','v2fix','v2cook','v2motion','v2clear','v2start'];
const list = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const SEED = process.env.SEED || path.join(ROOT, 'test', 'fixtures', 'seed.json');
let bad = 0; const t0 = Date.now();
// Прежние версии приложения для проверки совместимости: сборки из git
// compat49 — коммит этапа 0B (кэш v49), compat50 — коммит этапа 1 (кэш v50), compat52 — этап 2 с исправлениями (кэш v52), compat100 — v1.0.0 (кэш v54), compat55 — этап 4 (кэш v55), compat61 — этап 6.1 (кэш v58), compat62 и owndish — этап 6.2 (кэш v59)
const OLD = { compat49: ['774ef93', '_v49'], compat50: ['9564b81', '_v50'], compat52: ['4942766', '_v52'], compat100: ['11334b6', '_v54'], compat55: ['190e800', '_v55'], compat61: ['85c8c01', '_v58'], compat62: ['a2a4c72', '_v59'], owndish: ['a2a4c72', '_v59'] };
function oldBuild([ref, name]) { const dir = path.join(HERE, 'out', name); fs.mkdirSync(dir, { recursive: true });
  for (const f of ['index.html', 'menu.js', 'products.js', 'recipes.js', 'stock.js', 'prep.js', 'library.js', 'planner.js', 'sw.js', 'manifest.webmanifest', 'html5-qrcode.min.js', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png']) {
    const g = spawnSync('git', ['show', ref + ':' + f], { cwd: ROOT, maxBuffer: 1 << 26 });
    if (g.status !== 0) { if (f === 'products.js' || f === 'recipes.js' || f === 'stock.js' || f === 'prep.js' || f === 'library.js' || f === 'planner.js') continue; throw new Error('git show ' + f) } fs.writeFileSync(path.join(dir, f), g.stdout) }
  return dir }
for (const n of list) {
  const out = path.join(HERE, 'out', n);
  const env = { ...process.env, SEED }; if (OLD[n]) env.ALT_ROOT = oldBuild(OLD[n]);
  const r = spawnSync(process.execPath, [path.join(HERE, 'drv.mjs'), ROOT, out, path.join(HERE, 'scn', n + '.mjs')], { env, encoding: 'utf8', timeout: 240000 });
  const txt = (r.stdout || '') + (r.stderr || ''); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'log.txt'), txt);
  const ok = r.status === 0;
  if (!ok) bad++;
  const perf = (txt.match(/render \w+ \d+ms/g) || []).join(', ');
  console.log(`${ok ? '✓' : '✗'} ${n}${perf ? '  ' + perf : ''}${ok ? '' : '\n' + txt.split('\n').filter(l => /FAIL|ERRORS: \[.|✗/.test(l)).slice(0, 8).map(l => '    ' + l).join('\n')}`);
}
console.log(`${list.length - bad} из ${list.length} сценариев прошли за ${Math.round((Date.now() - t0) / 1000)} с. Логи и снимки: test/e2e/out/`);
process.exit(bad ? 1 : 0);
