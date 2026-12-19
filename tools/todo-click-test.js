/* 专项复现：待办复选框点击是否生效 */
'use strict';
const { JSDOM, VirtualConsole } = require('jsdom');

const BASE = process.env.BASE || 'http://127.0.0.1:8085';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];

(async () => {
  const login = await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: '123456' }),
  }).then((r) => r.json());
  if (!login.token) { console.log('登录失败', JSON.stringify(login)); process.exit(1); }

  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push('[jsdomError] ' + (e.message || e)));
  vc.on('error', (...a) => errors.push('[console.error] ' + a.join(' ')));

  const dom = await JSDOM.fromURL(BASE + '/app#/todos', {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(window) {
      window.localStorage.setItem('lawcrm_token', login.token);
      window.localStorage.setItem('lawcrm_user', JSON.stringify(login.user));
      window.fetch = (u, o) => fetch(String(u).startsWith('http') ? u : BASE + u, o);
      window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      window.scrollTo = () => {};
      window.onerror = (msg, src, line, col, err) => { errors.push('[onerror] ' + msg + ' @' + line); };
    },
  });

  const w = dom.window;
  await sleep(3000);

  const boxes = w.document.querySelectorAll('.todo-box');
  console.log('复选框数量:', boxes.length);
  if (!boxes.length) { console.log('页面文本:', (w.document.getElementById('view') || {}).textContent.slice(0, 300)); process.exit(1); }

  const first = boxes[0];
  console.log('元素标签:', first.tagName, '| class:', first.className);
  console.log('onclick 属性:', first.getAttribute('onclick'));
  console.log('toggle 函数存在:', typeof (w.Views && w.Views.todos && w.Views.todos.toggle));

  // 记录点击前的数据
  const before = await fetch(BASE + '/api/todos?size=300', {
    headers: { Authorization: 'Bearer ' + login.token },
  }).then((r) => r.json());
  const pending = before.items.filter((t) => t.status !== 'done');
  console.log('待处理待办:', pending.length, '| 首条:', pending[0] && pending[0].title, pending[0] && pending[0].status);

  // 真实点击
  const target = pending[0];
  const btn = Array.prototype.find.call(boxes, (b) => (b.getAttribute('onclick') || '').includes(target.id));
  console.log('找到对应按钮:', !!btn);

  let clickErr = null;
  try { btn.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true })); }
  catch (e) { clickErr = e.message; }
  console.log('点击异常:', clickErr);

  await sleep(2000);

  const after = await fetch(BASE + '/api/todos?size=300', {
    headers: { Authorization: 'Bearer ' + login.token },
  }).then((r) => r.json());
  const t2 = after.items.find((t) => t.id === target.id);
  console.log('点击后服务端状态:', t2 && t2.status, '(期望 done)');
  console.log('后端是否更新成功:', t2 && t2.status === 'done');

  const boxes2 = w.document.querySelectorAll('.todo-box.done').length;
  console.log('页面上已完成勾选数:', boxes2);

  const toastEl = w.document.querySelector('.toast');
  console.log('页面 toast:', toastEl ? toastEl.textContent : '(无)');
  console.log('运行时错误:', errors.length ? errors.slice(0, 3) : '(无)');

  // 还原数据
  if (t2 && t2.status === 'done') {
    await fetch(BASE + '/api/todos/' + target.id, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + login.token },
      body: JSON.stringify({ status: target.status }),
    });
    console.log('已还原原始状态:', target.status);
  }
  process.exit(0);
})();
