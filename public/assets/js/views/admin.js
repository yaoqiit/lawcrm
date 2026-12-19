/* 团队成员 & 操作日志 */
(function (w) {
  'use strict';

  var U = w.UI;
  var logState = { page: 1, q: '' };

  w.Views.users = {
    meta: { title: '团队成员', sub: '人员 · 角色 · 在办负载' },

    render: async function (el, app) {
      var data = await API.get('/users');
      var items = data.items;
      var isAdmin = (API.user || {}).role === 'admin';
      var activeCount = items.filter(function (u) { return u.status === 'active'; }).length;

      app.setActions(isAdmin
        ? '<button class="btn btn-primary btn-sm" onclick="Views.users.openCreate()">' + U.icon('plus', 14) + ' 新增成员</button>'
        : '');

      el.innerHTML =
        '<div class="grid g-4">' +
          card('团队人数', activeCount + '<span class="unit">人</span>', '其中执业律师 ' + items.filter(function (u) { return u.role === 'lawyer' && u.status === 'active'; }).length + ' 人') +
          card('在办案件', items.reduce(function (s, u) { return s + u.activeCaseCount; }, 0) + '<span class="unit">件</span>', '全员在办总量') +
          card('服务客户', items.reduce(function (s, u) { return s + u.customerCount; }, 0) + '<span class="unit">位</span>', '含已结案客户') +
          card('已离所', items.filter(function (u) { return u.status === 'left'; }).length + '<span class="unit">人</span>', '案件已由接任人承接') +
        '</div>' +

        '<div class="card mt-16">' +
          '<div class="card-head"><h3>成员列表</h3><div class="spacer"></div><span class="sub">共 ' + items.length + ' 人</span></div>' +
          '<div class="table-wrap"><table class="tbl"><thead><tr>' +
            '<th>成员</th><th>账号</th><th>登录邮箱</th><th>角色</th><th>在办案件</th><th>服务客户</th><th>入职时间</th><th>状态</th>' + (isAdmin ? '<th></th>' : '') +
          '</tr></thead><tbody>' + items.map(function (u) {
            return '<tr>' +
              '<td><div class="flex-center gap-10">' + U.avatar(u, '') +
                '<div><div class="cell-main">' + U.esc(u.name) + '</div><div class="cell-sub">' + U.esc(u.title || '') + '</div></div></div></td>' +
              '<td class="small num">' + U.esc(u.username) + '</td>' +
              '<td class="small">' + (u.email ? U.esc(u.email) : '<span class="muted">未绑定</span>') + '</td>' +
              '<td>' + U.badge(u.role === 'admin' ? '管理员' : u.role === 'finance' ? '财务' : '律师', u.role === 'admin' ? 'ink' : 'gray') + '</td>' +
              '<td class="num">' + u.activeCaseCount + '</td>' +
              '<td class="num">' + u.customerCount + '</td>' +
              '<td class="small nowrap">' + U.fmtDate(u.joinDate) + '</td>' +
              '<td>' + (u.status === 'active' ? U.badge('在职', 'green') : U.badge('已离所', 'gray')) + '</td>' +
              (isAdmin ? '<td><button class="btn-link" onclick="Views.users.edit(\'' + u.id + '\')">编辑</button></td>' : '') +
              '</tr>';
          }).join('') + '</tbody></table></div>' +
        '</div>';
    },

    openCreate: function () {
      U.openModal({
        title: '新增成员',
        body: '<form id="usrForm" class="form-grid">' +
          '<div class="field"><label>姓名 *</label><input class="input" name="name" placeholder="如：李思"></div>' +
          '<div class="field"><label>登录账号 *</label><input class="input" name="username" placeholder="如：lisi"></div>' +
          '<div class="field"><label>初始密码 *</label><input class="input" name="password" type="password" placeholder="至少 6 位"></div>' +
          '<div class="field"><label>职务</label><input class="input" name="title" value="执业律师"></div>' +
          '<div class="field"><label>角色</label><select class="select" name="role"><option value="lawyer">律师</option><option value="admin">管理员</option><option value="finance">财务</option></select></div>' +
          '<div class="field"><label>手机号</label><input class="input" name="phone" placeholder="选填"></div>' +
          '<div class="field"><label>登录邮箱</label><input class="input" name="email" type="email" placeholder="用于验证码登录，选填"></div>' +
          '<div class="field full"><label>专业方向</label><input class="input" name="specialty" placeholder="如：合同纠纷、知识产权"></div>' +
        '</form>',
        foot: '<button class="btn btn-ghost" onclick="UI.closeModal()">取消</button><button class="btn btn-primary" id="usrSave">创建成员</button>',
      });
      document.getElementById('usrSave').onclick = async function () {
        var v = U.formValues(document.getElementById('usrForm'));
        if (!v.name || !v.username || !v.password) { U.toast('姓名、账号、密码为必填', 'error'); return; }
        this.disabled = true;
        try {
          await API.post('/users', v);
          U.closeModal(); U.toast('成员已创建', 'ok'); App.renderRoute();
        } catch (e) { U.toast(e.message, 'error'); this.disabled = false; }
      };
    },

    edit: async function (id) {
      var data = await API.get('/users');
      var u = data.items.find(function (x) { return x.id === id; });
      if (!u) return;
      U.openModal({
        title: '编辑成员 · ' + U.esc(u.name),
        body: '<form id="usrEditForm" class="form-grid">' +
          '<div class="field"><label>姓名</label><input class="input" name="name" value="' + U.esc(u.name) + '"></div>' +
          '<div class="field"><label>职务</label><input class="input" name="title" value="' + U.esc(u.title || '') + '"></div>' +
          '<div class="field"><label>角色</label><select class="select" name="role">' +
            [['lawyer', '律师'], ['admin', '管理员'], ['finance', '财务']].map(function (r) {
              return '<option value="' + r[0] + '"' + (r[0] === u.role ? ' selected' : '') + '>' + r[1] + '</option>';
            }).join('') + '</select></div>' +
          '<div class="field"><label>状态</label><select class="select" name="status">' +
            '<option value="active"' + (u.status === 'active' ? ' selected' : '') + '>在职</option>' +
            '<option value="left"' + (u.status === 'left' ? ' selected' : '') + '>已离所</option></select></div>' +
          '<div class="field"><label>手机号</label><input class="input" name="phone" value="' + U.esc(u.phone || '') + '"></div>' +
          '<div class="field"><label>登录邮箱</label><input class="input" name="email" type="email" value="' + U.esc(u.email || '') + '" placeholder="用于验证码登录"></div>' +
          '<div class="field"><label>重置密码</label><input class="input" name="password" type="password" placeholder="留空则不修改"></div>' +
          '<div class="field full"><label>专业方向</label><input class="input" name="specialty" value="' + U.esc(u.specialty || '') + '"></div>' +
        '</form>',
        foot: '<button class="btn btn-ghost" onclick="UI.closeModal()">取消</button><button class="btn btn-primary" id="usrEditSave">保存</button>',
      });
      document.getElementById('usrEditSave').onclick = async function () {
        var v = U.formValues(document.getElementById('usrEditForm'));
        this.disabled = true;
        try {
          await API.put('/users/' + id, v);
          U.closeModal(); U.toast('成员信息已更新', 'ok'); App.renderRoute();
        } catch (e) { U.toast(e.message, 'error'); this.disabled = false; }
      };
    },
  };

  function card(label, value, foot) {
    return '<div class="stat-card"><div class="stat-top"><span class="stat-label">' + label + '</span></div>' +
      '<div class="stat-value" style="font-size:26px">' + value + '</div>' +
      '<div class="stat-foot">' + foot + '</div></div>';
  }

  /* ------------------------------ 操作日志 ------------------------------ */
  w.Views.logs = {
    meta: { title: '操作日志', sub: '全程留痕 · 合规可追溯' },

    render: async function (el, app) {
      el.innerHTML =
        '<div class="toolbar">' +
          '<div class="search-inline">' + U.icon('search', 14) +
            '<input id="logSearch" type="search" placeholder="搜索动作 / 内容" value="' + U.esc(logState.q) + '" aria-label="搜索日志"></div>' +
          '<div class="spacer"></div>' +
          '<span class="tiny muted">系统自动记录客户、案件、财务等关键操作</span>' +
        '</div>' +
        '<div id="logList"></div>';
      var s = document.getElementById('logSearch');
      s.addEventListener('input', U.debounce(function () { logState.q = s.value.trim(); logState.page = 1; loadLogs(); }, 320));
      await loadLogs();
    },

    page: function (p) { logState.page = p; loadLogs(); },
  };

  async function loadLogs() {
    var host = document.getElementById('logList');
    if (!host) return;
    host.innerHTML = '<div class="card card-pad"><div class="skeleton" style="height:18px"></div></div>';
    try {
      var data = await API.get('/logs', { page: logState.page, size: 25, q: logState.q });
      if (!data.items.length) {
        host.innerHTML = '<div class="card">' + U.emptyState('暂无操作记录', 'log') + '</div>';
        return;
      }
      host.innerHTML = '<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr>' +
        '<th>时间</th><th>操作人</th><th>动作</th><th>对象</th><th>详情</th>' +
        '</tr></thead><tbody>' + data.items.map(function (l) {
          return '<tr>' +
            '<td class="small nowrap muted">' + U.fmtDateTime(l.createdAt) + '</td>' +
            '<td><div class="flex-center gap-6">' + U.avatar(l.user, 'sm') + '<span class="small">' + U.esc((l.user || {}).name || '系统') + '</span></div></td>' +
            '<td>' + U.badge(l.target || l.action, 'gray') + '</td>' +
            '<td class="small num" style="font-family:var(--mono)">' + U.esc(l.action) + '</td>' +
            '<td class="small muted truncate" style="max-width:420px">' + U.esc(l.detail || '') + '</td>' +
            '</tr>';
        }).join('') + '</tbody></table></div>' + U.pager(data, 'Views.logs.page') + '</div>';
    } catch (e) {
      host.innerHTML = '<div class="card card-pad"><p style="color:var(--danger)">' + U.esc(e.message) + '</p></div>';
    }
  }
})(window);
