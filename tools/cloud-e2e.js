/* 云端端到端验证：真实走网关，模拟登录页提交 + 应用页渲染
   用法：node tools/cloud-e2e.js */
'use strict';
const { JSDOM, VirtualConsole } = require('jsdom');

const BASE = 'https://lawcrm.app.workbuddy.host';
const SC = 'MDCRG4NRLO';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const withSc = (u) => u + (u.indexOf('?') === -1 ? '?' : '&') + 'sharecode=' + SC;

let pass = 0; let fail = 0;
const check = (n, c, d) => { c ? (pass++, console.log('PASS  ' + n)) : (fail++, console.log('FAIL  ' + n + (d ? '  → ' + d : ''))); };

function makeDom(url, extra) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => { const m = String(e.message || e); if (!/Not implemented: navigation/.test(m)) errors.push(m); });
  vc.on('error', (...a) => errors.push(a.join(' ')));
  return JSDOM.fromURL(url, {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(window) {
      window.fetch = (u, o) => fetch(String(u).startsWith('http') ? u : BASE + withSc(String(u)), o);
      window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      window.scrollTo = () => {};
      window.alert = () => {};
      if (extra) extra(window);
    },
  }).then((dom) => ({ dom, errors }));
}

(async () => {
  // A. 登录页：填表提交，看是否拿到令牌
  const a = await makeDom(withSc(BASE + '/'), null);
  const w = a.dom.window;
  await sleep(1200);
  check('登录页打开', !!w.document.getElementById('loginForm'));
  check('提醒条存在', !!w.document.querySelector('.login-notice'));

  w.document.getElementById('account').value = 'admin';
  w.document.getElementById('password').value = '123456';
  w.document.getElementById('loginForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await sleep(2500);

  const token = w.localStorage.getItem('lawcrm_token');
  const errText = (w.document.getElementById('loginError') || {}).textContent || '';
  check('登录成功并写入令牌', !!token, '错误提示: ' + errText);
  check('登录过程无脚本错误', a.errors.length === 0, a.errors.slice(0, 2).join(' | '));
  w.close();

  // B. 应用页：带令牌直接进后台
  if (token) {
    const b = await makeDom(BASE + '/app?sharecode=' + SC + '#/dashboard', (win) => {
      win.localStorage.setItem('lawcrm_token', token);
      win.localStorage.setItem('lawcrm_user', JSON.stringify({ name: 'admin', role: 'admin' }));
    });
    const bw = b.dom.window;
    await sleep(3000);
    check('侧栏导航渲染', bw.document.querySelectorAll('.nav-item').length >= 9, bw.document.querySelectorAll('.nav-item').length + ' 项');
    check('统计卡渲染', bw.document.querySelectorAll('.stat-card').length >= 4, bw.document.querySelectorAll('.stat-card').length + ' 个');
    check('用户信息渲染', ((bw.document.getElementById('userChip') || {}).textContent || '').length > 0);
    check('应用页无脚本错误', b.errors.length === 0, b.errors.slice(0, 2).join(' | '));
    bw.close();
  }

  console.log('\n合计：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
})();
