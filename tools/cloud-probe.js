/* 云端链路诊断：模拟浏览器登录 → 请求 /app → 带 token 取 bootstrap
   用法：node tools/cloud-probe.js [baseUrl] [sharecode] */
'use strict';

const BASE = process.argv[2] || 'https://lawcrm.app.workbuddy.host';
const SC = process.argv[3] || 'MDCRG4NRLO';
const ACCOUNT = 'admin';
const PWD = '123456';

const withSc = (p) => p + (p.indexOf('?') === -1 ? '?' : '&') + 'sharecode=' + encodeURIComponent(SC);

(async () => {
  // 1. 登录
  const loginRes = await fetch(withSc(BASE + '/api/auth/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: ACCOUNT, password: PWD }),
  });
  const loginText = await loginRes.text();
  let login = null;
  try { login = JSON.parse(loginText); } catch (e) { /* 非 JSON */ }
  console.log('[1] 登录 HTTP ' + loginRes.status + ' → ' + (login ? JSON.stringify(login).slice(0, 120) : '非JSON: ' + loginText.slice(0, 80)));
  if (!login || !login.token) { console.log('登录失败，后续跳过'); return; }

  // 2. 取应用页，检查资源引用是否带 sharecode
  const appRes = await fetch(withSc(BASE + '/app'));
  const appHtml = await appRes.text();
  const refs = appHtml.match(/(src|href)="\/assets\/[^"]+"/g) || [];
  console.log('[2] /app HTTP ' + appRes.status + '，资源引用 ' + refs.length + ' 个');
  console.log('    首个引用: ' + (refs[0] || '无'));
  console.log('    全部带 sharecode: ' + (refs.length > 0 && refs.every((r) => r.indexOf('sharecode=') > -1)));

  // 3. 带 token 取 bootstrap
  const bootRes = await fetch(withSc(BASE + '/api/bootstrap'), {
    headers: { Authorization: 'Bearer ' + login.token, Accept: 'application/json' },
  });
  const bootText = await bootRes.text();
  console.log('[3] /api/bootstrap HTTP ' + bootRes.status + '，长度 ' + bootText.length);
  if (bootRes.status !== 200) console.log('    返回: ' + bootText.slice(0, 160));

  // 4. 带 token 取 me
  const meRes = await fetch(withSc(BASE + '/api/auth/me'), {
    headers: { Authorization: 'Bearer ' + login.token, Accept: 'application/json' },
  });
  const meText = await meRes.text();
  console.log('[4] /api/auth/me HTTP ' + meRes.status + ' → ' + meText.slice(0, 120));
})();
