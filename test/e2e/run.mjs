// Сценарии в настоящем Chrome без окна: node test/e2e/run.mjs [имя ...]
// Нужен Google Chrome (путь можно задать переменной CHROME). Сеть не нужна: страница отдаётся локально.
// Сценарий не прошёл, если упал, если в консоли страницы была ошибка или не выполнилась проверка a.ok().
// Многие старые сценарии — «дымовые»: проверяют, что действия проходят без ошибок, и печатают итоги для просмотра.
import { spawnSync } from 'node:child_process'; import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..', '..');
const ALL = ['compat','f2','fx','hist','empty','a11y','ob','wk','wk2','rc','rc4','rc5','fr','act','wks','pasta','fix','blank',
  'wkhome','wkswap','prep','swap','swap2','eggs','ready','perf','portions','schema','golden'];
const list = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const SEED = process.env.SEED || path.join(ROOT, 'test', 'fixtures', 'seed.json');
let bad = 0; const t0 = Date.now();
for (const n of list) {
  const out = path.join(HERE, 'out', n);
  const r = spawnSync(process.execPath, [path.join(HERE, 'drv.mjs'), ROOT, out, path.join(HERE, 'scn', n + '.mjs')], { env: { ...process.env, SEED }, encoding: 'utf8', timeout: 240000 });
  const txt = (r.stdout || '') + (r.stderr || ''); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'log.txt'), txt);
  const ok = r.status === 0;
  if (!ok) bad++;
  const perf = (txt.match(/render \w+ \d+ms/g) || []).join(', ');
  console.log(`${ok ? '✓' : '✗'} ${n}${perf ? '  ' + perf : ''}${ok ? '' : '\n' + txt.split('\n').filter(l => /FAIL|ERRORS: \[.|✗/.test(l)).slice(0, 8).map(l => '    ' + l).join('\n')}`);
}
console.log(`${list.length - bad} из ${list.length} сценариев прошли за ${Math.round((Date.now() - t0) / 1000)} с. Логи и снимки: test/e2e/out/`);
process.exit(bad ? 1 : 0);
