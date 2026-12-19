'use strict';
/**
 * 律所 CRM 服务端（零第三方依赖，仅用 Node 内置模块）
 * - 静态资源托管 public/
 * - REST API /api/*
 * - Bearer Token 鉴权
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const crypto = require('crypto');

const db = require('./db');
const auth = require('./auth');

const PORT = Number(process.env.PORT || 8085);
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'yuzhikun@yaoqiit.cn').toLowerCase();

db.load();
if (db.table('users').length === 0) {
  console.log('[init] 检测到空数据库，正在生成演示数据...');
  require('./seed').seed();
}

/** 数据自愈：补齐 email 字段，并确保管理员已绑定登录邮箱（幂等，可在旧库上直接运行） */
function normalizeUsers() {
  let changed = 0;
  for (const u of db.table('users')) {
    if (typeof u.email !== 'string') {
      u.email = '';
      changed++;
    }
    if (u.role === 'admin' && !u.email) {
      u.email = ADMIN_EMAIL;
      changed++;
    }
  }
  if (changed) {
    db.save();
    console.log(`[init] 已补齐 ${changed} 处用户邮箱配置`);
  }
}
normalizeUsers();

/* ----------------------------- 工具函数 ----------------------------- */
const nowIso = () => new Date().toISOString();
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const normalizeEmail = (e) => String(e || '').trim().toLowerCase();
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const monthKey = (dateStr) => (dateStr ? String(dateStr).slice(0, 7) : '');
const thisMonth = () => today().slice(0, 7);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const money = (v) => Math.round(num(v) * 100) / 100;

function log(userId, action, target, detail) {
  db.insert('logs', { userId, action, target, detail: detail || '', createdAt: nowIso() });
}

function paginate(list, query) {
  const page = Math.max(1, num(query.page) || 1);
  const size = Math.min(200, Math.max(5, num(query.size) || 20));
  return {
    items: list.slice((page - 1) * size, page * size),
    total: list.length,
    page,
    size,
    pages: Math.max(1, Math.ceil(list.length / size)),
  };
}

/* ----------------------------- 路由表 ----------------------------- */
const routes = [];
function route(method, pattern, handler) {
  routes.push({ method, parts: pattern.split('/').filter(Boolean), handler, pattern });
}
const get = (p, h) => route('GET', p, h);
const post = (p, h) => route('POST', p, h);
const put = (p, h) => route('PUT', p, h);
const del = (p, h) => route('DELETE', p, h);

function matchRoute(method, pathname) {
  const parts = pathname.split('/').filter(Boolean);
  for (const r of routes) {
    if (r.method !== method) continue;
    if (r.parts.length !== parts.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < r.parts.length; i++) {
      const p = r.parts[i];
      if (p.startsWith(':')) params[p.slice(1)] = decodeURIComponent(parts[i]);
      else if (p !== parts[i]) { ok = false; break; }
    }
    if (ok) return { handler: r.handler, params };
  }
  return null;
}

/* ----------------------------- 业务辅助 ----------------------------- */
function userMap() {
  const m = {};
  db.table('users').forEach((u) => { m[u.id] = u; });
  return m;
}
function briefUser(u) {
  if (!u) return null;
  return { id: u.id, name: u.name, title: u.title, color: u.color, role: u.role, status: u.status };
}

function customerWithRefs(c) {
  const users = userMap();
  const cases = db.table('cases').filter((x) => x.customerId === c.id);
  return Object.assign({}, c, {
    owner: briefUser(users[c.ownerId]),
    caseCount: cases.length,
    activeCaseCount: cases.filter((x) => x.status === 'active').length,
  });
}

function caseWithRefs(c) {
  const users = userMap();
  const cust = db.find('customers', c.customerId);
  return Object.assign({}, c, {
    owner: briefUser(users[c.ownerId]),
    team: (c.teamIds || []).map((id) => briefUser(users[id])).filter(Boolean),
    customer: cust ? { id: cust.id, name: cust.name, phone: cust.phone, level: cust.level, type: cust.type } : null,
    docCount: db.table('caseDocs').filter((d) => d.caseId === c.id).length,
    openTodoCount: db.table('todos').filter((t) => t.caseId === c.id && t.status !== 'done').length,
  });
}

/** 案件推进：节点状态变化后重算 progress 与 stage */
function recalcCaseProgress(caseId) {
  const c = db.find('cases', caseId);
  if (!c) return null;
  const nodes = db.table('caseNodes').filter((n) => n.caseId === caseId);
  const done = nodes.filter((n) => n.status === 'done').length;
  const progress = Math.min(100, Math.round((done / Math.max(1, nodes.length)) * 100));
  let stage = c.stage;
  if (c.stage !== '已归档' && c.stage !== '已结案') {
    if (progress >= 100) stage = '待结案';
    else if (progress > 20) stage = '办案中';
    else if (progress > 0) stage = '受理';
  }
  db.update('cases', caseId, { progress, stage });
  return { progress, stage };
}

/* ----------------------------- 鉴权 ----------------------------- */
function authUser(req) {
  // 托管平台的网关会用它自己的 Authorization 覆盖客户端传来的值，
  // 因此优先读专用头 X-Auth-Token，直连部署仍兼容标准 Bearer 头。
  const custom = String(req.headers['x-auth-token'] || '');
  if (custom) return { user: auth.getSessionUser(custom), token: custom };

  const h = req.headers['authorization'] || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  return { user: auth.getSessionUser(token), token };
}

const PUBLIC_PATHS = ['/api/auth/login'];

/* ----------------------------- 接口：认证 ----------------------------- */
post('/api/auth/login', (req, res, params, body) => {
  const account = String(body.username || body.account || '').trim();
  const password = String(body.password || '');
  if (!account || !password) return send(res, 400, { error: '请填写账号和密码' });
  // 支持「登录账号」或「登录邮箱」两种写法
  const lower = account.toLowerCase();
  const user = db.table('users').find(
    (u) => u.username === account || (u.email && u.email.toLowerCase() === lower)
  );
  if (!user || !auth.verifyPassword(password, user.password)) {
    return send(res, 401, { error: '账号或密码不正确' });
  }
  if (user.status === 'left') {
    return send(res, 403, { error: '该账号已停用（人员离所），请联系管理员' });
  }
  const token = auth.createSession(user.id);
  log(user.id, 'login', '登录系统', `${user.name} 登录`);
  send(res, 200, { token, user: auth.publicUser(user) });
});

get('/api/auth/me', (req, res, params, body, ctx) => {
  send(res, 200, { user: auth.publicUser(ctx.user) });
});

post('/api/auth/logout', (req, res, params, body, ctx) => {
  auth.destroySession(ctx.token);
  send(res, 200, { ok: true });
});

/* ----------------------------- 接口：基础数据 ----------------------------- */
get('/api/bootstrap', (req, res, params, body, ctx) => {
  const users = db.table('users').map(auth.publicUser);
  send(res, 200, {
    users,
    me: auth.publicUser(ctx.user),
    caseTypes: ['合同纠纷', '劳动争议', '婚姻家事', '刑事辩护', '知识产权', '交通事故', '建设工程', '股权纠纷', '民间借贷', '行政诉讼'],
    stages: ['咨询', '受理', '办案中', '待结案', '已结案', '已归档'],
    sources: ['官网咨询', '朋友介绍', '企业转介', '短视频获客', '线下拜访', '老客户推荐'],
    nodeTemplate: ['立案受理', '证据交换', '庭前会议', '开庭审理', '判决 / 调解'],
  });
});

/* ----------------------------- 接口：工作台 ----------------------------- */
get('/api/dashboard', (req, res) => {
  const cases = db.table('cases');
  const customers = db.table('customers');
  const contracts = db.table('contracts');
  const finances = db.table('finances');
  const todos = db.table('todos');
  const thisM = thisMonth();
  const lastM = monthKey(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1).toISOString());

  const activeCases = cases.filter((c) => ['受理', '办案中', '待结案'].includes(c.stage));
  const stageKeys = ['咨询', '受理', '办案中', '待结案', '已结案', '已归档'];
  const stageDist = stageKeys.map((s) => {
    const n = cases.filter((c) => c.stage === s).length;
    return { stage: s, count: n, percent: cases.length ? Math.round((n / cases.length) * 100) : 0 };
  });

  const newEntrustThis = contracts.filter((c) => monthKey(c.signDate) === thisM).length;
  const newEntrustLast = contracts.filter((c) => monthKey(c.signDate) === lastM).length;
  const newCustomersThis = customers.filter((c) => monthKey(c.createdAt) === thisM).length;
  // 咨询转化率 = 本月签约委托数 / 本月咨询接待量
  const consultCountThis = db.table('consults').filter((c) => monthKey(c.date) === thisM).length;

  const sum = (arr, key) => arr.reduce((s, x) => s + num(x[key]), 0);
  const receiptThis = sum(finances.filter((f) => f.type === 'receipt' && monthKey(f.date) === thisM), 'amount');
  const receiptLast = sum(finances.filter((f) => f.type === 'receipt' && monthKey(f.date) === lastM), 'amount');
  const incomeThis = sum(finances.filter((f) => f.type === 'income' && monthKey(f.date) === thisM), 'amount');
  const costThis = sum(finances.filter((f) => f.type === 'cost' && monthKey(f.date) === thisM), 'amount');

  const conversion = consultCountThis ? Math.round((newEntrustThis / consultCountThis) * 100) : 0;

  // 异常提醒
  const overdueCases = activeCases.filter((c) => c.nextHearing && c.nextHearing < today());
  const overdueTodos = todos.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < today());
  const unpaid = contracts.filter((c) => num(c.received) < num(c.amount));
  const unpaidAmount = unpaid.reduce((s, c) => s + (num(c.amount) - num(c.received)), 0);

  // 近 6 个月回款趋势
  const trend = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
    trend.push({
      month: key,
      label: `${m.getMonth() + 1}月`,
      receipt: money(sum(finances.filter((f) => f.type === 'receipt' && monthKey(f.date) === key), 'amount')),
      income: money(sum(finances.filter((f) => f.type === 'income' && monthKey(f.date) === key), 'amount')),
    });
  }

  const recentLogs = db.table('logs').slice(-12).reverse();
  const users = userMap();

  send(res, 200, {
    cards: {
      activeCases: activeCases.length,
      activeCasesDelta: cases.filter((c) => monthKey(c.createdAt) === thisM).length,
      newEntrust: newEntrustThis,
      newEntrustDelta: newEntrustThis - newEntrustLast,
      receipt: money(receiptThis),
      receiptDelta: money(receiptThis - receiptLast),
      receiptRate: receiptLast ? Math.round(((receiptThis - receiptLast) / receiptLast) * 1000) / 10 : 0,
      conversion,
      conversionDelta: newEntrustThis,
      income: money(incomeThis),
      cost: money(costThis),
      profit: money(incomeThis - costThis),
      profitRate: incomeThis ? Math.round(((incomeThis - costThis) / incomeThis) * 1000) / 10 : 0,
    },
    stageDist,
    trend,
    alerts: {
      overdueCases: overdueCases.length,
      overdueCasesList: overdueCases.slice(0, 5).map((c) => ({ id: c.id, no: c.no, title: c.title, stage: c.stage, nextHearing: c.nextHearing })),
      overdueTodos: overdueTodos.length,
      overdueTodosList: overdueTodos.slice(0, 5).map((t) => ({ id: t.id, title: t.title, dueDate: t.dueDate, caseId: t.caseId })),
      unpaid: unpaid.length,
      unpaidAmount: money(unpaidAmount),
      unpaidList: unpaid.slice(0, 5).map((c) => ({ id: c.id, title: c.title, amount: c.amount, received: c.received, customerId: c.customerId })),
    },
    recentLogs: recentLogs.map((l) => Object.assign({}, l, { user: briefUser(users[l.userId]) })),
  });
});

/* ----------------------------- 接口：客户 ----------------------------- */
get('/api/customers', (req, res, params, body, ctx, query) => {
  let list = db.table('customers').slice();
  const q = (query.q || '').trim().toLowerCase();
  if (q) list = list.filter((c) => [c.name, c.phone, c.company, (c.tags || []).join(' '), c.remark].join(' ').toLowerCase().includes(q));
  if (query.status) list = list.filter((c) => c.status === query.status);
  if (query.level) list = list.filter((c) => c.level === query.level);
  if (query.ownerId) list = list.filter((c) => c.ownerId === query.ownerId);
  if (query.source) list = list.filter((c) => c.source === query.source);
  list.sort((a, b) => String(b.lastFollowAt || b.createdAt).localeCompare(String(a.lastFollowAt || a.createdAt)));
  const page = paginate(list, query);
  page.items = page.items.map(customerWithRefs);
  send(res, 200, page);
});

post('/api/customers', (req, res, params, body, ctx) => {
  if (!body.name) return send(res, 400, { error: '请填写客户名称' });
  const row = db.insert('customers', {
    name: String(body.name).trim(),
    type: body.type === 'company' ? 'company' : 'person',
    company: body.company || '',
    phone: body.phone || '',
    source: body.source || '官网咨询',
    level: body.level || 'potential',
    status: body.status || 'consult',
    ownerId: body.ownerId || ctx.user.id,
    tags: Array.isArray(body.tags) ? body.tags : (body.tags ? String(body.tags).split(/[,，\s]+/).filter(Boolean) : []),
    remark: body.remark || '',
    consultCount: 0,
    followCount: 0,
    contractAmount: 0,
    lastFollowAt: nowIso(),
  });
  log(ctx.user.id, 'customer.create', '新增客户', row.name);
  send(res, 200, customerWithRefs(row));
});

get('/api/customers/:id', (req, res, params) => {
  const c = db.find('customers', params.id);
  if (!c) return send(res, 404, { error: '客户不存在' });
  const users = userMap();
  const consults = db.table('consults').filter((x) => x.customerId === c.id).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const followups = db.table('followups').filter((x) => x.customerId === c.id).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const contracts = db.table('contracts').filter((x) => x.customerId === c.id);
  const cases = db.table('cases').filter((x) => x.customerId === c.id);
  send(res, 200, Object.assign({}, customerWithRefs(c), {
    consults: consults.map((x) => Object.assign({}, x, { user: briefUser(users[x.userId]) })),
    followups: followups.map((x) => Object.assign({}, x, { user: briefUser(users[x.userId]) })),
    contracts: contracts.map((x) => ({ id: x.id, no: x.no, title: x.title, amount: x.amount, received: x.received, signDate: x.signDate, status: x.status, caseId: x.caseId })),
    cases: cases.map(caseWithRefs),
  }));
});

put('/api/customers/:id', (req, res, params, body, ctx) => {
  const c = db.find('customers', params.id);
  if (!c) return send(res, 404, { error: '客户不存在' });
  const allowed = ['name', 'type', 'company', 'phone', 'source', 'level', 'status', 'ownerId', 'remark'];
  const patch = {};
  allowed.forEach((k) => { if (body[k] !== undefined) patch[k] = body[k]; });
  if (body.tags !== undefined) patch.tags = Array.isArray(body.tags) ? body.tags : String(body.tags).split(/[,，\s]+/).filter(Boolean);
  const row = db.update('customers', c.id, patch);
  log(ctx.user.id, 'customer.update', '更新客户', `${row.name}`);
  send(res, 200, customerWithRefs(row));
});

del('/api/customers/:id', (req, res, params, ctx) => {
  const c = db.find('customers', params.id);
  if (!c) return send(res, 404, { error: '客户不存在' });
  db.remove('customers', c.id);
  db.removeWhere('consults', (x) => x.customerId === c.id);
  db.removeWhere('followups', (x) => x.customerId === c.id);
  log(ctx.user.id, 'customer.delete', '删除客户', c.name);
  send(res, 200, { ok: true });
});

post('/api/customers/:id/consults', (req, res, params, body, ctx) => {
  const c = db.find('customers', params.id);
  if (!c) return send(res, 404, { error: '客户不存在' });
  if (!body.content) return send(res, 400, { error: '请填写咨询内容' });
  const row = db.insert('consults', {
    customerId: c.id,
    content: body.content,
    channel: body.channel || '电话',
    userId: ctx.user.id,
    date: body.date || today(),
  });
  db.update('customers', c.id, { consultCount: num(c.consultCount) + 1, lastFollowAt: nowIso() });
  log(ctx.user.id, 'customer.consult', '记录咨询', `${c.name}：${String(body.content).slice(0, 24)}`);
  send(res, 200, Object.assign({}, row, { user: briefUser(ctx.user) }));
});

post('/api/customers/:id/followups', (req, res, params, body, ctx) => {
  const c = db.find('customers', params.id);
  if (!c) return send(res, 404, { error: '客户不存在' });
  const stage = body.stage || '首次沟通';
  const row = db.insert('followups', {
    customerId: c.id,
    stage,
    note: body.note || '',
    date: body.date || today(),
    userId: ctx.user.id,
    done: true,
  });
  const patch = { followCount: num(c.followCount) + 1, lastFollowAt: nowIso() };
  if (stage === '签约达成') patch.status = 'signed';
  else if (c.status === 'consult') patch.status = 'following';
  db.update('customers', c.id, patch);
  log(ctx.user.id, 'customer.follow', '跟进客户', `${c.name} - ${stage}`);
  send(res, 200, Object.assign({}, row, { user: briefUser(ctx.user) }));
});

/* ----------------------------- 接口：案件 ----------------------------- */
get('/api/cases', (req, res, params, body, ctx, query) => {
  let list = db.table('cases').slice();
  const q = (query.q || '').trim().toLowerCase();
  if (q) list = list.filter((c) => [c.no, c.title, c.court, c.type].join(' ').toLowerCase().includes(q));
  if (query.stage) list = list.filter((c) => c.stage === query.stage);
  if (query.type) list = list.filter((c) => c.type === query.type);
  if (query.ownerId) list = list.filter((c) => c.ownerId === query.ownerId || (c.teamIds || []).includes(query.ownerId));
  if (query.customerId) list = list.filter((c) => c.customerId === query.customerId);
  list.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const page = paginate(list, query);
  page.items = page.items.map(caseWithRefs);
  send(res, 200, page);
});

post('/api/cases', (req, res, params, body, ctx) => {
  if (!body.title || !body.customerId) return send(res, 400, { error: '请填写案件名称并选择客户' });
  const year = new Date().getFullYear();
  const seq = 1200 + db.table('cases').length * 7 + Math.floor(Math.random() * 90);
  const row = db.insert('cases', {
    no: body.no || `(${year})京0105民初${seq}号`,
    title: body.title,
    customerId: body.customerId,
    type: body.type || '合同纠纷',
    stage: body.stage || '受理',
    progress: 0,
    ownerId: body.ownerId || ctx.user.id,
    teamIds: Array.isArray(body.teamIds) && body.teamIds.length ? body.teamIds : [body.ownerId || ctx.user.id],
    court: body.court || '',
    nextHearing: body.nextHearing || null,
    amount: num(body.amount),
    status: 'active',
    handoverStatus: null,
  });
  const nodeTemplate = ['立案受理', '证据交换', '庭前会议', '开庭审理', '判决 / 调解'];
  nodeTemplate.forEach((name) => {
    db.insert('caseNodes', { caseId: row.id, name, date: null, status: 'pending', operatorId: row.ownerId });
  });
  log(ctx.user.id, 'case.create', '新建案件', `${row.no} ${row.title}`);
  send(res, 200, caseWithRefs(row));
});

get('/api/cases/:id', (req, res, params) => {
  const c = db.find('cases', params.id);
  if (!c) return send(res, 404, { error: '案件不存在' });
  const users = userMap();
  const nodes = db.table('caseNodes').filter((n) => n.caseId === c.id);
  const order = ['立案受理', '证据交换', '庭前会议', '开庭审理', '判决 / 调解'];
  nodes.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  const docs = db.table('caseDocs').filter((d) => d.caseId === c.id).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const todos = db.table('todos').filter((t) => t.caseId === c.id);
  const contracts = db.table('contracts').filter((x) => x.caseId === c.id);
  const finances = db.table('finances').filter((f) => f.caseId === c.id).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  send(res, 200, Object.assign({}, caseWithRefs(c), {
    nodes: nodes.map((n) => Object.assign({}, n, { operator: briefUser(users[n.operatorId]) })),
    docs: docs.map((d) => Object.assign({}, d, { uploader: briefUser(users[d.uploaderId]) })),
    todos: todos.map((t) => Object.assign({}, t, { owner: briefUser(users[t.ownerId]) })),
    contracts,
    finances,
  }));
});

put('/api/cases/:id', (req, res, params, body, ctx) => {
  const c = db.find('cases', params.id);
  if (!c) return send(res, 404, { error: '案件不存在' });
  const allowed = ['title', 'type', 'stage', 'progress', 'ownerId', 'court', 'nextHearing', 'amount', 'status', 'teamIds'];
  const patch = {};
  allowed.forEach((k) => { if (body[k] !== undefined) patch[k] = body[k]; });
  if (patch.status === 'closed' && !c.closedAt) patch.closedAt = nowIso();
  const row = db.update('cases', c.id, patch);
  log(ctx.user.id, 'case.update', '更新案件', `${row.no} ${row.title}`);
  send(res, 200, caseWithRefs(row));
});

del('/api/cases/:id', (req, res, params, ctx) => {
  const c = db.find('cases', params.id);
  if (!c) return send(res, 404, { error: '案件不存在' });
  db.remove('cases', c.id);
  db.removeWhere('caseNodes', (x) => x.caseId === c.id);
  db.removeWhere('caseDocs', (x) => x.caseId === c.id);
  db.removeWhere('todos', (x) => x.caseId === c.id);
  log(ctx.user.id, 'case.delete', '删除案件', `${c.no} ${c.title}`);
  send(res, 200, { ok: true });
});

/** 更新案件关键节点（标记完成 / 回退 / 修改日期） */
put('/api/cases/:id/nodes/:nodeId', (req, res, params, body, ctx) => {
  const node = db.find('caseNodes', params.nodeId);
  if (!node || node.caseId !== params.id) return send(res, 404, { error: '节点不存在' });
  const patch = {};
  if (body.status) patch.status = body.status;
  if (body.date !== undefined) patch.date = body.date;
  if (body.status === 'done' && !body.date && !node.date) patch.date = today();
  const row = db.update('caseNodes', node.id, patch);
  const result = recalcCaseProgress(params.id);
  log(ctx.user.id, 'case.node', '更新案件节点', `${node.name} → ${row.status}`);
  send(res, 200, { node: row, case: result });
});

post('/api/cases/:id/docs', (req, res, params, body, ctx) => {
  const c = db.find('cases', params.id);
  if (!c) return send(res, 404, { error: '案件不存在' });
  if (!body.name) return send(res, 400, { error: '请填写文书名称' });
  const row = db.insert('caseDocs', {
    caseId: c.id,
    name: body.name,
    ext: (body.ext || 'pdf').replace(/^\./, ''),
    size: num(body.size) || Math.round(200 * 1024),
    uploaderId: ctx.user.id,
  });
  log(ctx.user.id, 'doc.upload', '登记案件文书', `${c.no} ${body.name}`);
  send(res, 200, Object.assign({}, row, { uploader: briefUser(ctx.user) }));
});

del('/api/cases/:id/docs/:docId', (req, res, params, ctx) => {
  const doc = db.find('caseDocs', params.docId);
  if (!doc) return send(res, 404, { error: '文书不存在' });
  db.remove('caseDocs', doc.id);
  log(ctx.user.id, 'doc.delete', '删除案件文书', doc.name);
  send(res, 200, { ok: true });
});

/* ----------------------------- 接口：合同 ----------------------------- */
get('/api/contracts', (req, res, params, body, ctx, query) => {
  let list = db.table('contracts').slice();
  const users = userMap();
  if (query.q) {
    const q = query.q.toLowerCase();
    list = list.filter((c) => [c.no, c.title].join(' ').toLowerCase().includes(q));
  }
  if (query.status) list = list.filter((c) => c.status === query.status);
  if (query.customerId) list = list.filter((c) => c.customerId === query.customerId);
  list.sort((a, b) => String(b.signDate).localeCompare(String(a.signDate)));
  const page = paginate(list, query);
  page.items = page.items.map((c) => {
    const cust = db.find('customers', c.customerId);
    return Object.assign({}, c, {
      customer: cust ? { id: cust.id, name: cust.name } : null,
      owner: briefUser(users[c.ownerId]),
      unpaid: money(num(c.amount) - num(c.received)),
      receivedRate: num(c.amount) ? Math.round((num(c.received) / num(c.amount)) * 100) : 0,
    });
  });
  send(res, 200, page);
});

post('/api/contracts', (req, res, params, body, ctx) => {
  if (!body.customerId || !body.amount) return send(res, 400, { error: '请选择客户并填写合同金额' });
  const date = body.signDate || today();
  const row = db.insert('contracts', {
    no: body.no || `HT${date.replace(/-/g, '')}${String(db.table('contracts').length + 1).padStart(2, '0')}`,
    customerId: body.customerId,
    caseId: body.caseId || null,
    title: body.title || '委托代理合同',
    amount: num(body.amount),
    received: num(body.received),
    signDate: date,
    status: num(body.received) >= num(body.amount) ? 'settled' : 'active',
    ownerId: body.ownerId || ctx.user.id,
  });
  const c = db.find('customers', body.customerId);
  if (c) db.update('customers', c.id, { status: 'signed', contractAmount: num(c.contractAmount) + num(body.amount) });
  log(ctx.user.id, 'contract.create', '新建合同', `${row.title} ¥${row.amount}`);
  send(res, 200, row);
});

put('/api/contracts/:id', (req, res, params, body, ctx) => {
  const c = db.find('contracts', params.id);
  if (!c) return send(res, 404, { error: '合同不存在' });
  const allowed = ['title', 'amount', 'received', 'signDate', 'status', 'caseId', 'customerId'];
  const patch = {};
  allowed.forEach((k) => { if (body[k] !== undefined) patch[k] = body[k]; });
  if (patch.amount !== undefined && patch.received === undefined) {
    patch.status = num(patch.amount) <= num(c.received) ? 'settled' : 'active';
  }
  const row = db.update('contracts', c.id, patch);
  log(ctx.user.id, 'contract.update', '更新合同', row.no);
  send(res, 200, row);
});

/** 登记合同回款：同时写财务流水 */
post('/api/contracts/:id/receipt', (req, res, params, body, ctx) => {
  const c = db.find('contracts', params.id);
  if (!c) return send(res, 404, { error: '合同不存在' });
  const amount = num(body.amount);
  if (amount <= 0) return send(res, 400, { error: '回款金额需大于 0' });
  const received = money(num(c.received) + amount);
  db.update('contracts', c.id, { received, status: received >= num(c.amount) ? 'settled' : 'active' });
  db.insert('finances', {
    type: 'receipt', category: '合同回款', amount, date: body.date || today(),
    caseId: c.caseId, customerId: c.customerId, contractId: c.id,
    note: `${c.title} 回款`, operatorId: ctx.user.id,
  });
  log(ctx.user.id, 'finance.receipt', '登记回款', `${c.title} ¥${amount}`);
  send(res, 200, { ok: true, received, amount: num(c.amount) });
});

/* ----------------------------- 接口：财务 / 经营核算 ----------------------------- */
get('/api/finances', (req, res, params, body, ctx, query) => {
  let list = db.table('finances').slice();
  const users = userMap();
  if (query.month) list = list.filter((f) => monthKey(f.date) === query.month);
  if (query.type) list = list.filter((f) => f.type === query.type);
  if (query.caseId) list = list.filter((f) => f.caseId === query.caseId);
  list.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const page = paginate(list, query);
  page.items = page.items.map((f) => {
    const c = f.caseId ? db.find('cases', f.caseId) : null;
    return Object.assign({}, f, { caseNo: c ? c.no : '', caseTitle: c ? c.title : '', operator: briefUser(users[f.operatorId]) });
  });
  send(res, 200, page);
});

post('/api/finances', (req, res, params, body, ctx) => {
  const type = ['income', 'cost', 'receipt'].includes(body.type) ? body.type : 'income';
  const amount = num(body.amount);
  if (amount <= 0) return send(res, 400, { error: '金额需大于 0' });
  const row = db.insert('finances', {
    type, category: body.category || (type === 'income' ? '诉讼代理费' : type === 'cost' ? '办案支出' : '合同回款'),
    amount, date: body.date || today(),
    caseId: body.caseId || null, customerId: body.customerId || null, contractId: body.contractId || null,
    note: body.note || '', operatorId: ctx.user.id,
  });
  log(ctx.user.id, 'finance.create', '登记财务', `${type} ¥${amount}`);
  send(res, 200, row);
});

del('/api/finances/:id', (req, res, params, ctx) => {
  const f = db.find('finances', params.id);
  if (!f) return send(res, 404, { error: '记录不存在' });
  db.remove('finances', f.id);
  log(ctx.user.id, 'finance.delete', '删除财务记录', `${f.type} ¥${f.amount}`);
  send(res, 200, { ok: true });
});

/** 经营核算总览：按月汇总收入/成本/回款/利润 */
get('/api/finance/summary', (req, res, params, body, ctx, query) => {
  const month = query.month || thisMonth();
  const finances = db.table('finances');
  const contracts = db.table('contracts');
  const inMonth = finances.filter((f) => monthKey(f.date) === month);
  const sum = (arr, t) => money(arr.filter((f) => f.type === t).reduce((s, f) => s + num(f.amount), 0));
  const income = sum(inMonth, 'income');
  const cost = sum(inMonth, 'cost');
  const receipt = sum(inMonth, 'receipt');

  const contractTotal = contracts.reduce((s, c) => s + num(c.amount), 0);
  const contractReceived = contracts.reduce((s, c) => s + num(c.received), 0);
  const contractCount = contracts.length;

  // 收入构成
  const byCategory = {};
  inMonth.filter((f) => f.type === 'income').forEach((f) => {
    byCategory[f.category] = money((byCategory[f.category] || 0) + num(f.amount));
  });
  const incomeByCategory = Object.keys(byCategory).map((k) => ({ category: k, amount: byCategory[k] }))
    .sort((a, b) => b.amount - a.amount);

  // 近 6 个月趋势 + 按律师业绩
  const trend = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
    const rows = finances.filter((f) => monthKey(f.date) === key);
    trend.push({
      month: key, label: `${m.getMonth() + 1}月`,
      income: money(rows.filter((f) => f.type === 'income').reduce((s, f) => s + num(f.amount), 0)),
      cost: money(rows.filter((f) => f.type === 'cost').reduce((s, f) => s + num(f.amount), 0)),
      receipt: money(rows.filter((f) => f.type === 'receipt').reduce((s, f) => s + num(f.amount), 0)),
    });
  }

  const users = userMap();
  const byLawyer = {};
  db.table('cases').forEach((c) => {
    const cs = contracts.filter((x) => x.caseId === c.id);
    byLawyer[c.ownerId] = byLawyer[c.ownerId] || { ownerId: c.ownerId, name: (users[c.ownerId] || {}).name || '-', contract: 0, received: 0, cases: 0 };
    byLawyer[c.ownerId].cases += 1;
    byLawyer[c.ownerId].contract += cs.reduce((s, x) => s + num(x.amount), 0);
    byLawyer[c.ownerId].received += cs.reduce((s, x) => s + num(x.received), 0);
  });

  send(res, 200, {
    month,
    income, cost, receipt,
    profit: money(income - cost),
    profitRate: income ? Math.round(((income - cost) / income) * 1000) / 10 : 0,
    costRate: income ? Math.round((cost / income) * 1000) / 10 : 0,
    contractTotal: money(contractTotal),
    contractReceived: money(contractReceived),
    contractUnpaid: money(contractTotal - contractReceived),
    contractCount,
    receiptRate: contractTotal ? Math.round((contractReceived / contractTotal) * 100) : 0,
    incomeByCategory,
    trend,
    byLawyer: Object.values(byLawyer).sort((a, b) => b.received - a.received),
  });
});

/* ----------------------------- 接口：待办 ----------------------------- */
get('/api/todos', (req, res, params, body, ctx, query) => {
  let list = db.table('todos').slice();
  const users = userMap();
  if (query.status) list = list.filter((t) => t.status === query.status);
  if (query.ownerId) list = list.filter((t) => t.ownerId === query.ownerId);
  if (query.caseId) list = list.filter((t) => t.caseId === query.caseId);
  const order = { overdue: 0, pending: 1, doing: 2, done: 3 };
  list.sort((a, b) => (order[a.status] - order[b.status]) || String(a.dueDate).localeCompare(String(b.dueDate)));
  const page = paginate(list, query);
  page.items = page.items.map((t) => {
    const c = t.caseId ? db.find('cases', t.caseId) : null;
    const cust = t.customerId ? db.find('customers', t.customerId) : null;
    return Object.assign({}, t, {
      case: c ? { id: c.id, no: c.no, title: c.title } : null,
      customer: cust ? { id: cust.id, name: cust.name } : null,
      owner: briefUser(users[t.ownerId]),
      overdue: t.status !== 'done' && t.dueDate && t.dueDate < today(),
    });
  });
  send(res, 200, page);
});

post('/api/todos', (req, res, params, body, ctx) => {
  if (!body.title) return send(res, 400, { error: '请填写待办事项' });
  const row = db.insert('todos', {
    title: body.title,
    caseId: body.caseId || null,
    customerId: body.customerId || null,
    dueDate: body.dueDate || today(),
    status: 'pending',
    ownerId: body.ownerId || ctx.user.id,
  });
  log(ctx.user.id, 'todo.create', '新增待办', row.title);
  send(res, 200, row);
});

put('/api/todos/:id', (req, res, params, body, ctx) => {
  const t = db.find('todos', params.id);
  if (!t) return send(res, 404, { error: '待办不存在' });
  const patch = {};
  ['title', 'dueDate', 'status', 'ownerId', 'caseId', 'customerId'].forEach((k) => { if (body[k] !== undefined) patch[k] = body[k]; });
  const row = db.update('todos', t.id, patch);
  log(ctx.user.id, 'todo.update', '更新待办', `${row.title} → ${row.status}`);
  send(res, 200, row);
});

del('/api/todos/:id', (req, res, params, ctx) => {
  const t = db.find('todos', params.id);
  if (!t) return send(res, 404, { error: '待办不存在' });
  db.remove('todos', t.id);
  send(res, 200, { ok: true });
});

/* ----------------------------- 接口：业务交接 ----------------------------- */
get('/api/handovers', (req, res) => {
  const users = userMap();
  const list = db.table('handovers').slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  send(res, 200, {
    items: list.map((h) => Object.assign({}, h, {
      fromUser: briefUser(users[h.fromUserId]),
      toUser: briefUser(users[h.toUserId]),
      customers: (h.customerIds || []).map((id) => db.find('customers', id)).filter(Boolean).map((c) => ({ id: c.id, name: c.name, level: c.level, phone: c.phone })),
      cases: (h.caseIds || []).map((id) => db.find('cases', id)).filter(Boolean).map((c) => ({ id: c.id, no: c.no, title: c.title, stage: c.stage })),
    })),
    // 可供交接的人员（含已离职）
    leavingUsers: db.table('users').filter((u) => u.status === 'left' || u.role === 'lawyer').map(auth.publicUser),
  });
});

post('/api/handovers', (req, res, params, body, ctx) => {
  const fromUserId = body.fromUserId;
  const toUserId = body.toUserId;
  if (!fromUserId || !toUserId) return send(res, 400, { error: '请选择移交人与接任人' });
  if (fromUserId === toUserId) return send(res, 400, { error: '移交人与接任人不能相同' });

  const customers = db.table('customers').filter((c) => c.ownerId === fromUserId);
  const cases = db.table('cases').filter((c) => c.ownerId === fromUserId);
  const docs = db.table('caseDocs').filter((d) => cases.some((c) => c.id === d.caseId));
  const openTodos = db.table('todos').filter((t) => cases.some((c) => c.id === t.caseId) && t.status !== 'done');

  const row = db.insert('handovers', {
    fromUserId, toUserId,
    customerIds: customers.map((c) => c.id),
    caseIds: cases.map((c) => c.id),
    items: { customerArchive: false, openCases: false, nodes: false, documents: false, newOwner: false },
    status: 'processing',
    note: body.note || '',
    customerCount: customers.length,
    caseCount: cases.length,
    docCount: docs.length,
    todoCount: openTodos.length,
    startedAt: nowIso(),
    completedAt: null,
  });
  log(ctx.user.id, 'handover.create', '发起业务交接', `交接客户 ${customers.length} 位、案件 ${cases.length} 件`);
  send(res, 200, row);
});

/** 交接确认：勾选清单项，全部完成则真正移交数据 */
put('/api/handovers/:id', (req, res, params, body, ctx) => {
  const h = db.find('handovers', params.id);
  if (!h) return send(res, 404, { error: '交接记录不存在' });
  const items = Object.assign({}, h.items, body.items || {});
  const allDone = ['customerArchive', 'openCases', 'nodes', 'documents', 'newOwner'].every((k) => items[k]);
  const patch = { items };
  if (body.note !== undefined) patch.note = body.note;

  if (allDone && h.status !== 'done') {
    // 执行实际移交
    (h.customerIds || []).forEach((id) => {
      const c = db.find('customers', id);
      if (c) db.update('customers', id, { ownerId: h.toUserId, handedOver: true });
    });
    (h.caseIds || []).forEach((id) => {
      const c = db.find('cases', id);
      if (c) {
        const team = (c.teamIds || []).filter((x) => x !== h.fromUserId);
        if (!team.includes(h.toUserId)) team.push(h.toUserId);
        db.update('cases', id, { ownerId: h.toUserId, teamIds: team, handoverStatus: '已交接' });
      }
    });
    // 待办顺延
    db.table('todos').filter((t) => (h.caseIds || []).includes(t.caseId) && t.status !== 'done')
      .forEach((t) => db.update('todos', t.id, { ownerId: h.toUserId }));
    patch.status = 'done';
    patch.completedAt = nowIso();
    // 说明：交接只移交业务数据（客户/案件/待办责任人），不改动人员在职状态，
    // 账号停用属于人事操作，由管理员在「团队成员」中单独处理，避免误禁在职账号。
    log(ctx.user.id, 'handover.complete', '完成业务交接', `客户 ${(h.customerIds || []).length} 位、案件 ${(h.caseIds || []).length} 件已移交`);
  }
  const row = db.update('handovers', h.id, patch);
  send(res, 200, row);
});

/* ----------------------------- 接口：成员与日志 ----------------------------- */
get('/api/users', (req, res) => {
  const list = db.table('users').map((u) => {
    const cases = db.table('cases').filter((c) => c.ownerId === u.id);
    const active = cases.filter((c) => c.status === 'active').length;
    const customers = db.table('customers').filter((c) => c.ownerId === u.id).length;
    return Object.assign(auth.publicUser(u), { caseCount: cases.length, activeCaseCount: active, customerCount: customers });
  });
  send(res, 200, { items: list });
});

post('/api/users', (req, res, params, body, ctx) => {
  if (ctx.user.role !== 'admin') return send(res, 403, { error: '仅管理员可新增成员' });
  const { username, password, name } = body;
  if (!username || !password || !name) return send(res, 400, { error: '账号、密码、姓名均为必填' });
  if (db.table('users').some((u) => u.username === username)) return send(res, 400, { error: '账号已存在' });
  const email = normalizeEmail(body.email);
  if (email) {
    if (!EMAIL_RE.test(email)) return send(res, 400, { error: '邮箱格式不正确' });
    if (db.table('users').some((u) => normalizeEmail(u.email) === email)) return send(res, 400, { error: '该邮箱已被其他账号使用' });
  }
  const row = db.insert('users', {
    username, password: auth.hashPassword(password), name, email,
    title: body.title || '执业律师', role: body.role || 'lawyer', status: 'active',
    phone: body.phone || '', color: body.color || '#1E3D2F', joinDate: body.joinDate || today(), specialty: body.specialty || '',
  });
  log(ctx.user.id, 'user.create', '新增成员', `${name}（${username}${email ? ' / ' + email : ''}）`);
  send(res, 200, auth.publicUser(row));
});

put('/api/users/:id', (req, res, params, body, ctx) => {
  if (ctx.user.role !== 'admin') return send(res, 403, { error: '仅管理员可修改成员' });
  const u = db.find('users', params.id);
  if (!u) return send(res, 404, { error: '成员不存在' });
  const allowed = ['name', 'title', 'role', 'status', 'phone', 'color', 'specialty', 'leftDate'];
  const patch = {};
  allowed.forEach((k) => { if (body[k] !== undefined) patch[k] = body[k]; });
  if (body.email !== undefined) {
    const email = normalizeEmail(body.email);
    if (email) {
      if (!EMAIL_RE.test(email)) return send(res, 400, { error: '邮箱格式不正确' });
      if (db.table('users').some((x) => x.id !== u.id && normalizeEmail(x.email) === email)) {
        return send(res, 400, { error: '该邮箱已被其他账号使用' });
      }
    }
    patch.email = email;
  }
  if (body.password) patch.password = auth.hashPassword(body.password);
  const row = db.update('users', u.id, patch);
  log(ctx.user.id, 'user.update', '修改成员', row.name);
  send(res, 200, auth.publicUser(row));
});

get('/api/logs', (req, res, params, body, ctx, query) => {
  const users = userMap();
  let list = db.table('logs').slice().reverse();
  if (query.q) {
    const q = query.q.toLowerCase();
    list = list.filter((l) => [l.action, l.target, l.detail].join(' ').toLowerCase().includes(q));
  }
  const page = paginate(list, query);
  page.items = page.items.map((l) => Object.assign({}, l, { user: briefUser(users[l.userId]) }));
  send(res, 200, page);
});

/* ----------------------------- HTTP 处理 ----------------------------- */
function send(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

/* 静态资源版本号：取 assets 目录最新修改时间。
   HTML 输出时自动给 /assets/... 追加 ?v=xxx，
   代码一更新 URL 就变，浏览器不会再用旧脚本（单页应用尤为主要）。 */
function computeAssetVersion() {
  let max = 0;
  (function walk(dir) {
    let list = [];
    try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const it of list) {
      const p = path.join(dir, it.name);
      if (it.isDirectory()) walk(p);
      else { try { const s = fs.statSync(p); if (s.mtimeMs > max) max = s.mtimeMs; } catch (e) {} }
    }
  })(path.join(PUBLIC_DIR, 'assets'));
  return Math.floor(max || Date.now()).toString(36);
}
const ASSET_V_CACHE = { v: '', at: 0 };
function assetVersion() {
  const now = Date.now();
  if (ASSET_V_CACHE.v && now - ASSET_V_CACHE.at < 3000) return ASSET_V_CACHE.v;
  ASSET_V_CACHE.v = computeAssetVersion();
  ASSET_V_CACHE.at = now;
  return ASSET_V_CACHE.v;
}
const injectAssetVersion = (html, share) => {
  const v = assetVersion();
  // 托管平台（如工作台云）要求每个请求都带 sharecode，静态资源同样需要，
  // 否则 CSS/JS 会被网关拦成「链接不完整」页面。
  const tail = share ? `&sharecode=${encodeURIComponent(share)}` : '';
  return html.replace(/(src|href)="(\/assets\/[^"?]+)(?:\?[^"]*)?"/g, (m, attr, url) => `${attr}="${url}?v=${v}${tail}"`);
};

/* 把 CSS / JS 直接内联进 HTML。
   部分托管平台的网关会校验分享码并在转发前剥离查询串：服务端拿不到 sharecode，
   也就没法让子资源请求带上它，而缺 sharecode 的子资源会被直接 403，
   结果是页面无样式、脚本不执行。内联后页面不再发起任何子资源请求，链路最短。 */
const INLINE_CACHE = new Map(); // key: 相对路径@mtime → 文件内容
function readAsset(rel) {
  const base = path.join(PUBLIC_DIR, 'assets');
  const fp = path.normalize(path.join(base, rel));
  if (!fp.startsWith(base)) return null;
  try {
    const st = fs.statSync(fp);
    if (!st.isFile()) return null;
    const key = rel + '@' + Math.floor(st.mtimeMs).toString(36);
    if (INLINE_CACHE.has(key)) return INLINE_CACHE.get(key);
    const content = fs.readFileSync(fp, 'utf8');
    INLINE_CACHE.set(key, content);
    return content;
  } catch (e) { return null; }
}

function inlineAssets(html) {
  html = html.replace(/<link\b[^>]*href="\/assets\/([^"?]+)(?:\?[^"]*)?"[^>]*>/g, (m, rel) => {
    if (!/\.css$/i.test(rel)) return m;
    const css = readAsset(rel);
    return css === null ? m : `<style>\n${css}\n</style>`;
  });
  html = html.replace(/<script\b[^>]*src="\/assets\/([^"?]+)(?:\?[^"]*)?"[^>]*><\/script>/g, (m, rel) => {
    const js = readAsset(rel);
    // 内联脚本里若出现 </script 会提前闭合，需转义
    return js === null ? m : `<script>\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>`;
  });
  return html;
}

function serveStatic(req, res, pathname) {
  // SPA 入口
  let rel = pathname === '/' ? '/login.html' : pathname;
  if (rel === '/app' || rel === '/app/') rel = '/app.html';
  const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<meta charset="utf-8"><body style="font-family:sans-serif;padding:60px;background:#F7F5F0;color:#1E3D2F"><h1 style="font-size:22px">页面不存在</h1><p><a href="/" style="color:#1E3D2F">返回登录页</a></p></body>');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const noCache = ext === '.html' || ext === '.js' || ext === '.css';
    const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;

    // HTML 需要注入资源版本号，内容随 assets 变化，因此不参与 304 协商
    if (ext === '.html') {
      let html = '';
      // 托管平台要求所有请求携带 sharecode，页面内的资源引用需要继承
      let share = '';
      try { share = String((url.parse(req.url, true).query || {}).sharecode || ''); } catch (e) { share = ''; }
      try { html = inlineAssets(injectAssetVersion(fs.readFileSync(filePath, 'utf8'), share)); } catch (e) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('读取页面失败');
        return;
      }
      const buf = Buffer.from(html, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': buf.length,
        'Cache-Control': 'no-store',
      });
      res.end(buf);
      return;
    }

    // 带条件请求命中则直接 304，避免每次重下；未命中才回 200
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { ETag: etag, 'Cache-Control': noCache ? 'no-cache' : 'public, max-age=3600' });
      res.end();
      return;
    }
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': noCache ? 'no-cache' : 'public, max-age=3600',
      ETag: etag,
      'Last-Modified': st.mtime.toUTCString(),
    };
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 5 * 1024 * 1024) {
        reject(new Error('请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (e) {
        reject(new Error('JSON 格式错误'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url, true);
  const pathname = decodeURIComponent(parsed.pathname || '/');
  const query = parsed.query || {};

  // 安全响应头
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');

  if (!pathname.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405); res.end('Method Not Allowed'); return;
    }
    return serveStatic(req, res, pathname);
  }

  if (pathname === '/api/health') {
    return send(res, 200, { ok: true, time: nowIso(), version: '1.0.0' });
  }

  const m = matchRoute(req.method, pathname);
  if (!m) return send(res, 404, { error: '接口不存在' });

  let body = {};
  if (req.method !== 'GET' && req.method !== 'DELETE') {
    try { body = await readBody(req); } catch (e) { return send(res, 400, { error: e.message }); }
  }

  const { user, token } = authUser(req);
  if (!PUBLIC_PATHS.includes(pathname)) {
    if (!user) return send(res, 401, { error: '登录已过期，请重新登录' });
  }

  try {
    await m.handler(req, res, m.params, body, { user, token }, query);
  } catch (err) {
    console.error('[api error]', req.method, pathname, err);
    if (!res.headersSent) send(res, 500, { error: '服务端异常：' + err.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[lawcrm] 服务已启动 http://${HOST}:${PORT}`);
});

process.on('SIGTERM', () => { db.save(); server.close(() => process.exit(0)); });
process.on('SIGINT', () => { db.save(); server.close(() => process.exit(0)); });
