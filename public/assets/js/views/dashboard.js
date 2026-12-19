/* 工作台：客户 · 案件 · 经营 三线总览 */
(function (w) {
  'use strict';

  var U = w.UI;

  function weekday(date) {
    return ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][date.getDay()];
  }

  function greeting() {
    var h = new Date().getHours();
    if (h < 6) return '夜深了';
    if (h < 11) return '上午好';
    if (h < 14) return '中午好';
    if (h < 18) return '下午好';
    return '晚上好';
  }

  function statCard(o) {
    return '<div class="stat-card ' + (o.tone ? 'tone-' + o.tone : '') + '">' +
      '<div class="stat-top"><span class="stat-icon ' + (o.tone || '') + '">' + U.icon(o.icon, 16) + '</span>' +
      '<span class="stat-label">' + o.label + '</span></div>' +
      '<div class="stat-value">' + o.value + (o.unit ? '<span class="unit">' + o.unit + '</span>' : '') + '</div>' +
      '<div class="stat-foot">' + (o.foot || '') + '</div>' +
      '</div>';
  }

  function deltaHtml(v, suffix, invert) {
    if (!v) return '<span class="muted">与上月持平</span>';
    var up = v > 0;
    var cls = up ? (invert ? 'down' : 'up') : (invert ? 'up' : 'down');
    var arrow = up ? '↑' : '↓';
    return '<span class="delta ' + cls + '">' + arrow + ' ' + Math.abs(v) + (suffix || '') + '</span>';
  }

  w.Views.dashboard = {
    meta: { title: '工作台', sub: '客户 · 案件 · 经营 全局视图' },

    render: async function (el, app) {
      var res = await Promise.all([API.get('/dashboard'), API.get('/users')]);
      var d = res[0];
      var usersRes = res[1];
      var me = API.user || {};
      var c = d.cards;
      var alerts = d.alerts;

      app.setNavCounts({ todos: alerts.overdueTodos + alerts.overdueCases });
      app.setActions(
        '<button class="btn btn-ghost btn-sm" onclick="Views.customers.openCreate()">' + U.icon('plus', 14) + ' 新增客户</button>' +
        '<button class="btn btn-primary btn-sm" onclick="Views.finance.openRecord()">' + U.icon('coin', 14) + ' 登记收支</button>'
      );

      var now = new Date();
      var todayStr = now.getFullYear() + '年' + (now.getMonth() + 1) + '月' + now.getDate() + '日 · ' + weekday(now);

      el.innerHTML =
        // 欢迎条
        '<div class="dash-hero">' +
          '<div class="dh-left">' +
            '<div class="dh-eyebrow">' + UI.esc(todayStr) + '</div>' +
            '<h2>' + greeting() + '，' + UI.esc(me.name || '') + '</h2>' +
            '<p>当前在办 <b>' + c.activeCases + '</b> 件案件，本月新增委托 <b>' + c.newEntrust + '</b> 件；' +
            (alerts.overdueCases + alerts.overdueTodos > 0
              ? '有 <b class="warn-num">' + (alerts.overdueCases + alerts.overdueTodos) + '</b> 项待办/案件已超期，建议优先处理。'
              : '暂无超期风险，各案件推进正常。') +
            '</p>' +
          '</div>' +
          '<div class="dh-actions">' +
            '<button class="btn btn-ghost btn-sm" onclick="Views.cases.openCreate()">新建案件</button>' +
            '<button class="btn btn-ghost btn-sm" onclick="App.go(\'#/handover\')">业务交接</button>' +
            '<button class="btn btn-ghost btn-sm" onclick="App.go(\'#/todos\')">待办清单</button>' +
          '</div>' +
        '</div>' +

        // 四个核心指标
        '<div class="grid g-4 mt-16">' +
          statCard({
            icon: 'briefcase', tone: 'ink', label: '在办案件', value: c.activeCases, unit: '件',
            foot: '<span class="delta up">↑ ' + c.activeCasesDelta + ' 件</span><span>本月新收</span>',
          }) +
          statCard({
            icon: 'users', tone: 'sand', label: '本月新增委托', value: c.newEntrust, unit: '件',
            foot: deltaHtml(c.newEntrustDelta, ' 件') + '<span>较上月</span>',
          }) +
          statCard({
            icon: 'wallet', tone: '', label: '本月回款', value: U.fmtWan(c.receipt), unit: '',
            foot: deltaHtml(c.receiptRate, '%') + '<span>较上月</span>',
          }) +
          statCard({
            icon: 'target', tone: '', label: '咨询转化率', value: c.conversion, unit: '%',
            foot: '<span class="delta up">↑ ' + c.conversionDelta + ' 单</span><span>本月签约</span>',
          }) +
        '</div>' +

        // 阶段分布 + 异常提醒
        '<div class="grid g-2 mt-16">' +
          '<div class="card">' +
            '<div class="card-head"><h3>案件阶段分布</h3><div class="spacer"></div>' +
              '<span class="sub">共 ' + d.stageDist.reduce(function (s, x) { return s + x.count; }, 0) + ' 件</span></div>' +
            '<div class="card-pad">' +
              '<div class="stage-list">' +
                d.stageDist.map(function (s) {
                  return '<div class="stage-row"><span class="name">' + s.stage + '</span>' +
                    '<div class="stage-bar"><i style="width:' + Math.max(s.percent, 2) + '%"></i></div>' +
                    '<span class="count">' + s.count + ' 件</span></div>';
                }).join('') +
              '</div>' +
              '<div class="flex gap-16 mt-16 tiny muted" style="border-top:1px dashed var(--line-soft);padding-top:12px">' +
                '<span>办案中占比 <b>' + (d.stageDist.find(function (x) { return x.stage === '办案中'; }) || {}).percent + '%</b></span>' +
                '<span>已结案 <b>' + (d.stageDist.find(function (x) { return x.stage === '已结案'; }) || {}).count + '</b> 件</span>' +
                '<span>已归档 <b>' + (d.stageDist.find(function (x) { return x.stage === '已归档'; }) || {}).count + '</b> 件</span>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="card">' +
            '<div class="card-head"><h3>异常提醒</h3><div class="spacer"></div>' +
              '<span class="badge red">' + (alerts.overdueCases + alerts.overdueTodos + alerts.unpaid) + ' 项待处理</span></div>' +
            '<div class="card-pad" style="padding-top:6px">' +
              '<div class="alert-item" onclick="App.go(\'#/todos\')" style="cursor:pointer">' +
                '<span class="ic">' + U.icon('clock', 14) + '</span>' +
                '<div><div class="t">超期事项</div><div class="m">案件节点与待办已过截止日期</div></div>' +
                '<span class="ml-auto badge red">' + alerts.overdueCases + ' 件</span>' +
              '</div>' +
              (alerts.overdueCasesList.slice(0, 2).map(function (x) {
                return '<div class="alert-sub">· ' + U.esc(x.title) + ' <span class="muted">' + U.esc(x.nextHearing) + ' 开庭</span></div>';
              }).join('')) +
              '<div class="alert-item" onclick="App.go(\'#/todos\')" style="cursor:pointer">' +
                '<span class="ic warn">' + U.icon('check', 14) + '</span>' +
                '<div><div class="t">待办超期</div><div class="m">需尽快确认责任人并重新排期</div></div>' +
                '<span class="ml-auto badge amber">' + alerts.overdueTodos + ' 项</span>' +
              '</div>' +
              '<div class="alert-item" onclick="App.go(\'#/contracts\')" style="cursor:pointer">' +
                '<span class="ic warn">' + U.icon('coin', 14) + '</span>' +
                '<div><div class="t">待回款合同</div><div class="m">未收金额 ' + U.fmtWan(alerts.unpaidAmount) + ' 元</div></div>' +
                '<span class="ml-auto badge amber">' + alerts.unpaid + ' 项</span>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +

        // 趋势 + 经营快照
        '<div class="grid mt-16" style="grid-template-columns:1.9fr 1fr">' +
          '<div class="card">' +
            '<div class="card-head"><h3>回款与收入趋势</h3><div class="spacer"></div>' +
              '<div class="chart-legend"><span><i style="background:#3c6b55"></i>回款</span><span><i style="background:#b0884c"></i>确认收入</span></div>' +
            '</div>' +
            '<div class="card-pad" id="trendChart"></div>' +
          '</div>' +
          '<div class="card">' +
            '<div class="card-head"><h3>本月经营</h3><div class="spacer"></div><span class="sub">' + UI.esc(d.trend[d.trend.length - 1].month) + '</span></div>' +
            '<div class="card-pad">' +
              '<div class="kv"><span class="k">确认收入</span><span class="v">' + U.fmtMoney(c.income) + '</span></div>' +
              '<div class="kv"><span class="k">办案成本</span><span class="v">' + U.fmtMoney(c.cost) + '</span></div>' +
              '<div class="kv"><span class="k">当月利润</span><span class="v" style="color:var(--ok)">' + U.fmtMoney(c.profit) + '</span></div>' +
              '<div class="kv"><span class="k">利润率</span><span class="v">' + c.profitRate + '%</span></div>' +
              '<div class="progress-row mt-16"><div class="progress"><i style="width:' + Math.max(0, Math.min(100, c.profitRate)) + '%"></i></div>' +
                '<span class="pct">' + c.profitRate + '%</span></div>' +
              '<button class="btn btn-soft btn-sm btn-block mt-16" onclick="App.go(\'#/finance\')">查看经营核算</button>' +
            '</div>' +
          '</div>' +
        '</div>' +

        // 动态 + 团队
        '<div class="grid g-2 mt-16">' +
          '<div class="card">' +
            '<div class="card-head"><h3>最近动态</h3><div class="spacer"></div>' +
              '<button class="btn-link" onclick="App.go(\'#/logs\')">全部记录</button></div>' +
            '<div class="card-pad" style="padding-top:8px">' +
              (d.recentLogs.length ? d.recentLogs.slice(0, 7).map(function (l) {
                return '<div class="log-row">' + U.avatar(l.user, 'sm') +
                  '<div style="min-width:0"><div class="lr-t"><b>' + U.esc((l.user || {}).name || '系统') + '</b> ' + U.esc(l.target) +
                  '</div><div class="lr-m truncate">' + U.esc(l.detail || '') + '</div></div>' +
                  '<span class="lr-time">' + U.relTime(l.createdAt) + '</span></div>';
              }).join('') : U.emptyState('暂无操作记录', 'log')) +
            '</div>' +
          '</div>' +

          '<div class="card">' +
            '<div class="card-head"><h3>团队负载</h3><div class="spacer"></div>' +
              '<button class="btn-link" onclick="App.go(\'#/users\')">成员管理</button></div>' +
            '<div class="card-pad" style="padding-top:8px">' +
              usersRes.items.filter(function (u) { return u.status === 'active' && u.role !== 'finance'; })
                .sort(function (a, b) { return b.activeCaseCount - a.activeCaseCount; }).slice(0, 5)
                .map(function (u) {
                  var load = Math.min(100, Math.round((u.activeCaseCount / 20) * 100));
                  return '<div class="member-row">' + U.avatar(u, 'sm') +
                    '<div style="flex:1;min-width:0"><div class="flex-center gap-8"><span class="mr-n">' + U.esc(u.name) + '</span>' +
                    '<span class="tiny muted">' + U.esc(u.title) + '</span></div>' +
                    '<div class="progress thin mt-4"><i style="width:' + Math.max(load, 4) + '%"></i></div></div>' +
                    '<div class="mr-count"><b>' + u.activeCaseCount + '</b><span>在办</span></div></div>';
                }).join('') +
            '</div>' +
          '</div>' +
        '</div>';

      Charts.combo(document.getElementById('trendChart'), {
        labels: d.trend.map(function (t) { return t.label; }),
        bars: d.trend.map(function (t) { return t.receipt; }),
        line: d.trend.map(function (t) { return t.income; }),
        barName: '回款', lineName: '收入',
        aria: '近六个月回款与收入趋势',
      });
    },
  };
})(window);
