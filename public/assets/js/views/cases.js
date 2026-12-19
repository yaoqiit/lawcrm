/* 案件管理：办理进度 · 关键节点 · 案件文书 */
(function (w) {
  'use strict';

  var U = w.UI;
  var state = { page: 1, size: 15, q: '', stage: '', type: '', ownerId: '', customerId: '' };
  var STAGES = ['咨询', '受理', '办案中', '待结案', '已结案', '已归档'];
  var NODE_ICON = { done: 'check', doing: 'clock', pending: 'clock' };

  function query() {
    return {
      page: state.page, size: state.size, q: state.q, stage: state.stage,
      type: state.type, ownerId: state.ownerId, customerId: state.customerId,
    };
  }

  function chipsHtml() {
    var items = [['', '全部']].concat(STAGES.map(function (s) { return [s, s]; }));
    return '<div class="chip-group">' + items.map(function (it) {
      return '<button class="chip ' + (state.stage === it[0] ? 'active' : '') + '" onclick="Views.cases.setStage(\'' + it[0] + '\')">' + it[1] + '</button>';
    }).join('') + '</div>';
  }

  function rowHtml(c) {
    var overdue = c.nextHearing && c.status === 'active' && c.nextHearing < U.todayStr();
    return '<tr class="clickable" onclick="Views.cases.open(\'' + c.id + '\')">' +
      '<td style="max-width:300px"><div class="cell-main truncate">' + U.esc(c.title) + '</div>' +
        '<div class="cell-sub num" style="font-family:var(--mono)">' + U.esc(c.no) + '</div></td>' +
      '<td><div class="small">' + U.esc((c.customer || {}).name || '—') + '</div>' +
        '<div class="cell-sub">' + U.esc((c.customer || {}).type === 'company' ? '企业' : '个人') + '</div></td>' +
      '<td class="small muted nowrap">' + U.esc(c.type) + '</td>' +
      '<td>' + U.stageBadge(c.stage) + '</td>' +
      '<td style="min-width:118px"><div class="progress-row"><div class="progress"><i style="width:' + c.progress + '%"></i></div>' +
        '<span class="pct">' + c.progress + '%</span></div></td>' +
      '<td><div class="flex-center gap-6">' + U.avatar(c.owner, 'sm') +
        '<span class="small">' + U.esc((c.owner || {}).name || '—') + '</span></div></td>' +
      '<td class="small nowrap">' + (c.nextHearing
        ? (overdue ? '<span class="badge red">' + U.esc(c.nextHearing) + '</span>' : U.esc(c.nextHearing))
        : '<span class="muted">—</span>') + '</td>' +
      '<td class="small num">' + c.docCount + ' 份</td>' +
      '<td class="small">' + (c.openTodoCount ? '<span class="badge amber">' + c.openTodoCount + ' 项</span>' : '<span class="muted">—</span>') + '</td>' +
      '</tr>';
  }

  var View = {
    meta: { title: '案件管理', sub: '关键节点推进 · 文书归档 · 进度可查' },

    render: async function (el, app) {
      if (app.currentQuery.q) { state.q = app.currentQuery.q; state.page = 1; }
      if (app.currentQuery.customerId) { state.customerId = app.currentQuery.customerId; state.page = 1; }

      var ownerSel = '<option value="">全部承办人</option>' + (App.data.users || [])
        .filter(function (u) { return u.status === 'active' && u.role !== 'finance'; })
        .map(function (u) { return '<option value="' + u.id + '"' + (u.id === state.ownerId ? ' selected' : '') + '>' + U.esc(u.name) + '</option>'; }).join('');

      el.innerHTML =
        '<div class="toolbar">' +
          '<div class="search-inline">' + U.icon('search', 14) +
            '<input id="caseSearch" type="search" placeholder="搜索案号 / 案件名称 / 法院" value="' + U.esc(state.q) + '" aria-label="搜索案件">' +
          '</div>' +
          chipsHtml() +
          '<select class="mini" id="caseOwner" aria-label="按承办人筛选">' + ownerSel + '</select>' +
          '<div class="spacer"></div>' +
          '<button class="btn btn-primary btn-sm" onclick="Views.cases.openCreate()">' + U.icon('plus', 14) + ' 新建案件</button>' +
        '</div>' +
        (state.customerId ? '<div class="filter-note">已按客户筛选，<button class="btn-link" onclick="Views.cases.clearCustomer()">清除筛选</button></div>' : '') +
        '<div id="caseList"></div>';

      var s = document.getElementById('caseSearch');
      s.addEventListener('input', U.debounce(function () { state.q = s.value.trim(); state.page = 1; load(); }, 320));
      document.getElementById('caseOwner').addEventListener('change', function () {
        state.ownerId = this.value; state.page = 1; load();
      });

      await load();
    },

    setStage: function (st) {
      state.stage = st;
      state.page = 1;
      App.renderRoute();
    },

    clearCustomer: function () {
      state.customerId = '';
      App.renderRoute();
    },

    open: async function (id) {
      var c = await API.get('/cases/' + id);
      var users = App.data.users || [];

      var nodesHtml = c.nodes.map(function (n) {
        var action = n.status === 'done'
          ? '<button class="btn-link" onclick="Views.cases.setNode(\'' + c.id + '\',\'' + n.id + '\',\'pending\')">撤销</button>'
          : '<button class="btn-link" onclick="Views.cases.setNode(\'' + c.id + '\',\'' + n.id + '\',\'done\')">标记完成</button>';
        return '<div class="tl-item ' + (n.status === 'done' ? 'done' : n.status === 'doing' ? 'doing' : 'pending') + '">' +
          '<span class="tl-dot"></span>' +
          '<div class="tl-title">' + U.esc(n.name) +
            (n.status === 'done' ? '<span class="badge green">已完成</span>'
              : n.status === 'doing' ? '<span class="badge amber">进行中</span>'
              : '<span class="badge gray">待推进</span>') +
            '<span class="ml-auto">' + action + '</span>' +
          '</div>' +
          '<div class="tl-meta">' + (n.date ? U.fmtDate(n.date) + ' · ' + U.esc((n.operator || {}).name || '') : '尚未记录办理日期') + '</div>' +
          '</div>';
      }).join('');

      var docsHtml = c.docs.length ? c.docs.map(function (d) {
        return '<div class="doc-row">' +
          '<span class="doc-ic">' + U.icon('doc', 14) + '</span>' +
          '<div style="min-width:0;flex:1"><div class="doc-n truncate">' + U.esc(d.name) + '</div>' +
          '<div class="tiny muted">' + U.fmtDate(d.createdAt) + ' · ' + U.esc((d.uploader || {}).name || '') + ' · ' + Math.round(d.size / 1024) + ' KB</div></div>' +
          '<button class="icon-btn" title="删除" onclick="Views.cases.removeDoc(\'' + c.id + '\',\'' + d.id + '\')">' + U.icon('trash', 14) + '</button>' +
          '</div>';
      }).join('') : '<div class="tiny muted" style="padding:8px 0">暂无案件文书</div>';

      var todoHtml = c.todos.length ? c.todos.map(function (t) {
        return '<div class="todo-row">' +
          '<input type="checkbox" class="todo-box" ' + (t.status === 'done' ? 'checked' : '') +
            ' onchange="Views.cases.toggleTodo(\'' + t.id + '\',\'' + c.id + '\',this)" aria-label="切换完成状态">' +
          '<div style="min-width:0;flex:1"><div class="tr-t ' + (t.status === 'done' ? 'strike' : '') + '">' + U.esc(t.title) + '</div>' +
          '<div class="tiny muted">截止 ' + U.fmtDate(t.dueDate) + ' · ' + U.esc((t.owner || {}).name || '') + '</div></div>' +
          U.todoBadge(t.status, t.dueDate < U.todayStr()) +
          '</div>';
      }).join('') : '<div class="tiny muted" style="padding:8px 0">暂无待办</div>';

      var moneyHtml = c.contracts.length ? c.contracts.map(function (x) {
        var rate = x.amount ? Math.round((x.received / x.amount) * 100) : 0;
        return '<div class="kv"><span class="k">' + U.esc(x.title) + '</span>' +
          '<span class="v">' + U.fmtMoney(x.amount) + ' <span class="tiny" style="color:var(--ok)">已收 ' + rate + '%</span></span></div>';
      }).join('') : '<div class="tiny muted" style="padding:6px 0">暂未关联合同</div>';

      U.openDrawer({
        title: U.esc(c.title),
        sub: '<span class="num" style="font-family:var(--mono)">' + U.esc(c.no) + '</span> · ' + U.esc(c.type) + ' · ' + U.esc(c.court || '未指定法院'),
        body:
          '<div class="drawer-actions">' +
            '<button class="btn btn-soft btn-sm" onclick="Views.cases.addDoc(\'' + c.id + '\')">' + U.icon('plus', 13) + ' 登记文书</button>' +
            '<button class="btn btn-soft btn-sm" onclick="Views.cases.addTodo(\'' + c.id + '\')">' + U.icon('check', 13) + ' 新增待办</button>' +
            '<button class="btn btn-ghost btn-sm" onclick="Views.cases.edit(\'' + c.id + '\')">' + U.icon('edit', 13) + ' 编辑案件</button>' +
            '<button class="btn btn-ghost btn-sm ml-auto" onclick="UI.closeDrawer();Views.customers.open(\'' + c.customerId + '\')">查看客户</button>' +
          '</div>' +

          '<div class="info-panel">' +
            '<div class="flex-center gap-10 mb-12"><div style="flex:1"><div class="tiny muted">办理进度</div>' +
              '<div class="flex-center gap-8"><span style="font-size:22px;font-weight:800;color:var(--ink)">' + c.progress + '%</span>' +
              U.stageBadge(c.stage) + '</div></div>' +
              '<div style="text-align:right"><div class="tiny muted">标的金额</div><div class="strong num">' + U.fmtWan(c.amount) + '</div></div>' +
            '</div>' +
            '<div class="progress"><i style="width:' + c.progress + '%"></i></div>' +
            '<div class="detail-grid mt-16">' +
              '<div class="detail-item"><div class="k">承办律师</div><div class="v">' + U.esc((c.owner || {}).name || '—') + '</div></div>' +
              '<div class="detail-item"><div class="k">下次开庭</div><div class="v">' + (c.nextHearing ? U.fmtDate(c.nextHearing) : '—') + '</div></div>' +
              '<div class="detail-item"><div class="k">立案时间</div><div class="v">' + U.fmtDate(c.createdAt) + '</div></div>' +
              '<div class="detail-item"><div class="k">协作团队</div><div class="v">' + (c.team.length ? c.team.map(function (t) { return U.esc(t.name); }).join('、') : '—') + '</div></div>' +
            '</div>' +
          '</div>' +

          '<div class="info-panel">' +
            '<div class="h">' + U.icon('clock', 14) + ' 关键节点</div>' +
            '<div class="timeline">' + nodesHtml + '</div>' +
          '</div>' +

          '<div class="info-panel">' +
            '<div class="h">' + U.icon('doc', 14) + ' 案件文书 <span class="badge gray" style="margin-left:auto">' + c.docs.length + ' 份</span></div>' +
            docsHtml +
          '</div>' +

          '<div class="info-panel">' +
            '<div class="h">' + U.icon('check', 14) + ' 待办事项 <span class="badge gray" style="margin-left:auto">' + c.todos.filter(function (t) { return t.status !== 'done'; }).length + ' 项未完成</span></div>' +
            todoHtml +
          '</div>' +

          '<div class="info-panel">' +
            '<div class="h">' + U.icon('wallet', 14) + ' 费用与回款</div>' +
            moneyHtml +
          '</div>',
        foot: '<button class="btn btn-ghost" onclick="UI.closeDrawer()">关闭</button>' +
          (c.status === 'active' ? '<button class="btn btn-primary" onclick="Views.cases.closeCase(\'' + c.id + '\')">标记结案</button>' : ''),
      });
    },

    setNode: async function (caseId, nodeId, status) {
      try {
        await API.put('/cases/' + caseId + '/nodes/' + nodeId, { status: status });
        U.toast(status === 'done' ? '节点已完成，进度已更新' : '节点已回退', 'ok');
        View.open(caseId);
        if (document.getElementById('caseList')) load();
      } catch (e) { U.toast(e.message, 'error'); }
    },

    toggleTodo: async function (todoId, caseId, el) {
      try {
        var todo = (await API.get('/todos', { caseId: caseId, size: 100 })).items.find(function (t) { return t.id === todoId; });
        var next = todo && todo.status === 'done' ? 'pending' : 'done';
        if (el) el.disabled = true;
        await API.put('/todos/' + todoId, { status: next });
        U.toast(next === 'done' ? '待办已完成' : '已恢复为待处理', 'ok');
        setTimeout(function () { View.open(caseId); }, 420);
      } catch (e) { if (el) el.disabled = false; U.toast(e.message, 'error'); }
    },

    addDoc: function (caseId) {
      U.openModal({
        title: '登记案件文书',
        sub: '记录文书名称与归档日期，便于案件材料统一查阅',
        body: '<form id="docForm" class="form-grid">' +
          '<div class="field full"><label>文书名称 *</label><input class="input" name="name" placeholder="如：起诉状.pdf、证据清单.pdf"></div>' +
          '<div class="field"><label>文件类型</label><select class="select" name="ext"><option value="pdf">PDF</option><option value="docx">Word</option><option value="xlsx">Excel</option><option value="jpg">图片</option></select></div>' +
          '<div class="field"><label>文件大小（KB）</label><input class="input" name="size" type="number" min="1" value="320"></div>' +
        '</form>',
        foot: '<button class="btn btn-ghost" onclick="UI.closeModal()">取消</button><button class="btn btn-primary" id="docSave">保存</button>',
      });
      document.getElementById('docSave').onclick = async function () {
        var v = U.formValues(document.getElementById('docForm'));
        if (!v.name) { U.toast('请填写文书名称', 'error'); return; }
        v.size = Number(v.size || 320) * 1024;
        this.disabled = true;
        try {
          await API.post('/cases/' + caseId + '/docs', v);
          U.closeModal();
          U.toast('文书已登记', 'ok');
          View.open(caseId);
        } catch (e) { U.toast(e.message, 'error'); this.disabled = false; }
      };
    },

    removeDoc: async function (caseId, docId) {
      var ok = await U.confirmAction({ title: '删除文书', text: '确认删除该文书记录？', danger: true });
      if (!ok) return;
      try {
        await API.del('/cases/' + caseId + '/docs/' + docId);
        U.toast('已删除', 'ok');
        View.open(caseId);
      } catch (e) { U.toast(e.message, 'error'); }
    },

    addTodo: function (caseId) {
      U.openModal({
        title: '新增待办',
        body: '<form id="todoForm" class="form-grid">' +
          '<div class="field full"><label>待办事项 *</label><input class="input" name="title" placeholder="如：证据保全申请、庭前会议准备"></div>' +
          '<div class="field"><label>截止日期</label><input class="input" type="date" name="dueDate" value="' + U.todayStr() + '"></div>' +
          '<div class="field"><label>责任人</label><select class="select" name="ownerId">' +
            (App.data.users || []).filter(function (u) { return u.status === 'active'; })
              .map(function (u) { return '<option value="' + u.id + '">' + U.esc(u.name) + '</option>'; }).join('') +
          '</select></div>' +
        '</form>',
        foot: '<button class="btn btn-ghost" onclick="UI.closeModal()">取消</button><button class="btn btn-primary" id="todoSave">保存</button>',
      });
      document.getElementById('todoSave').onclick = async function () {
        var v = U.formValues(document.getElementById('todoForm'));
        if (!v.title) { U.toast('请填写待办事项', 'error'); return; }
        this.disabled = true;
        try {
          await API.post('/todos', Object.assign({ caseId: caseId }, v));
          U.closeModal();
          U.toast('待办已添加', 'ok');
          View.open(caseId);
        } catch (e) { U.toast(e.message, 'error'); this.disabled = false; }
      };
    },

    closeCase: async function (caseId) {
      var ok = await U.confirmAction({ title: '标记结案', text: '结案后案件将归档保存，办案节点停止推进。' });
      if (!ok) return;
      try {
        await API.put('/cases/' + caseId, { status: 'closed', stage: '已结案', progress: 100 });
        U.toast('案件已结案', 'ok');
        U.closeDrawer();
        load();
      } catch (e) { U.toast(e.message, 'error'); }
    },

    edit: async function (id) {
      var c = await API.get('/cases/' + id);
      U.openModal({
        title: '编辑案件',
        body: '<form id="caseEditForm" class="form-grid">' +
          '<div class="field full"><label>案件名称</label><input class="input" name="title" value="' + U.esc(c.title) + '"></div>' +
          '<div class="field"><label>当前阶段</label><select class="select" name="stage">' +
            STAGES.map(function (s) { return '<option' + (s === c.stage ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label>办理进度（%）</label><input class="input" type="number" name="progress" min="0" max="100" value="' + c.progress + '"></div>' +
          '<div class="field"><label>承办法院</label><input class="input" name="court" value="' + U.esc(c.court || '') + '"></div>' +
          '<div class="field"><label>下次开庭</label><input class="input" type="date" name="nextHearing" value="' + (c.nextHearing || '') + '"></div>' +
          '<div class="field"><label>标的金额（元）</label><input class="input" type="number" name="amount" value="' + (c.amount || 0) + '"></div>' +
          '<div class="field"><label>承办律师</label><select class="select" name="ownerId">' +
            (App.data.users || []).filter(function (u) { return u.status === 'active' && u.role !== 'finance'; })
              .map(function (u) { return '<option value="' + u.id + '"' + (u.id === c.ownerId ? ' selected' : '') + '>' + U.esc(u.name) + '</option>'; }).join('') +
          '</select></div>' +
        '</form>',
        foot: '<button class="btn btn-ghost" onclick="UI.closeModal()">取消</button><button class="btn btn-primary" id="caseEditSave">保存</button>',
      });
      document.getElementById('caseEditSave').onclick = async function () {
        var v = U.formValues(document.getElementById('caseEditForm'));
        this.disabled = true;
        try {
          await API.put('/cases/' + id, v);
          U.closeModal();
          U.toast('案件已更新', 'ok');
          View.open(id);
          if (document.getElementById('caseList')) load();
        } catch (e) { U.toast(e.message, 'error'); this.disabled = false; }
      };
    },

    openCreate: async function (presetCustomerId) {
      var data = await API.get('/customers', { size: 200 });
      var custs = data.items;
      if (!custs.length) {
        U.toast('请先创建客户', 'error');
        return;
      }
      var types = App.data.caseTypes || [];
      U.openModal({
        title: '新建案件',
        sub: '创建后系统会自动生成五个关键节点',
        body: '<form id="caseForm" class="form-grid">' +
          '<div class="field full"><label>案件名称 *</label><input class="input" name="title" placeholder="如：北京远航科技合同纠纷案"></div>' +
          '<div class="field full"><label>委托客户 *</label><select class="select" name="customerId">' +
            custs.map(function (c) { return '<option value="' + c.id + '"' + (c.id === presetCustomerId ? ' selected' : '') + '>' + U.esc(c.name) + '（' + U.esc(c.phone || '无电话') + '）</option>'; }).join('') +
          '</select></div>' +
          '<div class="field"><label>案由类型</label><select class="select" name="type">' +
            types.map(function (t) { return '<option>' + U.esc(t) + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label>承办法院</label><input class="input" name="court" placeholder="如：北京市朝阳区人民法院"></div>' +
          '<div class="field"><label>标的金额（元）</label><input class="input" type="number" name="amount" min="0" step="1000" placeholder="200000"></div>' +
          '<div class="field"><label>下次开庭</label><input class="input" type="date" name="nextHearing"></div>' +
          '<div class="field"><label>承办律师</label><select class="select" name="ownerId">' +
            (App.data.users || []).filter(function (u) { return u.status === 'active' && u.role !== 'finance'; })
              .map(function (u) { return '<option value="' + u.id + '"' + (u.id === (API.user || {}).id ? ' selected' : '') + '>' + U.esc(u.name) + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="field"><label>初始阶段</label><select class="select" name="stage"><option>受理</option><option>咨询</option><option>办案中</option></select></div>' +
        '</form>',
        foot: '<button class="btn btn-ghost" onclick="UI.closeModal()">取消</button><button class="btn btn-primary" id="caseSave">创建案件</button>',
      });
      document.getElementById('caseSave').onclick = async function () {
        var v = U.formValues(document.getElementById('caseForm'));
        if (!v.title) { U.toast('请填写案件名称', 'error'); return; }
        this.disabled = true;
        try {
          var c = await API.post('/cases', v);
          U.closeModal();
          U.toast('案件已创建', 'ok');
          if (document.getElementById('caseList')) load();
          View.open(c.id);
        } catch (e) { U.toast(e.message, 'error'); this.disabled = false; }
      };
    },
  };

  async function load() {
    var host = document.getElementById('caseList');
    if (!host) return;
    host.innerHTML = '<div class="card card-pad"><div class="skeleton" style="height:20px;width:40%"></div><div class="skeleton mt-12" style="height:18px"></div><div class="skeleton mt-8" style="height:18px"></div></div>';
    try {
      var data = await API.get('/cases', query());
      if (!data.items.length) {
        host.innerHTML = '<div class="card">' + U.emptyState('没有符合条件的案件', 'case') + '</div>';
        return;
      }
      host.innerHTML = '<div class="card" style="overflow:hidden">' +
        '<div class="table-wrap"><table class="tbl"><thead><tr>' +
        '<th>案件 / 案号</th><th>委托客户</th><th>案由</th><th>阶段</th><th>办理进度</th><th>承办</th><th>下次开庭</th><th>文书</th><th>待办</th>' +
        '</tr></thead><tbody>' + data.items.map(rowHtml).join('') + '</tbody></table></div>' +
        U.pager(data, 'Views.cases.page') + '</div>';
    } catch (e) {
      host.innerHTML = '<div class="card card-pad"><p style="color:var(--danger)">' + U.esc(e.message) + '</p></div>';
    }
  }

  View.page = function (p) { state.page = p; load(); };
  View.refresh = load;
  w.Views.cases = View;
})(window);
