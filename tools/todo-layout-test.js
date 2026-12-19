/* 校验：待办列表已去掉复选框列、表格铺满整宽、行内编辑/删除按钮齐全 */
'use strict';
const { JSDOM, VirtualConsole } = require('jsdom');

const BASE = process.env.BASE || 'http://127.0.0.1:8099';
const PWD = process.env.ADMIN_PWD || '123456';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, c, d) => { c ? (pass++, console.log('PASS  ' + n)) : (fail++, console.log('FAIL  ' + n + (d ? '  → ' + d : ''))); };

(async () => {
  const login = await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: PWD }),
  }).then((r) => r.json());
  if (!login.token) { console.log('登录失败：' + JSON.stringify(login)); process.exit(1); }
  console.log('登录成功：' + login.user.name + '\n');

  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push('[jsdomError] ' + (e.message || e)));
  vc.on('error', (...a) => errors.push('[console] ' + a.join(' ')));

  const dom = await JSDOM.fromURL(BASE + '/app#/todos', {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(window) {
      window.localStorage.setItem('lawcrm_token', login.token);
      window.localStorage.setItem('lawcrm_user', JSON.stringify(login.user));
      window.fetch = (u, o) => fetch(String(u).startsWith('http') ? String(u) : BASE + u, o);
      window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      window.scrollTo = () => {};
      window.onerror = (m, s, l) => { errors.push('[onerror] ' + m + ' @' + l); };
    },
  });
  const w = dom.window;
  await sleep(3200);
  const doc = w.document;

  const rows = doc.querySelectorAll('#view table.tbl tbody tr');
  check('列表已渲染', rows.length > 0, '行数=' + rows.length);

  // 1. 复选框列已移除
  check('无复选框', doc.querySelectorAll('#view input.todo-box, #view input[data-pick]').length === 0);
  const heads = Array.prototype.map.call(doc.querySelectorAll('#view table.tbl thead th'), (t) => t.textContent.trim());
  check('表头无「选择」列', heads[0] === '待办事项', heads.join(' | '));
  check('表头共 6 列', heads.length === 6, heads.join(' | '));

  // 2. 每行列数与表头一致（不能有错位）
  const cols = Array.prototype.map.call(rows[0].children, (td) => td.children.length);
  check('首行列数 = 6', rows[0].children.length === 6, String(rows[0].children.length));

  // 3. 铺满整宽：容器带 view-wide，且样式里 max-width 被解除
  const view = doc.getElementById('view');
  check('容器带 view-wide 类', view.classList.contains('view-wide'));
  const css = await fetch(BASE + '/assets/css/main.css').then((r) => r.text());
  check('样式含 view-wide 解除宽度上限', /\.view\.view-wide\s*\{\s*max-width:\s*none/.test(css));
  check('待办标题列占比已设置', /th\.col-title\s*\{\s*width:\s*46%/.test(css));
  const tblWidth = (doc.querySelector('#view table.tbl').getAttribute('width') || '') ;
  check('表格使用 width:100% 样式', new RegExp('table\\.tbl\\s*\\{[^}]*width:\\s*100%').test(css));

  // 4. 行内按钮仍在
  const edits = doc.querySelectorAll('#view button[data-edit]');
  const dels = Array.prototype.filter.call(doc.querySelectorAll('#view .row-actions button'), (b) => b.textContent.includes('删除'));
  check('每行有编辑按钮', edits.length === rows.length, '编辑=' + edits.length + ' 行=' + rows.length);
  check('每行有删除按钮', dels.length === rows.length, '删除=' + dels.length);

  check('无运行时异常', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log('\n合计：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  process.exit(fail ? 1 : 0);
})();
