/* 云端链路诊断（二）：区分子资源是否被网关拦截、token 是否被透传
   用法：node tools/cloud-probe2.js [baseUrl] [sharecode] */
'use strict';

const BASE = process.argv[2] || 'https://lawcrm.app.workbuddy.host';
const SC = process.argv[3] || 'MDCRG4NRLO';
const PWD = '123456';

const withSc = (p) => p + (p.indexOf('?') === -1 ? '?' : '&') + 'sharecode=' + encodeURIComponent(SC);
const brief = (t) => t.replace(/\s+/g, ' ').slice(0, 90);

(async () => {
  // A. 以「脚本」身份请求静态资源，不带 sharecode
  for (const [label, headers] of [
    ['script(*/*)', { 'Accept': '*/*', 'Sec-Fetch-Dest': 'script', 'Sec-Fetch-Mode': 'no-cors' }],
    ['style(text/css)', { 'Accept': 'text/css,*/*;q=0.1', 'Sec-Fetch-Dest': 'style' }],
  ]) {
    const r = await fetch(BASE + '/assets/js/app.js', { headers });
    const t = await r.text();
    console.log('[A/' + label + '] HTTP ' + r.status + ' type=' + (r.headers.get('content-type') || '-') + ' len=' + t.length);
    console.log('   ' + brief(t));
  }

  // B. 登录后立刻用同一连接取 bootstrap
  const loginRes = await fetch(withSc(BASE + '/api/auth/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: PWD }),
  });
  const login = await loginRes.json();
  console.log('[B] 登录 HTTP ' + loginRes.status + ' token=' + (login.token ? login.token.slice(0, 8) + '…' : '无'));

  if (login.token) {
    for (const h of [
      { Authorization: 'Bearer ' + login.token },
      { authorization: 'Bearer ' + login.token },
      {},
    ]) {
      const label = Object.keys(h)[0] || '无头';
      const r = await fetch(withSc(BASE + '/api/auth/me'), { headers: Object.assign({ Accept: 'application/json' }, h) });
      const t = await r.text();
      console.log('[C/' + label + '] HTTP ' + r.status + ' → ' + brief(t));
    }
  }

  // D. 检查 /app 页面是否注入了 sharecode
  const appRes = await fetch(withSc(BASE + '/app'));
  const html = await appRes.text();
  const files = html.match(/\/assets\/[^"']+/g) || [];
  console.log('[D] /app 资源引用 ' + files.length + ' 个，含 sharecode: ' + files.filter((f) => f.indexOf('sharecode') > -1).length);
  console.log('    ' + (files[0] || '无'));
})();
