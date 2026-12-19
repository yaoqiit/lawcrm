/* 线上真实数据校验：编辑弹窗能否渲染出办案进度 */
'use strict';
const { JSDOM, VirtualConsole } = require('jsdom');

const BASE = process.env.BASE || 'http://180.76.247.110:8085';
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
  console.log('登录成功：' + login.user.name + '（' + login.user.role + '）\n');

  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push('[jsdomError] ' + (e.message || e)));
  vc.on('error', (...a) => errors.push('[console] ' + a.join(' ')));

  const dom = await JSDOM.fromURL(BASE + '/app#/todos', {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(window) {
      window.localStorage.setItem('lawcrm_token', login.token);
      window.localStorage.setItem('lawcrm_user', JSON.stringify(login.user));
      window.fetch = (u, o) => fetch(String(u).startsWith('http') ? u : BASE + u, o);
      window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      window.scrollTo = () => {};
      window.onerror = (m, s, l) => { errors.push('[onerror] ' + m + ' @' + l); };
    },
  });
  const w = dom.window;
  await sleep(3200);

  const doc = w.document;
  const view = doc.getElementById('view');
  check('待办页渲染', view.textContent.includes('待办事项'), view.textContent.slice(0, 60));

  const rows = doc.querySelectorAll('#view table.tbl tbody tr');
  check('已移除复选框列', doc.querySelectorAll('#view input.todo-box').length === 0, '行数=' + rows.length);

  const editBtns = doc.querySelectorAll('button[data-edit]');
  check('每行都有编辑按钮', editBtns.length === rows.length, '编辑=' + editBtns.length + ' 行=' + rows.length);
  check('编辑按钮文案正确', editBtns.length > 0 && editBtns[0].textContent.trim() === '编辑', editBtns.length ? editBtns[0].textContent.trim() : '无');
  check('编辑按钮可见样式', editBtns.length > 0 && w.getComputedStyle(editBtns[0]).display !== 'none');

  const link = Array.prototype.find.call(editBtns, (b) => /openEdit\('([^']+)'\)/.test(b.getAttribute('onclick') || ''));
  const tid = link && link.getAttribute('onclick').match(/openEdit\('([^']+)'\)/)[1];
  check('编辑按钮带待办 id', !!tid, String(tid));

  w.Views.todos.openEdit(tid);
  await sleep(1400);

  const modal = doc.getElementById('modal');
  check('弹窗已打开', modal && modal.classList.contains('show'));
  check('含案件阶段下拉', !!doc.getElementById('teStage'), 'teStage=' + !!doc.getElementById('teStage'));
  if (doc.getElementById('teStage')) {
    const opts = Array.prototype.map.call(doc.getElementById('teStage').options, (o) => o.value);
    check('阶段 6 项齐全', opts.length === 6 && opts.join(',') === '咨询,受理,办案中,待结案,已结案,已归档', opts.join(','));
    console.log('      当前案件阶段：' + doc.getElementById('teStage').value);
  }
  const nodes = doc.querySelectorAll('[data-node]');
  check('关键节点已加载', nodes.length === 5, '数量=' + nodes.length);
  if (nodes.length) {
    Array.prototype.forEach.call(nodes, (n) => {
      const label = n.parentNode.querySelector('.node-name');
      console.log('      ' + (n.checked ? '✓' : '○') + ' ' + (label ? label.textContent : ''));
    });
  }
  const prog = doc.getElementById('teProg');
  check('进度百分比已显示', !!prog && /%$/.test(prog.textContent), prog && prog.textContent);

  check('无运行时异常', errors.length === 0, errors.slice(0, 3).join(' | '));

  console.log('\n合计：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  process.exit(fail ? 1 : 0);
})();
