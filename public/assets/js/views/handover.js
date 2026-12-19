/* 业务交接：原负责人 → 交接确认 → 接任人员 */
(function (w) {
  'use strict';

  var U = w.UI;

  var CHECK_ITEMS = [
    ['customerArchive', '客户档案', '客户基本信息与联系方式'],
    ['openCases', '在办案件', '案件主体与办理进度'],
    ['nodes', '待办节点', '关键节点与截止日期'],
    ['documents', '案件文书', '起诉状、证据清单等材料'],
    ['newOwner', '新负责人', '统一更新承办与协办'],
  ];

  var sel = { from: '', to: '' };

  w.Views.handover = {
    meta: { title: '业务交接', sub: '人员流动 · 客户案件完整移交' },

    render: async function (el, app) {
      var res = await Promise.all([API.get('/handovers')]);
      var hs = res[0];
      var users = w.__handoverUsers || [];
      var active = users.filter(function (u) { return u.status === 'active'; });
      var leaving = users.filter(function (u) { return u.status === 'left'; });

      if (!sel.from && leaving.length) sel.from = leaving[0].id;
      if (!sel.from && active.length) sel.from = active[0].id;
      if (!sel.to) sel.to = (active.find(function (u) { return u.id !== sel.from; }) || {}).id || '';

      app.setActions('<button class="btn btn-primary btn-sm" onclick="Views.handover.openCreate()">' + U.icon('plus', 14) + ' 发起交接</button>');

      el.innerHTML =
        '<div class="handover-hero">' +
          '<div class="hh-left">' +
            '<div class="hh-eyebrow">人员流动 · 业务不断档</div>' +
            '<h2>律师离职，客户和案件也能完整交接</h2>' +
            '<p>客户档案、在办案件、关键节点、案件文书与待办事项一次性移交，接任律师打开系统即可继续办理。</p>' +
          '</div>' +
          '<div class="hh-stats">' +
            '<div><b>' + hs.items.length + '</b><span>交接记录</span></div>' +
            '<div><b>' + hs.items.filter(function (h) { return h.status === 'done'; }).length + '</b><span>已完成</span></div>' +
            '<div><b>' + leaving.length + '</b><span>离所人员</span></div>' +
          '</div>' +
        '</div>' +

        '<div class="section-title"><h2>发起交接</h2><span class="hint">选择移交人与接任人，逐项确认后完成移交</span></div>' +
        '<div class="card card-pad">' +
          '<div class="handover-flow">' +
            '<div class="person-card">' +
              '<div class="role">原负责人</div>' +
              '<div id="fromPreview"></div>' +
              '<div class="field mt-16"><label for="fromSel">移交人</label>' +
                '<select class="select" id="fromSel" onchange="Views.handover.pick(\'from\', this.value)">' +
                  users.map(function (u) {
                    return '<option value="' + u.id + '"' + (u.id === sel.from ? ' selected' : '') + '>' + U.esc(u.name) + '（' + U.esc(u.title) + (u.status === 'left' ? '· 已离所' : '') + '）</option>';
                  }).join('') +
                '</select></div>' +
            '</div>' +
            '<div class="handover-check">' +
              '<div class="h">交接确认清单</div>' +
              CHECK_ITEMS.map(function (it) {
                return '<div class="check-row"><span class="ic">' + U.icon('check', 11) + '</span>' +
                  '<div><div>' + it[1] + '</div><div class="tiny" style="color:#8ea396">' + it[2] + '</div></div>' +
                  '<span class="st">待确认</span></div>';
              }).join('') +
              '<div class="tiny" style="color:#8ea396;margin-top:12px;line-height:1.6">发起后可逐项勾选，全部确认后系统自动完成客户与案件的责任人变更，待办事项同步顺延。</div>' +
            '</div>' +
            '<div class="person-card">' +
              '<div class="role">接任人员</div>' +
              '<div id="toPreview"></div>' +
              '<div class="field mt-16"><label for="toSel">接任人</label>' +
                '<select class="select" id="toSel" onchange="Views.handover.pick(\'to\', this.value)">' +
                  active.map(function (u) {
                    return '<option value="' + u.id + '"' + (u.id === sel.to ? ' selected' : '') + '>' + U.esc(u.name) + '（' + U.esc(u.title) + '）</option>';
                  }).join('') +
                '</select></div>' +
            '</div>' +
          '</div>' +
          '<div class="flex-center gap-12 mt-16">' +
            '<div class="tiny muted">交接只变更客户与案件的责任人；如需停用原账号，请到「团队成员」中调整状态。</div>' +
            '<button class="btn btn-primary ml-auto" onclick="Views.handover.create()">' + U.icon('transfer', 15) + ' 发起交接</button>' +
          '</div>' +
        '</div>' +

        '<div class="section-title"><h2>交接记录</h2><span class="hint">共 ' + hs.items.length + ' 条</span></div>' +
        (hs.items.length ? hs.items.map(function (h) {
          var doneCount = CHECK_ITEMS.filter(function (it) { return h.items && h.items[it[0]]; }).length;
          return '<div class="card handover-record">' +
            '<div class="hr-head">' +
              '<div class="hr-flow">' + U.avatar(h.fromUser, '') +
                '<div class="hr-person"><b>' + U.esc((h.fromUser || {}).name || '—') + '</b><span>' + U.esc((h.fromUser || {}).title || '') + '</span></div>' +
                '<span class="hr-arrow">' + U.icon('arrow', 16) + '</span>' +
                U.avatar(h.toUser, '') +
                '<div class="hr-person"><b>' + U.esc((h.toUser || {}).name || '—') + '</b><span>' + U.esc((h.toUser || {}).title || '') + '</span></div>' +
              '</div>' +
              '<div class="ml-auto flex-center gap-10">' +
                U.badge(h.status === 'done' ? '已完成' : '交接中', h.status === 'done' ? 'green' : 'amber') +
                '<span class="tiny muted">' + U.fmtDateTime(h.completedAt || h.createdAt) + '</span>' +
                '<button class="btn btn-ghost btn-sm" onclick="Views.handover.open(\'' + h.id + '\')">查看详情</button>' +
              '</div>' +
            '</div>' +
            '<div class="hr-stats">' +
              '<div><b>' + h.customerCount + '</b><span>客户档案</span></div>' +
              '<div><b>' + h.caseCount + '</b><span>在办案件</span></div>' +
              '<div><b>' + h.docCount + '</b><span>案件文书</span></div>' +
              '<div><b>' + h.todoCount + '</b><span>待办顺延</span></div>' +
              '<div class="hr-progress"><div class="progress-row"><div class="progress"><i style="width:' + (doneCount / 5 * 100) + '%"></i></div>' +
                '<span class="pct">' + doneCount + '/5</span></div></div>' +
            '</div>' +
          '</div>';
        }).join('') : '<div class="card">' + U.emptyState('暂无交接记录', 'transfer') + '</div>');

      renderPreviews();
    },

    pick: function (who, id) {
      sel[who] = id;
      renderPreviews();
    },

    refresh: function () { App.renderRoute(); },

    create: async function () {
      if (!sel.from || !sel.to) { U.toast('请选择移交人与接任人', 'error'); return; }
      if (sel.from === sel.to) { U.toast('移交人与接任人不能相同', 'error'); return; }
      var ok = await U.confirmAction({
        title: '发起业务交接',
        text: '系统将把该负责人名下的全部客户与在办案件纳入交接清单，确认后逐项核对即可完成移交。',
        confirmText: '发起交接',
      });
      if (!ok) return;
      try {
        var h = await API.post('/handovers', { fromUserId: sel.from, toUserId: sel.to });
        U.toast('交接已发起，请逐项确认', 'ok');
        App.renderRoute();
        setTimeout(function () { w.Views.handover.open(h.id); }, 300);
      } catch (e) { U.toast(e.message, 'error'); }
    },

    open: async function (id) {
      var data = await API.get('/handovers');
      var h = data.items.find(function (x) { return x.id === id; });
      if (!h) return;
      var doneCount = CHECK_ITEMS.filter(function (it) { return h.items && h.items[it[0]]; }).length;

      var body =
        '<div class="handover-flow" style="grid-template-columns:1fr 1.1fr 1fr">' +
          '<div class="person-card">' +
            '<div class="role">原负责人</div>' + U.avatar(h.fromUser, 'xl') +
            '<div class="nm">' + U.esc((h.fromUser || {}).name || '—') + '</div>' +
            '<div class="st">' + U.esc((h.fromUser || {}).title || '') + (h.fromUser && h.fromUser.status === 'left' ? ' · 已离所' : '') + '</div>' +
          '</div>' +
          '<div class="handover-check">' +
            '<div class="h">交接确认 ' + doneCount + ' / 5</div>' +
            CHECK_ITEMS.map(function (it) {
              var done = !!(h.items && h.items[it[0]]);
              return '<div class="check-row ' + (done ? 'done' : '') + '">' +
                '<span class="ic">' + U.icon('check', 11) + '</span>' +
                '<div style="flex:1"><div>' + it[1] + '</div><div class="tiny" style="color:#8ea396">' + it[2] + '</div></div>' +
                (h.status === 'done' || done
                  ? '<span class="st" style="color:#a9d6b9">已确认</span>'
                  : '<button class="btn-link" style="color:#e3cf9f" onclick="Views.handover.check(\'' + h.id + '\',\'' + it[0] + '\')">确认</button>') +
                '</div>';
            }).join('') +
            (h.status === 'done'
              ? '<div class="tiny" style="color:#a9d6b9;margin-top:10px">交接完成时间：' + U.fmtDateTime(h.completedAt) + '</div>'
              : '<button class="btn btn-primary btn-sm btn-block mt-12" onclick="Views.handover.checkAll(\'' + h.id + '\')">一键确认全部</button>') +
          '</div>' +
          '<div class="person-card">' +
            '<div class="role">接任人员</div>' + U.avatar(h.toUser, 'xl') +
            '<div class="nm">' + U.esc((h.toUser || {}).name || '—') + '</div>' +
            '<div class="st">' + U.esc((h.toUser || {}).title || '') + '</div>' +
          '</div>' +
        '</div>' +

        '<div class="info-panel mt-16">' +
          '<div class="h">' + U.icon('users', 14) + ' 客户资料完整转交（' + h.customers.length + ' 位）</div>' +
          (h.customers.length ? h.customers.map(function (c) {
            return '<div class="kv"><span class="k">' + U.esc(c.name) + '</span>' +
              '<span class="v">' + U.levelBadge(c.level) + ' <span class="muted small">' + U.esc(c.phone || '') + '</span></span></div>';
          }).join('') : '<div class="tiny muted">无客户需要转交</div>') +
        '</div>' +

        '<div class="info-panel">' +
          '<div class="h">' + U.icon('case', 14) + ' 在办案件同步接续（' + h.cases.length + ' 件）</div>' +
          (h.cases.length ? h.cases.map(function (c) {
            return '<div class="kv"><span class="k truncate" style="max-width:300px">' + U.esc(c.title) + '<br><span class="tiny muted" style="font-family:var(--mono)">' + U.esc(c.no) + '</span></span>' +
              '<span class="v">' + U.stageBadge(c.stage) + '</span></div>';
          }).join('') : '<div class="tiny muted">无案件需要交接</div>') +
        '</div>' +

        (h.note ? '<div class="info-panel"><div class="h">' + U.icon('log', 14) + ' 交接说明</div><p class="small muted">' + U.esc(h.note) + '</p></div>' : '');

      U.openDrawer({
        title: '业务交接详情',
        sub: '发起时间 ' + U.fmtDateTime(h.createdAt) + ' · ' +
          (h.status === 'done' ? '<span class="badge green">已完成</span>' : '<span class="badge amber">进行中</span>'),
        body: body,
        foot: '<button class="btn btn-ghost" onclick="UI.closeDrawer()">关闭</button>',
      });
    },

    check: async function (id, key) {
      var data = await API.get('/handovers');
      var h = data.items.find(function (x) { return x.id === id; });
      if (!h) return;
      var items = Object.assign({}, h.items);
      items[key] = true;
      try {
        var res = await API.put('/handovers/' + id, { items: items });
        if (res.status === 'done') {
          U.toast('交接已全部完成，责任人已更新', 'ok');
          U.closeDrawer();
          App.renderRoute();
        } else {
          U.toast('已确认 ' + (CHECK_ITEMS.find(function (i) { return i[0] === key; }) || [])[1], 'ok');
          View.open(id);
        }
      } catch (e) { U.toast(e.message, 'error'); }
    },

    checkAll: async function (id) {
      var ok = await U.confirmAction({
        title: '确认全部交接项',
        text: '确认后系统将把客户、案件、待办的责任人统一变更为接任人，原负责人名下不再留存在办业务。',
        confirmText: '确认并完成交接',
      });
      if (!ok) return;
      try {
        var items = {};
        CHECK_ITEMS.forEach(function (i) { items[i[0]] = true; });
        var res = await API.put('/handovers/' + id, { items: items });
        U.toast(res.status === 'done' ? '交接已完成' : '状态已更新', 'ok');
        U.closeDrawer();
        App.renderRoute();
      } catch (e) { U.toast(e.message, 'error'); }
    },
  };

  var View = w.Views.handover;

  function renderPreviews() {
    var all = w.__handoverUsers || [];
    var from = all.find(function (u) { return u.id === sel.from; });
    var to = all.find(function (u) { return u.id === sel.to; });
    var fp = document.getElementById('fromPreview');
    var tp = document.getElementById('toPreview');
    if (fp) {
      fp.innerHTML = from
        ? U.avatar(from, 'xl') + '<div class="nm">' + U.esc(from.name) + '</div>' +
          '<div class="st">' + U.esc(from.title) + (from.status === 'left' ? ' · 已离所' : '') + '</div>' +
          '<div class="pv-stats"><span>客户 <b>' + from.customerCount + '</b></span><span>案件 <b>' + from.caseCount + '</b></span></div>'
        : '<div class="tiny muted">请选择移交人</div>';
    }
    if (tp) {
      tp.innerHTML = to
        ? U.avatar(to, 'xl') + '<div class="nm">' + U.esc(to.name) + '</div>' +
          '<div class="st">' + U.esc(to.title) + '</div>' +
          '<div class="pv-stats"><span>当前在办 <b>' + to.activeCaseCount + '</b></span></div>'
        : '<div class="tiny muted">请选择接任人</div>';
    }
  }

  // 缓存用户负载数据，供预览区使用
  var _render = View.render;
  View.render = async function (el, app) {
    var usersRes = await API.get('/users');
    w.__handoverUsers = usersRes.items;
    await _render.call(View, el, app);
  };
})(window);
