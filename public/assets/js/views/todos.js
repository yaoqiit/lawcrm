/* 待办提醒：超期预警 · 截止排期 */
(function (w) {
  'use strict';

  var U = w.UI;
  var state = { filter: 'open', page: 1, size: 20 };

  function query() {
    var q = { page: state.page, size: state.size };
    if (state.filter === 'open') q.status = '';
    if (state.filter === 'done') q.status = 'done';
    return q;
  }

  w.Views.todos = {
    meta: { title: '待办提醒', sub: '超期预警 · 截止日期排期' },

    render: async function (el, app) {
      app.setActions('<button class="btn btn-primary btn-sm" onclick="Views.todos.openCreate()">' + U.icon('plus', 14) + ' 新增待办</button>');
      el.classList.add('view-wide');

      var all = await API.get('/todos', { size: 300 });
      var items = all.items;
      state.map = {};
      items.forEach(function (t) { state.map[t.id] = t; });
      var today = U.todayStr();
      var overdue = items.filter(function (t) { return t.status !== 'done' && t.dueDate < today; });
      var todayDue = items.filter(function (t) { return t.status !== 'done' && t.dueDate === today; });
      var weekDue = items.filter(function (t) {
        var d = U.daysBetween(today, t.dueDate);
        return t.status !== 'done' && d > 0 && d <= 7;
      });
      app.setNavCounts({ todos: overdue.length });

      var filtered = items.filter(function (t) {
        if (state.filter === 'open') return t.status !== 'done';
        if (state.filter === 'done') return t.status === 'done';
        if (state.filter === 'overdue') return t.status !== 'done' && t.dueDate < today;
        return true;
      });
      var total = filtered.length;
      var pages = Math.max(1, Math.ceil(total / state.size));
      if (state.page > pages) state.page = pages;
      var pageItems = filtered.slice((state.page - 1) * state.size, state.page * state.size);

      el.innerHTML =
        '<div class="grid g-3">' +
          '<div class="stat-card"><div class="stat-top"><span class="stat-icon" style="background:var(--danger-bg);color:var(--danger)">' + U.icon('alert', 16) + '</span>' +
            '<span class="stat-label">已超期</span></div>' +
            '<div class="stat-value" style="color:var(--danger)">' + overdue.length + '<span class="unit">项</span></div>' +
            '<div class="stat-foot">需立即确认责任人并重新排期</div></div>' +
          '<div class="stat-card tone-sand"><div class="stat-top"><span class="stat-icon sand">' + U.icon('clock', 16) + '</span>' +
            '<span class="stat-label">今日到期</span></div>' +
            '<div class="stat-value">' + todayDue.length + '<span class="unit">项</span></div>' +
            '<div class="stat-foot">当天需完成的事项</div></div>' +
          '<div class="stat-card"><div class="stat-top"><span class="stat-icon ink">' + U.icon('calendar', 16) + '</span>' +
            '<span class="stat-label">未来 7 天</span></div>' +
            '<div class="stat-value">' + weekDue.length + '<span class="unit">项</span></div>' +
            '<div class="stat-foot">提前安排，避免节点延误</div></div>' +
        '</div>' +

        '<div class="toolbar mt-16">' +
          '<div class="chip-group">' +
            [['open', '待处理'], ['overdue', '已超期'], ['done', '已完成'], ['all', '全部']].map(function (f) {
              return '<button class="chip ' + (state.filter === f[0] ? 'active' : '') + '" onclick="Views.todos.setFilter(\'' + f[0] + '\')">' + f[1] + '</button>';
            }).join('') +
          '</div>' +
          '<div class="spacer"></div>' +
          '<span class="tiny muted">共 ' + total + ' 项</span>' +
        '</div>' +

        '<div class="card">' +
          (pageItems.length ? '<div class="table-wrap"><table class="tbl"><thead><tr>' +
            '<th class="col-title">待办事项</th><th>关联案件</th><th>责任人</th><th>截止日期</th><th>状态</th><th></th>' +
            '</tr></thead><tbody>' + pageItems.map(function (t) {
              var isOver = t.status !== 'done' && t.dueDate < today;
              var days = U.daysBetween(today, t.dueDate);
              return '<tr>' +
                '<td><div class="cell-main ' + (t.status === 'done' ? 'strike' : '') + '">' + U.esc(t.title) + '</div>' +
                  (t.customer ? '<div class="cell-sub">' + U.esc(t.customer.name) + '</div>' : '') + '</td>' +
                '<td class="small">' + (t.case
                  ? '<a href="javascript:void 0" onclick="Views.cases.open(\'' + t.case.id + '\')" class="truncate" style="display:block">' + U.esc(t.case.title) + '</a>' +
                    '<span class="tiny muted" style="font-family:var(--mono)">' + U.esc(t.case.no) + '</span>'
                  : '<span class="muted">—</span>') + '</td>' +
                '<td><div class="flex-center gap-6">' + U.avatar(t.owner, 'sm') + '<span class="small">' + U.esc((t.owner || {}).name || '—') + '</span></div></td>' +
                '<td class="small nowrap">' + U.fmtDate(t.dueDate) +
                  (t.status !== 'done' ? '<div class="tiny ' + (isOver ? '' : 'muted') + '" style="color:' + (isOver ? 'var(--danger)' : 'inherit') + '">' +
                    (isOver ? '超期 ' + Math.abs(days) + ' 天' : days === 0 ? '今天到期' : '还有 ' + days + ' 天') + '</div>' : '') + '</td>' +
                '<td>' + U.todoBadge(t.status, isOver) + '</td>' +
                '<td class="nowrap"><div class="row-actions">' +
                  '<button type="button" class="btn-mini" data-edit="' + t.id + '" onclick="Views.todos.openEdit(\'' + t.id + '\')">' +
                    U.icon('edit', 12) + '<span>编辑</span></button>' +
                  '<button type="button" class="btn-mini danger" onclick="Views.todos.remove(\'' + t.id + '\')">' +
                    U.icon('trash', 12) + '<span>删除</span></button>' +
                '</div></td>' +
                '</tr>';
            }).join('') + '</tbody></table></div>'
            : U.emptyState('没有待处理事项，保持这个节奏', 'check')) +
          (pages > 1 ? U.pager({ page: state.page, pages: pages, total: total }, 'Views.todos.page') : '') +
        '</div>';
    },

    setFilter: function (f) { state.filter = f; state.page = 1; App.renderRoute(); },
    page: function (p) { state.page = p; App.renderRoute(); },

    // 编辑待办：可同时调整关联案件的办理进度（阶段 + 关键节点）
    openEdit: function (id) {
      var t = (state.map || {})[id];
      if (!t) { U.toast('待办不存在，请刷新后重试', 'error'); return; }
      var p = t.caseId ? API.get('/cases/' + t.caseId).catch(function () { return null; }) : Promise.resolve(null);
      p.then(function (c) { buildEdit(t, c); });
    },

    remove: async function (id) {
      try {
        await API.del('/todos/' + id);
        U.toast('已删除', 'ok');
        App.renderRoute();
      } catch (e) { U.toast(e.message, 'error'); }
    },

    openCreate: function () {
      API.get('/cases', { size: 200 }).then(function (cases) {
        U.openModal({
          title: '新增待办',
          body: '<form id="tdForm" class="form-grid">' +
            '<div class="field full"><label>待办事项 *</label><input class="input" name="title" placeholder="如：证据保全申请"></div>' +
            '<div class="field full"><label>关联案件</label><select class="select" name="caseId" id="tdCase"><option value="">不关联</option>' +
              cases.items.map(function (c) { return '<option value="' + c.id + '">' + U.esc(c.no) + ' ' + U.esc(c.title) + '</option>'; }).join('') +
            '</select></div>' +
            '<div class="field"><label>截止日期</label><input class="input" type="date" name="dueDate" value="' + U.todayStr() + '"></div>' +
            '<div class="field"><label>责任人</label><select class="select" name="ownerId">' +
              (App.data.users || []).filter(function (u) { return u.status === 'active'; })
                .map(function (u) { return '<option value="' + u.id + '"' + (u.id === (API.user || {}).id ? ' selected' : '') + '>' + U.esc(u.name) + '</option>'; }).join('') +
            '</select></div>' +
          '</form>',
          foot: '<button class="btn btn-ghost" onclick="UI.closeModal()">取消</button><button class="btn btn-primary" id="tdSave">保存</button>',
        });
        document.getElementById('tdSave').onclick = async function () {
          var v = U.formValues(document.getElementById('tdForm'));
          if (!v.title) { U.toast('请填写待办事项', 'error'); return; }
          var c = cases.items.find(function (x) { return x.id === v.caseId; });
          if (c) v.customerId = c.customerId;
          this.disabled = true;
          try {
            await API.post('/todos', v);
            U.closeModal(); U.toast('待办已添加', 'ok'); App.renderRoute();
          } catch (e) { U.toast(e.message, 'error'); this.disabled = false; }
        };
      });
    },
  };

  /* ------------------------- 编辑弹窗（含办案进度） ------------------------- */
  var STAGES = ['咨询', '受理', '办案中', '待结案', '已结案', '已归档'];
  var STATUS_OPTS = [['pending', '待处理'], ['doing', '进行中'], ['done', '已完成']];

  function buildEdit(t, c) {
    var users = (App.data.users || []).filter(function (u) { return u.status === 'active'; });

    var body =
      '<form id="teForm" class="form-grid">' +
        '<div class="field full"><label>待办事项 *</label>' +
          '<input class="input" name="title" value="' + U.esc(t.title || '') + '"></div>' +
        '<div class="field"><label>截止日期</label>' +
          '<input class="input" type="date" name="dueDate" value="' + U.esc(t.dueDate || '') + '"></div>' +
        '<div class="field"><label>状态</label><select class="select" name="status">' +
          STATUS_OPTS.map(function (s) {
            var on = t.status === s[0] || (s[0] === 'pending' && t.status === 'overdue');
            return '<option value="' + s[0] + '"' + (on ? ' selected' : '') + '>' + s[1] + '</option>';
          }).join('') + '</select>' +
          '<div class="tiny muted" style="margin-top:5px;line-height:1.6">改为「已完成」后，该待办会移入「已完成」页签</div></div>' +
        '<div class="field full"><label>责任人</label><select class="select" name="ownerId">' +
          users.map(function (u) {
            return '<option value="' + u.id + '"' + (u.id === t.ownerId ? ' selected' : '') + '>' +
              U.esc(u.name) + (u.title ? ' · ' + U.esc(u.title) : '') + '</option>';
          }).join('') + '</select></div>' +
      '</form>';

    if (c) {
      body +=
        '<div class="edit-sec">' +
          '<div class="edit-sec-h">' + U.icon('case', 15) + '<span>关联案件办理进度</span></div>' +
          '<div class="edit-case">' + U.esc(c.no || '') + ' · ' + U.esc(c.title || '') + '</div>' +
          '<div class="edit-stage">' +
            '<label class="ef-label">案件阶段</label>' +
            '<select class="select" id="teStage">' +
              STAGES.map(function (s) {
                return '<option value="' + s + '"' + (c.stage === s ? ' selected' : '') + '>' + s + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<div class="ef-label" style="margin:16px 0 4px">关键节点（勾选即完成，进度自动重算）</div>' +
          '<div class="node-list">' +
            (c.nodes || []).map(function (n) {
              return '<label class="node-row">' +
                '<input type="checkbox" class="todo-box" data-node="' + n.id + '"' + (n.status === 'done' ? ' checked' : '') + '>' +
                '<span class="node-name">' + U.esc(n.name) + '</span>' +
                '<span class="node-date">' + (n.status === 'done' && n.date ? U.fmtDate(n.date) : '未完成') + '</span>' +
              '</label>';
            }).join('') +
          '</div>' +
          '<div class="edit-prog">当前办理进度 <b id="teProg">' + (c.progress || 0) + '%</b></div>' +
        '</div>';
    }

    U.openModal({
      title: '编辑待办',
      sub: c ? '可同时修改关联案件的办理进度' : '待办事项修改',
      body: body,
      foot: '<button class="btn btn-ghost" onclick="UI.closeModal()">取消</button>' +
            '<button class="btn btn-primary" id="teSave">保存</button>',
    });

    // 勾选节点时实时预览进度
    var boxes = document.querySelectorAll('[data-node]');
    if (boxes.length) {
      Array.prototype.forEach.call(boxes, function (b) {
        b.addEventListener('change', function () {
          var done = Array.prototype.filter.call(boxes, function (x) { return x.checked; }).length;
          var el = document.getElementById('teProg');
          if (el) el.textContent = Math.round((done / boxes.length) * 100) + '%';
        });
      });
    }

    var saveBtn = document.getElementById('teSave');
    saveBtn.onclick = async function () {
      var v = U.formValues(document.getElementById('teForm'));
      if (!v.title) { U.toast('请填写待办事项', 'error'); return; }
      saveBtn.disabled = true;
      try {
        await API.put('/todos/' + t.id, {
          title: v.title, dueDate: v.dueDate, status: v.status, ownerId: v.ownerId,
        });
        if (c) {
          var oldStatus = {};
          (c.nodes || []).forEach(function (n) { oldStatus[n.id] = n.status; });
          for (var i = 0; i < boxes.length; i++) {
            var nid = boxes[i].getAttribute('data-node');
            var want = boxes[i].checked ? 'done' : 'pending';
            if (oldStatus[nid] !== want) {
              await API.put('/cases/' + c.id + '/nodes/' + nid, { status: want });
            }
          }
          // 节点变更后系统会按进度自动重算阶段，用户手选的阶段最后落定
          var stageEl = document.getElementById('teStage');
          if (stageEl && stageEl.value !== c.stage) {
            await API.put('/cases/' + c.id, { stage: stageEl.value });
          }
        }
        U.closeModal();
        U.toast('已保存：' + v.title, 'ok');
        App.renderRoute();
      } catch (e) {
        U.toast(e.message, 'error');
        saveBtn.disabled = false;
      }
    };
  }
})(window);
