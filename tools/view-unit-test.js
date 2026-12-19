/* 视图单元测试：待办复选框勾选 + 编辑弹窗（含办案进度） */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (name, cond, detail) => {
  if (cond) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail ? '  → ' + detail : '')); }
};

const dom = new JSDOM('<!doctype html><html><body><div id="view"></div><div id="modalHost"></div></body></html>', {
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  url: 'http://localhost/',
});
const w = dom.window;
const doc = w.document;

/* ---------------- 桩 ---------------- */
const toasts = [];
const puts = [];
let modalOpts = null;

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

w.UI = {
  esc,
  todayStr: () => '2026-11-25',
  daysBetween: (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000),
  icon: () => '<svg></svg>',
  emptyState: () => '<div class="empty"></div>',
  pager: () => '',
  avatar: () => '<span class="av"></span>',
  fmtDate: (d) => String(d || ''),
  todoBadge: (s) => '<span class="badge">' + s + '</span>',
  toast: (m, t) => toasts.push(m),
  openModal: (opts) => {
    modalOpts = opts;
    doc.getElementById('modalHost').innerHTML =
      '<div id="modalBody">' + (opts.body || '') + '</div>' +
      '<div id="modalFoot">' + (opts.foot || '') + '</div>';
  },
  closeModal: () => { doc.getElementById('modalHost').innerHTML = ''; },
  formValues: (form) => {
    const out = {};
    Array.prototype.forEach.call(form.querySelectorAll('[name]'), (el) => { out[el.name] = el.value; });
    return out;
  },
};

const TODO_ID = 'td_1';
const CASE_ID = 'ca_1';
const NODES = [
  { id: 'nd_1', name: '立案受理', status: 'done', date: '2026-11-01' },
  { id: 'nd_2', name: '证据交换', status: 'done', date: '2026-11-10' },
  { id: 'nd_3', name: '庭前会议', status: 'pending', date: '' },
  { id: 'nd_4', name: '开庭审理', status: 'pending', date: '' },
  { id: 'nd_5', name: '判决调解', status: 'pending', date: '' },
];
const todoRow = {
  id: TODO_ID, title: '提交补充证据', status: 'pending', dueDate: '2026-11-28',
  ownerId: 'u_1', caseId: CASE_ID,
  case: { id: CASE_ID, no: 'YQ-2026-018', title: '远航科技合同纠纷案' },
  customer: { id: 'cu_1', name: '北京远航科技有限公司' },
  owner: { id: 'u_1', name: '李思' },
};

w.API = {
  user: { id: 'u_9', name: '于志远' },
  get: async (p) => {
    if (p === '/todos') return { items: [todoRow], total: 1 };
    if (p === '/cases/' + CASE_ID) {
      return { id: CASE_ID, no: 'YQ-2026-018', title: '远航科技合同纠纷案', stage: '办案中', progress: 40, nodes: NODES.map((n) => ({ ...n })) };
    }
    return { items: [] };
  },
  put: async (p, body) => { puts.push({ path: p, body }); return { ok: true }; },
  post: async () => ({ ok: true }),
  del: async () => ({ ok: true }),
};

let rendered = 0;
w.App = {
  data: { users: [{ id: 'u_1', name: '李思', title: '执业律师', status: 'active' }, { id: 'u_2', name: '王雪', title: '执业律师', status: 'active' }] },
  renderRoute: () => { rendered++; },
};
w.Views = {};

/* ---------------- 加载视图 ---------------- */
w.eval(fs.readFileSync(path.join(ROOT, 'public/assets/js/views/todos.js'), 'utf8'));
w.eval(fs.readFileSync(path.join(ROOT, 'public/assets/js/views/cases.js'), 'utf8'));

const app = { setActions() {}, setNavCounts() {}, data: w.App.data };
const view = () => doc.getElementById('view');

(async () => {
  await w.Views.todos.render(view(), app);
  await sleep(60);

  /* ---- 1. 复选框 ---- */
  const boxes = doc.querySelectorAll('input.todo-box');
  check('渲染出原生复选框', boxes.length === 1, '数量=' + boxes.length);
  check('复选框类型为 checkbox', boxes[0] && boxes[0].type === 'checkbox');
  check('复选框未勾选（待处理）', boxes[0] && boxes[0].checked === false);
  check('复选框带 onchange 处理', /Views\.todos\.toggle/.test(boxes[0].getAttribute('onchange') || ''), boxes[0].getAttribute('onchange'));
  check('复选框带提示文案', (boxes[0].getAttribute('title') || '').includes('已完成'), boxes[0].getAttribute('title'));
  check('表头显示「完成」列', (doc.querySelector('thead') || {}).textContent.includes('完成'));

  /* ---- 2. 编辑按钮 ---- */
  const editBtns = Array.prototype.filter.call(doc.querySelectorAll('button.btn-link'), (b) => b.textContent.trim() === '编辑');
  check('每行都有编辑按钮', editBtns.length === 1, '数量=' + editBtns.length);
  check('编辑按钮指向 openEdit', /openEdit\('td_1'\)/.test(editBtns[0].getAttribute('onclick') || ''), editBtns[0].getAttribute('onclick'));

  /* ---- 3. 点击复选框 → 调接口 + 勾选态可见 ---- */
  puts.length = 0;
  boxes[0].checked = true;
  boxes[0].dispatchEvent(new w.Event('change', { bubbles: true }));
  await sleep(80);
  check('勾选调用 PUT /todos/:id', puts.length === 1 && puts[0].path === '/todos/' + TODO_ID, JSON.stringify(puts[0] || null));
  check('提交状态为 done', puts[0] && puts[0].body.status === 'done', JSON.stringify(puts[0] && puts[0].body));
  check('勾选后提示已完成', toasts.some((t) => t.includes('已完成')), toasts.join(' | '));
  check('勾选后按钮短暂禁用防重复提交', boxes[0].disabled === true);

  await sleep(600);
  check('延时后刷新列表', rendered >= 1, 'rendered=' + rendered);

  /* ---- 4. 编辑弹窗 ---- */
  await w.Views.todos.openEdit(TODO_ID);
  await sleep(120);
  check('打开编辑弹窗', !!modalOpts, 'modal=' + !!modalOpts);
  const body = doc.getElementById('modalBody');
  check('弹窗含待办标题输入', !!body.querySelector('[name="title"]') && body.querySelector('[name="title"]').value === '提交补充证据');
  check('弹窗含责任人选择', !!body.querySelector('[name="ownerId"]'));
  check('弹窗含案件阶段下拉', !!doc.getElementById('teStage'), 'stage=' + !!doc.getElementById('teStage'));
  check('阶段下拉预选当前阶段', doc.getElementById('teStage') && doc.getElementById('teStage').value === '办案中', doc.getElementById('teStage') && doc.getElementById('teStage').value);
  check('阶段含全部 6 个选项', doc.getElementById('teStage') && doc.getElementById('teStage').options.length === 6);
  const nodeBoxes = doc.querySelectorAll('[data-node]');
  check('弹窗含 5 个关键节点', nodeBoxes.length === 5, '数量=' + nodeBoxes.length);
  check('已完成节点默认勾选', nodeBoxes[0].checked && nodeBoxes[1].checked && !nodeBoxes[2].checked);
  check('显示当前办理进度', (doc.getElementById('teProg') || {}).textContent === '40%', (doc.getElementById('teProg') || {}).textContent);

  /* ---- 5. 勾节点实时算进度 ---- */
  nodeBoxes[2].checked = true;
  nodeBoxes[2].dispatchEvent(new w.Event('change', { bubbles: true }));
  check('勾选节点后进度实时更新为 60%', (doc.getElementById('teProg') || {}).textContent === '60%', (doc.getElementById('teProg') || {}).textContent);

  /* ---- 6. 保存：待办 + 节点 + 阶段 ---- */
  puts.length = 0;
  doc.querySelector('[name="title"]').value = '提交补充证据（已整理）';
  doc.getElementById('teStage').value = '待结案';
  nodeBoxes[4].checked = true;
  doc.getElementById('teSave').dispatchEvent(new w.Event('click', { bubbles: true }));
  await sleep(300);

  const todoPut = puts.find((p) => p.path === '/todos/' + TODO_ID);
  check('保存提交待办修改', !!todoPut && todoPut.body.title.includes('已整理'), JSON.stringify(todoPut || null));
  const nodePuts = puts.filter((p) => p.path.indexOf('/nodes/') > -1);
  check('仅提交变更的节点（2 个）', nodePuts.length === 2, '数量=' + nodePuts.length + ' ' + nodePuts.map((n) => n.path).join(','));
  check('节点 3 置为已完成', nodePuts.some((p) => p.path.endsWith('/nd_3') && p.body.status === 'done'));
  check('节点 5 置为已完成', nodePuts.some((p) => p.path.endsWith('/nd_5') && p.body.status === 'done'));
  const stagePut = puts.find((p) => p.path === '/cases/' + CASE_ID);
  check('保存案件阶段', !!stagePut && stagePut.body.stage === '待结案', JSON.stringify(stagePut || null));
  check('保存后关闭弹窗并刷新', toasts.some((t) => t.startsWith('已保存')));

  /* ---- 7. 案件抽屉内的待办复选框 ---- */
  doc.getElementById('modalHost').innerHTML = '';
  w.Views.cases.open = undefined; // 避免抽屉渲染依赖
  const caseTodoHtml = (function () {
    // 直接检查 cases.js 生成的待办行模板
    const src = fs.readFileSync(path.join(ROOT, 'public/assets/js/views/cases.js'), 'utf8');
    return src;
  })();
  check('案件详情待办也改为原生复选框', /<input type="checkbox" class="todo-box"/.test(caseTodoHtml));

  console.log('\n合计：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  process.exit(fail ? 1 : 0);
})();
