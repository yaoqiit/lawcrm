/* 经营核算 + 合同回款 */
(function (w) {
  'use strict';

  var U = w.UI;

  var INCOME_CATS = ['诉讼代理费', '法律顾问费', '非诉专项服务', '刑事辩护费', '文书代写'];
  var COST_CATS = ['差旅费', '鉴定费', '调查取证费', '外包协作费', '诉讼费垫付'];
  var DONUT_COLORS = ['#1c4235', '#3c6b55', '#6f937c', '#b0884c', '#d3b47f', '#a9bdb0'];

  function currentMonth() { return U.todayStr().slice(0, 7); }
  function shiftMonth(m, delta) {
    var parts = m.split('-');
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1 + delta, 1);
    return d.getFullYear() + '-' + U.p2(d.getMonth() + 1);
  }

  var fin = { month: currentMonth(), page: 1 };

  /* ============================ 经营核算 ============================ */
  w.Views.finance = {
    meta: { title: '经营核算', sub: '收入 · 成本 · 回款 · 利润' },

    render: async function (el, app) {
      el.innerHTML =
        '<div class="toolbar">' +
          '<div class="flex-center gap-8">' +
            '<button class="btn btn-ghost btn-sm" onclick="Views.finance.step(-1)">‹ 上月</button>' +
            '<input type="month" class="mini" id="finMonth" value="' + fin.month + '" style="padding:7px 12px;border-radius:8px" aria-label="选择月份">' +
            '<button class="btn btn-ghost btn-sm" onclick="Views.finance.step(1)">下月 ›</button>' +
            '<button class="btn btn-ghost btn-sm" onclick="Views.finance.step(0)">本月</button>' +
          '</div>' +
          '<div class="spacer"></div>' +
          '<button class="btn btn-primary btn-sm" onclick="Views.finance.openRecord()">' + U.icon('plus', 14) + ' 登记收支</button>' +
        '</div>' +
        '<div id="finBody"></div>';

      document.getElementById('finMonth').addEventListener('change', function () {
        fin.month = this.value || currentMonth();
        fin.page = 1;
        loadFinance();
      });

      await loadFinance();
    },

    step: function (delta) {
      fin.month = delta === 0 ? currentMonth() : shiftMonth(fin.month, delta);
      fin.page = 1;
      var inp = document.getElementById('finMonth');
      if (inp) inp.value = fin.month;
      loadFinance();
    },

    page: function (p) { fin.page = p; loadFinance(true); },

    openRecord: function () {
      var self = this;
      API.get('/cases', { size: 100 }).then(function (cases) {
        U.openModal({
          title: '登记收支',
          sub: '收入与成本计入经营核算，回款计入合同履约',
          body: '<form id="finForm" class="form-grid">' +
            '<div class="field"><label>类型</label><select class="select" name="type" id="finType">' +
              '<option value="income">收入</option><option value="cost">成本</option><option value="receipt">回款</option></select></div>' +
            '<div class="field"><label>类别</label><select class="select" name="category" id="finCat">' +
              INCOME_CATS.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</select></div>' +
            '<div class="field"><label>金额（元）*</label><input class="input" name="amount" type="number" min="1" step="100" placeholder="186300"></div>' +
            '<div class="field"><label>发生日期</label><input class="input" name="date" type="date" value="' + U.todayStr() + '"></div>' +
            '<div class="field full"><label>关联案件</label><select class="select" name="caseId"><option value="">不关联</option>' +
              cases.items.map(function (c) { return '<option value="' + c.id + '">' + U.esc(c.no) + ' ' + U.esc(c.title) + '</option>'; }).join('') +
            '</select></div>' +
            '<div class="field full"><label>备注</label><input class="input" name="note" placeholder="如：某某案代理费第二期"></div>' +
          '</form>',
          foot: '<button class="btn btn-ghost" onclick="UI.closeModal()">取消</button><button class="btn btn-primary" id="finSave">保存</button>',
        });
        document.getElementById('finType').addEventListener('change', function () {
          var isCost = this.value === 'cost';
          var isReceipt = this.value === 'receipt';
          var cats = isCost ? COST_CATS : isReceipt ? ['合同回款', '案件回款'] : INCOME_CATS;
          document.getElementById('finCat').innerHTML = cats.map(function (c) { return '<option>' + c + '</option>'; }).join('');
        });
        document.getElementById('finSave').onclick = async function () {
          var v = U.formValues(document.getElementById('finForm'));
          if (!v.amount || Number(v.amount) <= 0) { U.toast('请填写金额', 'error'); return; }
          this.disabled = true;
          try {
            var c = v.caseId ? cases.items.find(function (x) { return x.id === v.caseId; }) : null;
            await API.post('/finances', Object.assign({ customerId: c ? c.customerId : null }, v));
            U.closeModal();
            U.toast('已登记', 'ok');
            loadFinance();
          } catch (e) { U.toast(e.message, 'error'); this.disabled = false; }
        };
      });
    },

    remove: async function (id) {
      var ok = await U.confirmAction({ title: '删除记录', text: '确认删除该财务流水？删除后经营数据会同步重算。', danger: true });
      if (!ok) return;
      try {
        await API.del('/finances/' + id);
        U.toast('已删除', 'ok');
        loadFinance();
      } catch (e) { U.toast(e.message, 'error'); }
    },
  };

  async function loadFinance(onlyTable) {
    var host = document.getElementById('finBody');
    if (!host) return;
    try {
      var res = await Promise.all([
        API.get('/finance/summary', { month: fin.month }),
        API.get('/finances', { month: fin.month, page: fin.page, size: 12 }),
      ]);
      var s = res[0];
      var list = res[1];

      if (onlyTable) {
        var t = document.getElementById('finTable');
        if (t) { t.innerHTML = tableHtml(list); return; }
      }

      host.innerHTML =
        '<div class="grid g-4">' +
          stat('收入', U.fmtWan(s.income), '本月确认收入', 'coin', '') +
          stat('成本', U.fmtWan(s.cost), '占收入 ' + s.costRate + '%', 'briefcase', 'sand') +
          stat('回款', U.fmtWan(s.receipt), '本月到账金额', 'wallet', '') +
          stat('利润', U.fmtWan(s.profit), '利润率 ' + s.profitRate + '%', 'trend', 'ink') +
        '</div>' +

        '<div class="grid mt-16" style="grid-template-columns:1.9fr 1fr">' +
          '<div class="card">' +
            '<div class="card-head"><h3>近 6 个月经营趋势</h3><div class="spacer"></div>' +
              '<div class="chart-legend"><span><i style="background:#3c6b55"></i>收入</span><span><i style="background:#b0884c"></i>回款</span></div></div>' +
            '<div class="card-pad" id="finTrend"></div>' +
          '</div>' +
          '<div class="card">' +
            '<div class="card-head"><h3>收入构成</h3><div class="spacer"></div><span class="sub">' + U.esc(fin.month) + '</span></div>' +
            '<div class="card-pad"><div id="finDonut"></div>' +
              '<div class="mt-12">' + (s.incomeByCategory.length ? s.incomeByCategory.map(function (x, i) {
                return '<div class="kv"><span class="k"><i class="legend-dot" style="background:' + DONUT_COLORS[i % DONUT_COLORS.length] + '"></i>' + U.esc(x.category) + '</span>' +
                  '<span class="v num">' + U.fmtWan(x.amount) + '</span></div>';
              }).join('') : '<div class="tiny muted" style="text-align:center;padding:10px 0">本月暂无收入记录</div>') + '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="grid mt-16" style="grid-template-columns:1fr 1.9fr">' +
          '<div class="card">' +
            '<div class="card-head"><h3>合同回款总览</h3></div>' +
            '<div class="card-pad">' +
              '<div class="kv"><span class="k">合同总额</span><span class="v">' + U.fmtMoney(s.contractTotal) + '</span></div>' +
              '<div class="kv"><span class="k">已回款</span><span class="v" style="color:var(--ok)">' + U.fmtMoney(s.contractReceived) + '</span></div>' +
              '<div class="kv"><span class="k">未收金额</span><span class="v" style="color:var(--danger)">' + U.fmtMoney(s.contractUnpaid) + '</span></div>' +
              '<div class="kv"><span class="k">合同份数</span><span class="v">' + s.contractCount + ' 份</span></div>' +
              '<div class="mt-12"><div class="tiny muted mb-8">整体回款率</div>' +
                '<div class="progress-row"><div class="progress"><i style="width:' + s.receiptRate + '%"></i></div><span class="pct">' + s.receiptRate + '%</span></div></div>' +
              '<button class="btn btn-soft btn-sm btn-block mt-16" onclick="App.go(\'#/contracts\')">管理合同回款</button>' +
            '</div>' +
          '</div>' +
          '<div class="card">' +
            '<div class="card-head"><h3>律师业绩</h3><div class="spacer"></div><span class="sub">按已回款排序</span></div>' +
            '<div class="table-wrap"><table class="tbl"><thead><tr><th>律师</th><th>在办案件</th><th>合同总额</th><th>已回款</th><th>回款率</th></tr></thead><tbody>' +
              (s.byLawyer.length ? s.byLawyer.map(function (x) {
                var rate = x.contract ? Math.round((x.received / x.contract) * 100) : 0;
                return '<tr><td class="cell-main">' + U.esc(x.name) + '</td>' +
                  '<td class="num">' + x.cases + '</td>' +
                  '<td class="num">' + U.fmtWan(x.contract) + '</td>' +
                  '<td class="num strong">' + U.fmtWan(x.received) + '</td>' +
                  '<td style="min-width:110px"><div class="progress-row"><div class="progress"><i style="width:' + rate + '%"></i></div><span class="pct">' + rate + '%</span></div></td></tr>';
              }).join('') : '<tr><td colspan="5">' + U.emptyState('暂无数据', 'chart') + '</td></tr>') +
            '</tbody></table></div>' +
          '</div>' +
        '</div>' +

        '<div class="card mt-16" id="finTable">' + tableHtml(list) + '</div>';

      Charts.combo(document.getElementById('finTrend'), {
        labels: s.trend.map(function (t) { return t.label; }),
        bars: s.trend.map(function (t) { return t.income; }),
        line: s.trend.map(function (t) { return t.receipt; }),
        barName: '收入', lineName: '回款', aria: '近六个月经营趋势',
      });
      Charts.donut(document.getElementById('finDonut'), {
        items: s.incomeByCategory.map(function (x, i) { return { label: x.category, value: x.amount, color: DONUT_COLORS[i % DONUT_COLORS.length] }; }),
        centerValue: U.fmtWan(s.income),
        centerLabel: '本月收入',
        aria: '本月收入构成',
      });
    } catch (e) {
      host.innerHTML = '<div class="card card-pad"><p style="color:var(--danger)">' + U.esc(e.message) + '</p></div>';
    }
  }

  function stat(label, value, foot, icon, tone) {
    return '<div class="stat-card ' + (tone ? 'tone-' + tone : '') + '">' +
      '<div class="stat-top"><span class="stat-icon ' + (tone || '') + '">' + U.icon(icon, 16) + '</span>' +
      '<span class="stat-label">' + label + '</span></div>' +
      '<div class="stat-value" style="font-size:26px">' + value + '</div>' +
      '<div class="stat-foot">' + foot + '</div></div>';
  }

  function tableHtml(list) {
    var TYPE = { income: ['收入', 'green'], cost: ['成本', 'amber'], receipt: ['回款', 'blue'] };
    return '<div class="card-head"><h3>收支流水</h3><div class="spacer"></div>' +
      '<span class="sub">' + U.esc(fin.month) + ' · 共 ' + list.total + ' 条</span></div>' +
      (list.items.length ? '<div class="table-wrap"><table class="tbl"><thead><tr>' +
        '<th>日期</th><th>类型</th><th>类别</th><th>金额</th><th>关联案件</th><th>经办人</th><th>备注</th><th></th>' +
        '</tr></thead><tbody>' + list.items.map(function (f) {
          var t = TYPE[f.type] || [f.type, 'gray'];
          var sign = f.type === 'cost' ? '−' : '+';
          var color = f.type === 'cost' ? 'var(--danger)' : f.type === 'receipt' ? 'var(--info)' : 'var(--ok)';
          return '<tr>' +
            '<td class="small nowrap">' + U.fmtDate(f.date) + '</td>' +
            '<td>' + U.badge(t[0], t[1]) + '</td>' +
            '<td class="small">' + U.esc(f.category) + '</td>' +
            '<td class="num strong" style="color:' + color + '">' + sign + U.fmtMoney(f.amount) + '</td>' +
            '<td class="small muted truncate" style="max-width:190px">' + U.esc(f.caseNo || '—') + '</td>' +
            '<td class="small">' + U.esc((f.operator || {}).name || '—') + '</td>' +
            '<td class="small muted truncate" style="max-width:200px">' + U.esc(f.note || '') + '</td>' +
            '<td><button class="btn-link" style="color:var(--danger)" onclick="Views.finance.remove(\'' + f.id + '\')">删除</button></td>' +
            '</tr>';
        }).join('') + '</tbody></table></div>' + U.pager(list, 'Views.finance.page')
        : U.emptyState('本月暂无收支记录', 'wallet'));
  }

  /* ============================ 合同回款 ============================ */
  var cst = { page: 1, q: '', status: '' };

  w.Views.contracts = {
    meta: { title: '合同回款', sub: '合同 · 回款 · 履约进度' },

    render: async function (el, app) {
      el.innerHTML =
        '<div class="toolbar">' +
          '<div class="search-inline">' + U.icon('search', 14) +
            '<input id="ctSearch" type="search" placeholder="搜索合同编号 / 标题" value="' + U.esc(cst.q) + '" aria-label="搜索合同"></div>' +
          '<div class="chip-group">' +
            ['', 'active', 'settled'].map(function (s) {
              var label = s === '' ? '全部' : s === 'active' ? '回款中' : '已结清';
              return '<button class="chip ' + (cst.status === s ? 'active' : '') + '" onclick="Views.contracts.setStatus(\'' + s + '\')">' + label + '</button>';
            }).join('') +
          '</div>' +
          '<div class="spacer"></div>' +
          '<button class="btn btn-primary btn-sm" onclick="Views.contracts.openCreate()">' + U.icon('plus', 14) + ' 新建合同</button>' +
        '</div>' +
        '<div id="ctList"></div>';

      var s = document.getElementById('ctSearch');
      s.addEventListener('input', U.debounce(function () { cst.q = s.value.trim(); cst.page = 1; loadContracts(); }, 320));
      await loadContracts();
    },

    setStatus: function (s) { cst.status = s; cst.page = 1; App.renderRoute(); },
    page: function (p) { cst.page = p; loadContracts(); },

    openCreate: function () {
      API.get('/customers', { size: 200 }).then(function (data) {
        U.openModal({
          title: '新建合同',
          body: '<form id="ctForm" class="form-grid">' +
            '<div class="field full"><label>委托客户 *</label><select class="select" name="customerId">' +
              data.items.map(function (c) { return '<option value="' + c.id + '">' + U.esc(c.name) + '</option>'; }).join('') + '</select></div>' +
            '<div class="field full"><label>合同标题</label><input class="input" name="title" value="委托代理合同"></div>' +
            '<div class="field"><label>合同金额（元）*</label><input class="input" name="amount" type="number" min="1" step="1000" placeholder="80000"></div>' +
            '<div class="field"><label>已收金额（元）</label><input class="input" name="received" type="number" min="0" step="1000" value="0"></div>' +
            '<div class="field"><label>签约日期</label><input class="input" name="signDate" type="date" value="' + U.todayStr() + '"></div>' +
            '<div class="field"><label>负责人</label><select class="select" name="ownerId">' +
              (App.data.users || []).filter(function (u) { return u.status === 'active'; })
                .map(function (u) { return '<option value="' + u.id + '">' + U.esc(u.name) + '</option>'; }).join('') + '</select></div>' +
          '</form>',
          foot: '<button class="btn btn-ghost" onclick="UI.closeModal()">取消</button><button class="btn btn-primary" id="ctSave">创建合同</button>',
        });
        document.getElementById('ctSave').onclick = async function () {
          var v = U.formValues(document.getElementById('ctForm'));
          if (!v.amount || Number(v.amount) <= 0) { U.toast('请填写合同金额', 'error'); return; }
          this.disabled = true;
          try {
            await API.post('/contracts', v);
            U.closeModal(); U.toast('合同已创建', 'ok'); loadContracts();
          } catch (e) { U.toast(e.message, 'error'); this.disabled = false; }
        };
      });
    },

    receipt: function (id, title, unpaid) {
      U.openModal({
        title: '登记回款',
        sub: U.esc(title) + ' · 未收 ' + U.fmtMoney(unpaid),
        body: '<form id="rcForm" class="form-grid">' +
          '<div class="field"><label>回款金额（元）*</label><input class="input" name="amount" type="number" min="1" step="100" placeholder="' + Math.round(unpaid) + '"></div>' +
          '<div class="field"><label>到账日期</label><input class="input" name="date" type="date" value="' + U.todayStr() + '"></div>' +
        '</form>',
        foot: '<button class="btn btn-ghost" onclick="UI.closeModal()">取消</button><button class="btn btn-primary" id="rcSave">确认到账</button>',
      });
      document.getElementById('rcSave').onclick = async function () {
        var v = U.formValues(document.getElementById('rcForm'));
        if (!v.amount || Number(v.amount) <= 0) { U.toast('请填写金额', 'error'); return; }
        this.disabled = true;
        try {
          await API.post('/contracts/' + id + '/receipt', v);
          U.closeModal(); U.toast('回款已登记', 'ok'); loadContracts();
        } catch (e) { U.toast(e.message, 'error'); this.disabled = false; }
      };
    },
  };

  async function loadContracts() {
    var host = document.getElementById('ctList');
    if (!host) return;
    host.innerHTML = '<div class="card card-pad"><div class="skeleton" style="height:18px"></div></div>';
    try {
      var data = await API.get('/contracts', { page: cst.page, size: 15, q: cst.q, status: cst.status });
      if (!data.items.length) {
        host.innerHTML = '<div class="card">' + U.emptyState('暂无合同记录', 'doc') + '</div>';
        return;
      }
      host.innerHTML = '<div class="card" style="overflow:hidden">' +
        '<div class="table-wrap"><table class="tbl"><thead><tr>' +
        '<th>合同编号</th><th>合同标题</th><th>客户</th><th>合同金额</th><th>回款进度</th><th>签约日期</th><th>状态</th><th>操作</th>' +
        '</tr></thead><tbody>' + data.items.map(function (c) {
          return '<tr>' +
            '<td class="small num" style="font-family:var(--mono)">' + U.esc(c.no) + '</td>' +
            '<td class="cell-main truncate" style="max-width:240px">' + U.esc(c.title) + '</td>' +
            '<td class="small">' + U.esc((c.customer || {}).name || '—') + '</td>' +
            '<td class="num strong">' + U.fmtMoney(c.amount) + '</td>' +
            '<td style="min-width:150px"><div class="progress-row"><div class="progress"><i style="width:' + c.receivedRate + '%"></i></div>' +
              '<span class="pct">' + c.receivedRate + '%</span></div>' +
              '<div class="tiny muted mt-4">已收 ' + U.fmtWan(c.received) + ' / 未收 ' + U.fmtWan(c.unpaid) + '</div></td>' +
            '<td class="small nowrap">' + U.fmtDate(c.signDate) + '</td>' +
            '<td>' + U.contractBadge(c.status) + '</td>' +
            '<td>' + (c.unpaid > 0
              ? '<button class="btn btn-soft btn-sm" onclick="Views.contracts.receipt(\'' + c.id + '\',\'' + U.esc(c.title).replace(/'/g, '&#39;') + '\',' + c.unpaid + ')">登记回款</button>'
              : '<span class="tiny muted">已结清</span>') + '</td>' +
            '</tr>';
        }).join('') + '</tbody></table></div>' + U.pager(data, 'Views.contracts.page') + '</div>';
    } catch (e) {
      host.innerHTML = '<div class="card card-pad"><p style="color:var(--danger)">' + U.esc(e.message) + '</p></div>';
    }
  }
})(window);
