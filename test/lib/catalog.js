// Справочник продуктов как в приложении: CATALOG из index.html, дополненный продуктами, ценами и названиями базы блюд (menu.js).
// Код берётся из index.html как есть, чтобы тесты видели тот же справочник, что и приложение.
const fs = require('fs'), path = require('path');
module.exports = function loadCatalog() {
  const ROOT = path.join(__dirname, '..', '..'), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const a = html.indexOf('const CATALOG=['), m = html.indexOf('if(window.MENU){MENU.ING.forEach', a), b = html.indexOf('\n', m);
  const MENU = require(path.join(ROOT, 'menu.js'));
  const ING = MENU.ING.map(c => Object.assign({}, c)); // копии: справочник приложения меняет записи
  return new Function('window', 'MENU', html.slice(a, b) + '\nreturn CATALOG')({ MENU: 1 }, Object.assign({}, MENU, { ING }));
};
