/* 用 jsdom 真实加载前端，验证各视图渲染结果（本地验证用） */
'use strict';
const { JSDOM, VirtualConsole } = require('jsdom');

const BASE = process.env.BASE || 'http://127.0.0.1:8085';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
let pass = 0; let fail = 0;

function check(name, cond, detail) {
  if (cond) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail ? '  → ' + detail : '')); }
}

(async () => {
  // 管理员用账号 + 密码登录
  const login = await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: '123456' }),
  }).then((r) => r.json());
  if (!login.token) { console.log('FAIL  登录失败，无法继续渲染测试 → ' + JSON.stringify(login)); process.exit(1); }

  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push('[jsdomError] ' + (e.message || e)));
  vc.on('error', (...a) => errors.push('[console.error] ' + a.join(' ')));

  const dom = await JSDOM.fromURL(BASE + '/app#/dashboard', {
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
      window.alert = () => {};
      window.onerror = (msg, src, line, col, err) => { errors.push('[onerror] ' + msg + ' @' + line); };
    },
  });

  const w = dom.window;
  await sleep(2800);

  const view = () => w.document.getElementById('view');
  const text = () => (view() ? view().textContent : '');
  const html = () => (view() ? view().innerHTML : '');

  // 工作台
  check('工作台渲染', text().includes('案件阶段分布') && text().includes('异常提醒'), text().slice(0, 80));
  check('工作台统计卡', w.document.querySelectorAll('.stat-card').length >= 4, '卡片数 ' + w.document.querySelectorAll('.stat-card').length);
  check('趋势图 SVG 生成', !!w.document.querySelector('#trendChart svg'), 'chart=' + !!w.document.querySelector('#trendChart svg'));
  check('侧栏导航项', w.document.querySelectorAll('.nav-item').length >= 9, w.document.querySelectorAll('.nav-item').length + ' 项');
  check('用户信息渲染', (w.document.getElementById('userChip') || {}).textContent.includes(login.user.name), '登录用户 ' + login.user.name);

  // 客户
  w.location.hash = '#/customers';
  await sleep(1600);
  const custCards = w.document.querySelectorAll('.cust-card').length;
  check('客户列表渲染', custCards > 0, '客户卡片 ' + custCards + ' 张');
  check('客户页标题', w.document.getElementById('pageTitle').textContent === '客户管理');

  // 客户详情抽屉
  const custId = await fetch(BASE + '/api/customers?page=1&status=signed', { headers: { Authorization: 'Bearer ' + login.token } })
    .then((r) => r.json()).then((d) => d.items[0] && d.items[0].id);
  if (custId) {
    await w.Views.customers.open(custId);
    await sleep(900);
    const db = w.document.getElementById('drawerBody').textContent;
    check('客户详情抽屉', db.includes('跟进过程') && db.includes('咨询记录'), db.slice(0, 60));
  } else { check('客户详情抽屉', false, '无已签约客户'); }

  // 案件
  w.location.hash = '#/cases';
  await sleep(1600);
  const caseRows = w.document.querySelectorAll('table.tbl tbody tr').length;
  check('案件列表渲染', caseRows > 0, '案件行 ' + caseRows);
  check('案件进度条', w.document.querySelectorAll('table.tbl .progress').length > 0);

  const caseId = await fetch(BASE + '/api/cases?page=1&size=1', { headers: { Authorization: 'Bearer ' + login.token } })
    .then((r) => r.json()).then((d) => d.items[0] && d.items[0].id);
  if (caseId) {
    await w.Views.cases.open(caseId);
    await sleep(900);
    const db = w.document.getElementById('drawerBody').textContent;
    check('案件详情抽屉', db.includes('关键节点') && db.includes('案件文书'), db.slice(0, 60));
  } else { check('案件详情抽屉', false, '无案件'); }

  // 经营核算
  w.UI.closeAll();
  w.location.hash = '#/finance';
  await sleep(2000);
  check('经营核算渲染', text().includes('收入构成') && text().includes('律师业绩'));
  check('收入环形图', !!w.document.querySelector('#finDonut svg'));
  check('经营趋势图', !!w.document.querySelector('#finTrend svg'));

  // 合同
  w.location.hash = '#/contracts';
  await sleep(1500);
  check('合同回款列表', text().includes('合同编号') || text().includes('回款进度'), text().slice(0, 60));

  // 交接
  w.location.hash = '#/handover';
  await sleep(1600);
  check('业务交接页', text().includes('交接确认清单') && text().includes('发起交接'));
  check('交接记录渲染', w.document.querySelectorAll('.handover-record').length > 0, w.document.querySelectorAll('.handover-record').length + ' 条');

  // 待办
  w.location.hash = '#/todos';
  await sleep(1500);
  check('待办提醒页', text().includes('已超期') && text().includes('今日到期'));

  // 成员与日志
  w.location.hash = '#/users';
  await sleep(1400);
  check('团队成员页', text().includes('成员列表'));
  w.location.hash = '#/logs';
  await sleep(1400);
  check('操作日志页', text().includes('操作人'));

  // 未捕获异常
  check('无运行时异常', errors.length === 0, errors.slice(0, 3).join(' | '));

  // ---- 登录页（邮箱验证码） ----
  const loginErrors = [];
  const vc2 = new VirtualConsole();
  vc2.on('jsdomError', (e) => loginErrors.push('[jsdomError] ' + (e.message || e)));
  const dom2 = await JSDOM.fromURL(BASE + '/', {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole: vc2,
    beforeParse(window) {
      window.fetch = (u, o) => fetch(String(u).startsWith('http') ? u : BASE + u, o);
      window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      window.onerror = (msg, src, line) => loginErrors.push('[onerror] ' + msg + ' @' + line);
    },
  });
  const lw = dom2.window;
  await sleep(1200);
  const $ = (id) => lw.document.getElementById(id);
  check('登录页渲染', !!($('loginForm') && $('account') && $('password')), '表单=' + !!$('loginForm'));
  check('登录页账号提示', lw.document.body.textContent.includes('admin'));
  check('登录页有登录提醒', !!lw.document.querySelector('.login-notice'));
  check('无验证码残留控件', !$('code') && !$('codeBtn') && lw.document.querySelectorAll('.login-tab').length === 0);
  check('密码输入框类型正确', $('password').type === 'password');
  check('登录页无运行时异常', loginErrors.length === 0, loginErrors.slice(0, 3).join(' | '));
  dom2.window.close();

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  if (errors.length) console.log('异常明细：\n' + errors.slice(0, 6).join('\n'));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常:', e); process.exit(1); });
