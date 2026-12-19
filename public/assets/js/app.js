/* 应用外壳：登录校验、导航、路由、全局搜索 */
(function (w) {
  'use strict';

  var NAV = [
    { group: '业务总览', items: [{ key: 'dashboard', label: '工作台', icon: 'dashboard' }] },
    {
      group: '客户与案件', items: [
        { key: 'customers', label: '客户管理', icon: 'users' },
        { key: 'cases', label: '案件管理', icon: 'case' },
      ]
    },
    {
      group: '经营与协同', items: [
        { key: 'finance', label: '经营核算', icon: 'chart' },
        { key: 'contracts', label: '合同回款', icon: 'doc' },
        { key: 'handover', label: '业务交接', icon: 'transfer' },
        { key: 'todos', label: '待办提醒', icon: 'check' },
      ]
    },
    {
      group: '系统管理', items: [
        { key: 'users', label: '团队成员', icon: 'team' },
        { key: 'logs', label: '操作日志', icon: 'log' },
      ]
    },
  ];

  var App = {
    data: {},
    currentKey: 'dashboard',
    currentQuery: {},
    navCounts: {},

    init: function () {
      if (!API.loadAuth()) { location.replace(API.withShare('/')); return; }
      UI.initOverlay();
      this.renderNav();
      this.renderUser();
      var self = this;

      this.loadBootstrap().then(function () {
        self.bindGlobal();
        self.renderRoute();
      }).catch(function (err) {
        UI.toast(err.message || '加载失败', 'error');
      });

      window.addEventListener('hashchange', function () { self.renderRoute(); });

      document.getElementById('menuBtn').addEventListener('click', function () {
        document.getElementById('sidebar').classList.toggle('show');
      });
    },

    loadBootstrap: function () {
      var self = this;
      return API.get('/bootstrap').then(function (d) {
        self.data = d;
        API.user = d.me;
        return d;
      });
    },

    renderNav: function () {
      var nav = document.getElementById('nav');
      nav.innerHTML = NAV.map(function (g) {
        return '<div class="nav-group-label">' + g.group + '</div>' + g.items.map(function (it) {
          return '<a class="nav-item" href="#/' + it.key + '" data-key="' + it.key + '">' +
            UI.icon(it.icon, 17) + '<span>' + it.label + '</span>' +
            '<span class="badge-dot" data-count="' + it.key + '" style="display:none">0</span></a>';
        }).join('');
      }).join('');

      nav.querySelectorAll('.nav-item').forEach(function (el) {
        el.addEventListener('click', function () {
          document.getElementById('sidebar').classList.remove('show');
        });
      });
    },

    setNavCounts: function (map) {
      Object.keys(map || {}).forEach(function (k) {
        var el = document.querySelector('[data-count="' + k + '"]');
        if (!el) return;
        var v = map[k];
        if (v > 0) { el.textContent = v > 99 ? '99+' : v; el.style.display = 'inline-block'; }
        else el.style.display = 'none';
      });
    },

    renderUser: function () {
      var u = API.user || {};
      var chip = document.getElementById('userChip');
      chip.innerHTML = UI.avatar(u, '') +
        '<div style="min-width:0"><div class="n truncate">' + UI.esc(u.name || '') + '</div>' +
        '<div class="r truncate">' + UI.esc(u.title || '') + '</div></div>' +
        '<button class="out" id="logoutBtn" title="退出登录" aria-label="退出登录">' + UI.icon('logout', 15) + '</button>';
      var btn = document.getElementById('logoutBtn');
      if (btn) {
        btn.addEventListener('click', function () {
          UI.confirmAction({ title: '退出登录', text: '确认退出当前账号？', confirmText: '退出' }).then(function (ok) {
            if (ok) API.logout();
          });
        });
      }
    },

    bindGlobal: function () {
      var input = document.getElementById('globalSearch');
      if (!input) return;
      var go = function () {
        var q = input.value.trim();
        if (!q) return;
        location.hash = '#/customers?q=' + encodeURIComponent(q);
        input.value = '';
      };
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
      // 快捷键：/ 聚焦搜索
      document.addEventListener('keydown', function (e) {
        if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
          e.preventDefault();
          input.focus();
        }
      });
    },

    parseHash: function () {
      var raw = location.hash.replace(/^#/, '') || '/dashboard';
      var parts = raw.split('?');
      var key = parts[0].replace(/^\//, '').split('/')[0] || 'dashboard';
      var query = {};
      if (parts[1]) {
        parts[1].split('&').forEach(function (kv) {
          var p = kv.split('=');
          if (p[0]) query[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
        });
      }
      return { key: key, query: query };
    },

    renderRoute: function () {
      var route = this.parseHash();
      var key = route.key;
      var view = w.Views[key] || w.Views.dashboard;
      if (!w.Views[key]) key = 'dashboard';
      this.currentKey = key;
      this.currentQuery = route.query;

      document.querySelectorAll('.nav-item').forEach(function (el) {
        el.classList.toggle('active', el.getAttribute('data-key') === key);
      });

      var meta = view.meta || {};
      document.getElementById('pageTitle').textContent = meta.title || '';
      document.getElementById('pageSub').textContent = meta.sub || '';
      document.title = (meta.title || '工作台') + ' · 律所 CRM';

      this.setActions('');
      var container = document.getElementById('view');
      container.classList.remove('view-wide'); // 由各视图按需加回（如待办列表铺满整宽）
      container.innerHTML = '<div style="padding:40px 0;text-align:center;color:var(--text-3);font-size:13px">加载中…</div>';
      container.scrollTop = 0;
      document.getElementById('main').scrollTop = 0;

      var self = this;
      Promise.resolve(view.render(container, this)).catch(function (err) {
        container.innerHTML = '<div class="card card-pad" style="margin-top:20px"><p style="color:var(--danger);font-size:13.5px">加载失败：' + UI.esc(err.message || '未知错误') + '</p></div>';
      });
    },

    setActions: function (html) {
      document.getElementById('topActions').innerHTML = html || '';
    },

    setTitle: function (title, sub) {
      document.getElementById('pageTitle').textContent = title || '';
      document.getElementById('pageSub').textContent = sub || '';
      document.title = (title || '') + ' · 律所 CRM';
    },

    refresh: function () { this.renderRoute(); },

    go: function (hash) { location.hash = hash; },

    userById: function (id) {
      return (this.data.users || []).find(function (u) { return u.id === id; }) || null;
    },

    lawyers: function () {
      return (this.data.users || []).filter(function (u) { return u.status === 'active' && u.role !== 'finance'; });
    },
  };

  w.App = App;
  w.Views = w.Views || {};
  document.addEventListener('DOMContentLoaded', function () { App.init(); });
})(window);
