// Сценарии в настоящем Chrome без окна: node test/e2e/run.mjs [имя ...]
// Нужен Google Chrome (путь можно задать переменной CHROME). Сеть не нужна: страница отдаётся локально.
// Сценарий не прошёл, если упал, если в консоли страницы была ошибка или не выполнилась проверка a.ok().
// Многие старые сценарии — «дымовые»: проверяют, что действия проходят без ошибок, и печатают итоги для просмотра.
import { spawnSync } from 'node:child_process'; import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..', '..');
const ALL = ['compat','f2','fx','hist','empty','a11y','ob','wk','wk2','rc','rc4','rc5','fr','act','wks','pasta','fix','blank',
  'wkhome','wkswap','prep','swap','swap2','eggs','ready','perf','portions','schema','golden','catalog','compat49'];
const list = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const SEED = process.env.SEED || path.join(ROOT, 'test', 'fixtures', 'seed.json');
let bad = 0; const t0 = Date.now();
// Прежняя версия приложения для проверки совместимости: сборка из git (коммит этапа 0B, версия кэша v49)
const OLD_REF = '774ef93';
function oldBuild() { const dir = path.join(HERE, 'out', '_v49'); fs.mkdirSync(dir, { recursive: true });
  for (const f of ['index.html', 'menu.js', 'sw.js', 'manifest.webmanifest', 'html5-qrcode.min.js', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png']) {
    const g = spawnSync('git', ['show', OLD_REF + ':' + f], { cwd: ROOT, maxBuffer: 1 << 26 }); if (g.status !== 0) throw new Error('git show ' + f); fs.writeFileSync(path.join(dir, f), g.stdout) }
  return dir }
const NEED_OLD = ['compat49'];
for (const n of list) {
  const out = path.join(HERE, 'out', n);
  const env = { ...process.env, SEED }; if (NEED_OLD.includes(n)) env.ALT_ROOT = oldBuild();
  const r = spawnSync(process.execPath, [path.join(HERE, 'drv.mjs'), ROOT, out, path.join(HERE, 'scn', n + '.mjs')], { env, encoding: 'utf8', timeout: 240000 });
  const txt = (r.stdout || '') + (r.stderr || ''); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'log.txt'), txt);
  const ok = r.status === 0;
  if (!ok) bad++;
  const perf = (txt.match(/render \w+ \d+ms/g) || []).join(', ');
  console.log(`${ok ? '✓' : '✗'} ${n}${perf ? '  ' + perf : ''}${ok ? '' : '\n' + txt.split('\n').filter(l => /FAIL|ERRORS: \[.|✗/.test(l)).slice(0, 8).map(l => '    ' + l).join('\n')}`);
}
console.log(`${list.length - bad} из ${list.length} сценариев прошли за ${Math.round((Date.now() - t0) / 1000)} с. Логи и снимки: test/e2e/out/`);
process.exit(bad ? 1 : 0);
