/* 客户管理：咨询记录 · 跟进过程 · 签约结果 */
(function (w) {
  'use strict';

  var U = w.UI;
  var STAGES = ['首次沟通', '需求分析', '方案报价', '签约达成'];

  var state = { page: 1, size: 12, q: '', status: '', level: '', ownerId: '', view: 'grid' };

  function query() {
    return {
      page: state.page, size: state.size, q: state.q,
      status: state.status, level: state.level, ownerId: state.ownerId,
    };
  }

  function chipsHtml() {
    var items = [
      ['', '全部'], ['consult', '咨询中'], ['following', '跟进中'],
      ['signed', '已签约'], ['lost', '已流失'],
    ];
    return '<div class="chip-group">' + items.map(function (it) {
      return '<button class="chip ' + (state.status === it[0] ? 'active' : '') + '" onclick="Views.customers.setStatus(\'' + it[0] + '\')">' + it[1] + '</button>';
    }).join('') + '</div>';
  }

  function ownerOptions(selected, includeAll) {
    var list = w.App.data.users || [];
    return (includeAll ? '<option value="">全部负责人</option>' : '') +
      list.filter(function (u) { return u.status === 'active' || u.id === selected; }).map(function (u) {
        return '<option value="' + u.id + '"' + (u.id === selected ? ' selected' : '') + '>' + U.esc(u.name) + '</option>';
      }).join('');
  }

  function cardHtml(c) {
    return '<div class="cust-card" tabindex="0" role="button" onclick="Views.customers.open(\'' + c.id + '\')" onkeydown="if(event.key===\'Enter\')Views.customers.open(\'' + c.id + '\')">' +
      '<div class="top">' + U.avatar(c.owner, '') +
        '<div style="min-width:0;flex:1"><div class="nm truncate">' + U.esc(c.name) + '</div>' +
        '<div class="sub truncate">' + U.esc(c.phone || '未留联系方式') + '</div></div>' +
        U.levelBadge(c.level) +
      '</div>' +
      '<div class="meta">' + U.custStatusBadge(c.status) +
        '<span class="badge gray">' + U.esc(c.source) + '</span>' +
        (c.tags || []).slice(0, 2).map(function (t) { return '<span class="tag">' + U.esc(t) + '</span>'; }).join('') +
      '</div>' +
      '<div class="foot">' +
        '<span>' + (c.owner ? U.esc(c.owner.name) : '未分配') + '</span>' +
        '<span style="color:var(--line)">|</span>' +
        '<span>' + c.caseCount + ' 个案件</span>' +
        '<span class="ml-auto">' + U.relTime(c.lastFollowAt) + '</span>' +
      '</div>' +
    '</div>';
  }

  function rowHtml(c) {
    return '<tr class="clickable" onclick="Views.customers.open(\'' + c.id + '\')">' +
      '<td><div class="flex-center gap-10">' + U.avatar(c.owner, 'sm') +
        '<div><div class="cell-main">' + U.esc(c.name) + '</div><div class="cell-sub">' + U.esc(c.phone || '-') + '</div></div></div></td>' +
      '<td>' + U.levelBadge(c.level) + '</td>' +
      '<td>' + U.custStatusBadge(c.status) + '</td>' +
      '<td class="small muted">' + U.esc(c.source) + '</td>' +
      '<td class="small">' + (c.owner ? U.esc(c.owner.name) : '-') + '</td>' +
      '<td class="small num">' + c.caseCount + '</td>' +
      '<td class="small muted nowrap">' + U.relTime(c.lastFollowAt) + '</td>' +
      '<td class="small num">' + (c.contractAmount ? U.fmtWan(c.contractAmount) : '—') + '</td>' +
      '</tr>';
  }

  var View = {
    meta: { title: '客户管理', sub: '咨询 · 跟进 · 签约 全流程沉淀' },

    render: async function (el, app) {
      if (app.currentQuery.q) { state.q = app.currentQuery.q; state.page = 1; }

      el.innerHTML =
        '<div class="toolbar">' +
          '<div class="search-inline">' + U.icon('search', 14) +
            '<input id="custSearch" type="search" placeholder="搜索客户名称 / 电话 / 标签" value="' + U.esc(state.q) + '" aria-label="搜索客户">' +
          '</div>' +
          chipsHtml() +
          '<select class="mini" id="custOwner" aria-label="按负责人筛选">' + ownerOptions(state.ownerId, true) + '</select>' +
          '<div class="spacer"></div>' +
          '<div class="chip-group">' +
            '<button class="chip ' + (state.view === 'grid' ? 'active' : '') + '" onclick="Views.customers.setView(\'grid\')">卡片</button>' +
            '<button class="chip ' + (state.view === 'table' ? 'active' : '') + '" onclick="Views.customers.setView(\'table\')">列表</button>' +
          '</div>' +
          '<button class="btn btn-primary btn-sm" onclick="Views.customers.openCreate()">' + U.icon('plus', 14) + ' 新增客户</button>' +
        '</div>' +
        '<div id="custList"></div>';

      var search = document.getElementById('custSearch');
      search.addEventListener('input', U.debounce(function () {
        state.q = search.value.trim();
        state.page = 1;
        load();
      }, 320));
      var ownerSel = document.getElementById('custOwner');
      ownerSel.addEventListener('change', function () {
        state.ownerId = ownerSel.value;
        state.page = 1;
        load();
      });

      await load();
    },

    setStatus: function (s) {
      state.status = s;
      state.page = 1;
      document.querySelectorAll('.toolbar .chip-group')[0].querySelectorAll('.chip').forEach(function (b, i) {
        b.classList.toggle('active', ['', 'consult', 'following', 'signed', 'lost'][i] === s);
      });
      load();
    },

    setView: function (v) {
      state.view = v;
      App.renderRoute();
    },

    openCreate: function () {
      var owners = (App.data.users || []).filter(function (u) { return u.status === 'active'; });
      var sources = App.data.sources || [];
      U.openModal({
        title: '新增客户',
        sub: '录入后可继续登记咨询记录与跟进过程',
        body: '<form id="custForm" class="form-grid">' +
          '<div class="field full"><label for="cName">客户名称 *</label><input class="input" id="cName" name="name" placeholder="个人姓名或企业全称" required></div>' +
          '<div class="field"><label for="cType">客户类型</label><select class="select" id="cType" name="type"><option value="person">个人</option><option value="company">企业</option></select></div>' +
          '<div class="field"><label for="cPhone">联系方式</label><input class="input" id="cPhone" name="phone" placeholder="手机号 / 座机"></div>' +
          '<div class="field full"><label for="cCompany">企业名称（个人客户可留空）</label><input class="input" id="cCompany" name="company" placeholder="公司全称"></div>' +
          '<div class="field"><label for="cSource">来源渠道</label><select class="select" id="cSource" name="source">' +
            sources.map(function (s) { return '<option>' + U.esc(s) + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label for="cLevel">客户等级</label><select class="select" id="cLevel" name="level">' +
            '<option value="potential">潜在客户</option><option value="normal" selected>普通客户</option><option value="key">重点客户</option></select></div>' +
          '<div class="field"><label for="cOwner">负责人</label><select class="select" id="cOwner" name="ownerId">' +
            owners.map(function (u) { return '<option value="' + u.id + '"' + (u.id === (API.user || {}).id ? ' selected' : '') + '>' + U.esc(u.name) + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label for="cStatus">当前状态</label><select class="select" id="cStatus" name="status">' +
            '<option value="consult">咨询中</option><option value="following">跟进中</option><option value="signed">已签约</option></select></div>' +
          '<div class="field full"><label for="cTags">标签（逗号分隔）</label><input class="input" id="cTags" name="tags" placeholder="如：合同纠纷, 高意向"></div>' +
          '<div class="field full"><label for="cRemark">备注</label><textarea class="textarea" id="cRemark" name="remark" placeholder="案情摘要、客户诉求、注意事项…"></textarea></div>' +
        '</form>',
        foot: '<button class="btn btn-ghost" onclick="UI.closeModal()">取消</button>' +
          '<button class="btn btn-primary" id="custSave">保存客户</button>',
      });

      document.getElementById('custSave').onclick = async function () {
        var v = U.formValues(document.getElementById('custForm'));
        if (!v.name) { U.toast('请填写客户名称', 'error'); return; }
        this.disabled = true;
        try {
          var c = await API.post('/customers', v);
          U.closeModal();
          U.toast('客户已创建', 'ok');
          View.open(c.id);
          load();
        } catch (e) {
          U.toast(e.message, 'error');
          this.disabled = false;
        }
      };
    },

    open: async function (id) {
      var c = await API.get('/customers/' + id);
      var doneStages = c.followups.map(function (f) { return f.stage; });
      var reached = doneStages.indexOf('签约达成') >= 0 ? 4 : Math.max(1, doneStages.length);

      var followTimeline = STAGES.map(function (s, i) {
        var f = c.followups.find(function (x) { return x.stage === s; });
        var status = f ? 'done' : (i === reached ? 'doing' : 'pending');
        return '<div class="tl-item ' + status + '"><span class="tl-dot"></span>' +
          '<div class="tl-title">' + s + (f ? '<span class="badge green">已完成</span>' : (i === reached ? '<span class="badge amber">进行中</span>' : '')) + '</div>' +
          '<div class="tl-meta">' + (f ? U.fmtDate(f.date) + ' · ' + U.esc((f.user || {}).name || '') : '待推进') + '</div>' +
          (f && f.note ? '<div class="tl-body">' + U.esc(f.note) + '</div>' : '') +
          '</div>';
      }).join('');

      var consultList = c.consults.length ? c.consults.map(function (x) {
        return '<div class="consult-item">' +
          '<div class="ci-top"><span class="badge blue">' + U.esc(x.channel) + '</span>' +
          '<span class="tiny muted">' + U.fmtDate(x.date) + ' · ' + U.esc((x.user || {}).name || '') + '</span></div>' +
          '<div class="ci-body">' + U.esc(x.content) + '</div></div>';
      }).join('') : '<div class="tiny muted" style="padding:8px 0">暂无咨询记录</div>';

      var caseList = c.cases.length ? c.cases.map(function (x) {
        return '<div class="mini-case" onclick="UI.closeDrawer();Views.cases.open(\'' + x.id + '\')">' +
          '<div style="min-width:0"><div class="mc-t truncate">' + U.esc(x.title) + '</div>' +
          '<div class="mc-m">' + U.esc(x.no) + ' · ' + U.esc(x.type) + '</div></div>' +
          '<div class="mc-r">' + U.stageBadge(x.stage) +
            '<div class="progress thin mt-4" style="width:64px"><i style="width:' + x.progress + '%"></i></div></div>' +
          '</div>';
      }).join('') : '<div class="tiny muted" style="padding:8px 0">暂无关联案件</div>';

      var contractList = c.contracts.length ? c.contracts.map(function (x) {
        var rate = x.amount ? Math.round((x.received / x.amount) * 100) : 0;
        return '<div class="kv"><span class="k">' + U.esc(x.title) + '<br><span class="tiny muted">' + U.esc(x.no) + ' · ' + U.fmtDate(x.signDate) + '</span></span>' +
          '<span class="v">' + U.fmtMoney(x.amount) + '<br><span class="tiny" style="color:var(--ok)">已回款 ' + rate + '%</span></span></div>';
      }).join('') : '<div class="tiny muted" style="padding:8px 0">暂无合同</div>';

      U.openDrawer({
        title: U.esc(c.name) + ' ' + U.levelBadge(c.level),
        sub: (c.type === 'company' ? '企业客户' : '个人客户') + ' · ' + U.esc(c.source) + ' · 负责人 ' + U.esc((c.owner || {}).name || '未分配'),
        body:
          '<div class="drawer-actions">' +
            '<button class="btn btn-soft btn-sm" onclick="Views.customers.addConsult(\'' + c.id + '\')">' + U.icon('plus', 13) + ' 记录咨询</button>' +
            '<button class="btn btn-soft btn-sm" onclick="Views.customers.addFollow(\'' + c.id + '\')">' + U.icon('trend', 13) + ' 推进跟进</button>' +
            '<button class="btn btn-ghost btn-sm" onclick="Views.customers.signContract(\'' + c.id + '\')">' + U.icon('doc', 13) + ' 登记签约</button>' +
            '<button class="btn btn-ghost btn-sm" onclick="Views.customers.openCreateCase(\'' + c.id + '\')">' + U.icon('case', 13) + ' 新建案件</button>' +
            '<button class="btn btn-ghost btn-sm ml-auto" onclick="Views.customers.edit(\'' + c.id + '\')">' + U.icon('edit', 13) + ' 编辑</button>' +
          '</div>' +

          '<div class="info-panel">' +
            '<div class="h">' + U.icon('users', 14) + ' 客户档案</div>' +
            '<div class="detail-grid">' +
              '<div class="detail-item"><div class="k">联系方式</div><div class="v">' + U.esc(c.phone || '—') + '</div></div>' +
              '<div class="detail-item"><div class="k">状态</div><div class="v">' + U.custStatusBadge(c.status) + '</div></div>' +
              '<div class="detail-item"><div class="k">建档时间</div><div class="v">' + U.fmtDate(c.createdAt) + '</div></div>' +
              '<div class="detail-item"><div class="k">最近跟进</div><div class="v">' + U.fmtDate(c.lastFollowAt) + '</div></div>' +
              '<div class="detail-item" style="grid-column:1/-1"><div class="k">标签</div><div class="v">' +
                ((c.tags || []).length ? c.tags.map(function (t) { return '<span class="tag" style="margin-right:5px">' + U.esc(t) + '</span>'; }).join('') : '<span class="muted">—</span>') +
              '</div></div>' +
              (c.remark ? '<div class="detail-item" style="grid-column:1/-1"><div class="k">备注</div><div class="v" style="font-weight:400;color:var(--text-2);line-height:1.75">' + U.esc(c.remark) + '</div></div>' : '') +
            '</div>' +
          '</div>' +

          '<div class="info-panel">' +
            '<div class="h">' + U.icon('trend', 14) + ' 跟进过程</div>' +
            '<div class="timeline">' + followTimeline + '</div>' +
          '</div>' +

          '<div class="info-panel">' +
            '<div class="h">' + U.icon('phone', 14) + ' 咨询记录 <span class="badge gray" style="margin-left:auto">' + c.consults.length + ' 条</span></div>' +
            consultList +
          '</div>' +

          '<div class="info-panel">' +
            '<div class="h">' + U.icon('case', 14) + ' 关联案件 <span class="badge gray" style="margin-left:auto">' + c.cases.length + ' 件</span></div>' +
            caseList +
          '</div>' +

          '<div class="info-panel">' +
            '<div class="h">' + U.icon('doc', 14) + ' 合同与回款</div>' +
            contractList +
          '</div>' +

          '<div class="drawer-foot-inline">' +
            '<button class="btn btn-danger btn-sm" onclick="Views.customers.remove(\'' + c.id + '\')">删除客户</button>' +
          '</div>',
        foot: '<button class="btn btn-ghost" onclick="UI.closeDrawer()">关闭</button>',
      });
    },

    addConsult: function (customerId) {
      U.openModal({
        title: '记录咨询',
        body: '<form id="consultForm" class="form-grid">' +
          '<div class="field"><label>咨询方式</label><select class="select" name="channel"><option>电话</option><option>到访</option><option>微信</option><option>官网表单</option></select></div>' +
          '<div class="field"><label>咨询日期</label><input class="input" type="date" name="date" value="' + U.todayStr() + '"></div>' +
          '<div class="field full"><label>咨询内容 *</label><textarea class="textarea" name="content" rows="4" placeholder="记录客户诉求、案情要点、答复意见…"></textarea></div>' +
        '</form>',
        foot: '<button class="btn btn-ghost" onclick="UI.closeModal()">取消</button><button class="btn btn-primary" id="consultSave">保存记录</button>',
      });
      document.getElementById('consultSave').onclick = async function () {
        var v = U.formValues(document.getElementById('consultForm'));
        if (!v.content) { U.toast('请填写咨询内容', 'error'); return; }
        this.disabled = true;
        try {
          await API.post('/customers/' + customerId + '/consults', v);
          U.closeModal();
          U.toast('咨询记录已保存', 'ok');
          View.open(customerId);
        } catch (e) { U.toast(e.message, 'error'); this.disabled = false; }
      };
    },

    addFollow: function (customerId) {
      U.openModal({
        title: '推进跟进',
        sub: '选择已完成的跟进阶段，系统会自动更新客户状态',
        body: '<form id="followForm">' +
          '<div class="field"><label>跟进阶段</label><select class="select" name="stage">' +
            STAGES.map(function (s) { return '<option>' + s + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label>跟进日期</label><input class="input" type="date" name="date" value="' + U.todayStr() + '"></div>' +
          '<div class="field"><label>跟进说明</label><textarea class="textarea" name="note" rows="3" placeholder="记录本次沟通结果与下一步计划"></textarea></div>' +
        '</form>',
        foot: '<button class="btn btn-ghost" onclick="UI.closeModal()">取消</button><button class="btn btn-primary" id="followSave">确认推进</button>',
      });
      document.getElementById('followSave').onclick = async function () {
        var v = U.formValues(document.getElementById('followForm'));
        this.disabled = true;
        try {
          await API.post('/customers/' + customerId + '/followups', v);
          U.closeModal();
          U.toast('跟进进度已更新', 'ok');
          View.open(customerId);
        } catch (e) { U.toast(e.message, 'error'); this.disabled = false; }
      };
    },

    signContract: async function (customerId) {
      var cases = await API.get('/cases', { customerId: customerId, size: 100 });
      U.openModal({
        title: '登记签约',
        sub: '签署委托合同后，客户状态将自动变为「已签约」',
        body: '<form id="signForm" class="form-grid">' +
          '<div class="field full"><label>合同标题</label><input class="input" name="title" value="委托代理合同"></div>' +
          '<div class="field"><label>合同金额（元）*</label><input class="input" name="amount" type="number" min="0" step="100" placeholder="80000"></div>' +
          '<div class="field"><label>已收金额（元）</label><input class="input" name="received" type="number" min="0" step="100" value="0"></div>' +
          '<div class="field"><label>签约日期</label><input class="input" name="signDate" type="date" value="' + U.todayStr() + '"></div>' +
          '<div class="field"><label>关联案件</label><select class="select" name="caseId"><option value="">不关联</option>' +
            cases.items.map(function (x) { return '<option value="' + x.id + '">' + U.esc(x.no) + '</option>'; }).join('') + '</select></div>' +
        '</form>',
        foot: '<button class="btn btn-ghost" onclick="UI.closeModal()">取消</button><button class="btn btn-primary" id="signSave">确认签约</button>',
      });
      document.getElementById('signSave').onclick = async function () {
        var v = U.formValues(document.getElementById('signForm'));
        if (!v.amount || Number(v.amount) <= 0) { U.toast('请填写合同金额', 'error'); return; }
        this.disabled = true;
        try {
          await API.post('/contracts', Object.assign({ customerId: customerId }, v));
          await API.post('/customers/' + customerId + '/followups', {
            stage: '签约达成', date: v.signDate, note: '签署委托代理合同，合同金额 ' + U.fmtMoney(v.amount),
          });
          U.closeModal();
          U.toast('签约已登记', 'ok');
          View.open(customerId);
        } catch (e) { U.toast(e.message, 'error'); this.disabled = false; }
      };
    },

    openCreateCase: async function (customerId) {
      UI.closeDrawer();
      await Views.cases.openCreate(customerId);
    },

    edit: async function (id) {
      var c = await API.get('/customers/' + id);
      U.openModal({
        title: '编辑客户',
        body: '<form id="editForm" class="form-grid">' +
          '<div class="field full"><label>客户名称</label><input class="input" name="name" value="' + U.esc(c.name) + '"></div>' +
          '<div class="field"><label>联系方式</label><input class="input" name="phone" value="' + U.esc(c.phone || '') + '"></div>' +
          '<div class="field"><label>来源渠道</label><select class="select" name="source">' +
            (App.data.sources || []).map(function (s) { return '<option' + (s === c.source ? ' selected' : '') + '>' + U.esc(s) + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label>客户等级</label><select class="select" name="level">' +
            [['key', '重点客户'], ['normal', '普通客户'], ['potential', '潜在客户']].map(function (x) {
              return '<option value="' + x[0] + '"' + (x[0] === c.level ? ' selected' : '') + '>' + x[1] + '</option>';
            }).join('') + '</select></div>' +
          '<div class="field"><label>当前状态</label><select class="select" name="status">' +
            [['consult', '咨询中'], ['following', '跟进中'], ['signed', '已签约'], ['lost', '已流失']].map(function (x) {
              return '<option value="' + x[0] + '"' + (x[0] === c.status ? ' selected' : '') + '>' + x[1] + '</option>';
            }).join('') + '</select></div>' +
          '<div class="field"><label>负责人</label><select class="select" name="ownerId">' + ownerOptions(c.ownerId) + '</select></div>' +
          '<div class="field"><label>标签</label><input class="input" name="tags" value="' + U.esc((c.tags || []).join(', ')) + '"></div>' +
          '<div class="field full"><label>备注</label><textarea class="textarea" name="remark">' + U.esc(c.remark || '') + '</textarea></div>' +
        '</form>',
        foot: '<button class="btn btn-ghost" onclick="UI.closeModal()">取消</button><button class="btn btn-primary" id="editSave">保存修改</button>',
      });
      document.getElementById('editSave').onclick = async function () {
        var v = U.formValues(document.getElementById('editForm'));
        this.disabled = true;
        try {
          await API.put('/customers/' + id, v);
          U.closeModal();
          U.toast('客户信息已更新', 'ok');
          View.open(id);
          load();
        } catch (e) { U.toast(e.message, 'error'); this.disabled = false; }
      };
    },

    remove: async function (id) {
      var ok = await U.confirmAction({ title: '删除客户', text: '删除后该客户的咨询与跟进记录将一并移除，且无法恢复。', danger: true, confirmText: '确认删除' });
      if (!ok) return;
      try {
        await API.del('/customers/' + id);
        U.closeDrawer();
        U.toast('客户已删除', 'ok');
        load();
      } catch (e) { U.toast(e.message, 'error'); }
    },
  };

  async function load() {
    var host = document.getElementById('custList');
    if (!host) return;
    host.innerHTML = '<div class="grid g-auto">' + Array(6).fill('<div class="skeleton" style="height:132px"></div>').join('') + '</div>';
    try {
      var data = await API.get('/customers', query());
      if (!data.items.length) {
        host.innerHTML = '<div class="card">' + U.emptyState('没有匹配的客户，试试调整筛选条件', 'users') + '</div>';
        return;
      }
      if (state.view === 'grid') {
        host.innerHTML = '<div class="grid g-auto">' + data.items.map(cardHtml).join('') + '</div>' +
          '<div class="card mt-16" style="padding:0">' + U.pager(data, 'Views.customers.page') + '</div>';
      } else {
        host.innerHTML = '<div class="card" style="overflow:hidden">' +
          '<div class="table-wrap"><table class="tbl"><thead><tr>' +
          '<th>客户</th><th>等级</th><th>状态</th><th>来源</th><th>负责人</th><th>案件</th><th>最近跟进</th><th>合同金额</th>' +
          '</tr></thead><tbody>' + data.items.map(rowHtml).join('') + '</tbody></table></div>' +
          U.pager(data, 'Views.customers.page') + '</div>';
      }
    } catch (e) {
      host.innerHTML = '<div class="card card-pad"><p style="color:var(--danger)">' + U.esc(e.message) + '</p></div>';
    }
  }

  View.page = function (p) { state.page = p; load(); };
  View.refresh = load;
  w.Views.customers = View;
})(window);
