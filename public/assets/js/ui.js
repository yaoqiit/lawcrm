/* UI 工具库：图标、格式化、抽屉、弹窗、提示、分页 */
(function (w) {
  'use strict';

  /* ------------------------------ 图标 ------------------------------ */
  var ICONS = {
    dashboard: '<rect x="3" y="3" width="7.5" height="9" rx="1.8"/><rect x="13.5" y="3" width="7.5" height="5.5" rx="1.8"/><rect x="13.5" y="11.5" width="7.5" height="9.5" rx="1.8"/><rect x="3" y="15" width="7.5" height="6" rx="1.8"/>',
    users: '<path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20"/><circle cx="9.5" cy="7.5" r="3.5"/><path d="M21 20v-1.5a3.6 3.6 0 0 0-2.7-3.4"/><path d="M15.5 4.2a3.5 3.5 0 0 1 0 6.6"/>',
    case: '<path d="M4 8.5h16a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5V10A1.5 1.5 0 0 1 4 8.5z"/><path d="M9 8.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v2.5"/><path d="M2.5 13.5h19"/>',
    chart: '<path d="M3 20h18"/><rect x="5" y="11" width="3.4" height="6.5" rx="1"/><rect x="10.3" y="6.5" width="3.4" height="11" rx="1"/><rect x="15.6" y="9" width="3.4" height="8.5" rx="1"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
    transfer: '<path d="M4 8h13"/><path d="M14 4.5L17.5 8 14 11.5"/><path d="M20 16H7"/><path d="M10 12.5L6.5 16 10 19.5"/>',
    check: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    team: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
    log: '<path d="M4 4h16v16H4z" opacity=".0"/><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1.2"/><circle cx="4" cy="12" r="1.2"/><circle cx="4" cy="18" r="1.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/>',
    close: '<path d="M18 6L6 18M6 6l12 12"/>',
    arrow: '<path d="M9 6l6 6-6 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    alert: '<path d="M12 4.5l9 15.5H3z"/><path d="M12 10v4"/><circle cx="12" cy="17" r=".9" fill="currentColor" stroke="none"/>',
    wallet: '<path d="M3 8.5A2.5 2.5 0 0 1 5.5 6H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5.5A2.5 2.5 0 0 1 3 16.5z"/><path d="M3 9h18"/><circle cx="16.5" cy="13.5" r="1.2"/>',
    coin: '<circle cx="12" cy="12" r="9"/><path d="M9 9.5h4.2a2 2 0 0 1 0 4H9h4.6M12 7v10"/>',
    briefcase: '<rect x="3" y="7.5" width="18" height="12" rx="2"/><path d="M8.5 7.5V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1.5"/><path d="M3 13h18"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
    building: '<rect x="4" y="3" width="16" height="18" rx="1.6"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2"/>',
    phone: '<path d="M6 3.5h3l1.5 4-2 1.5a12 12 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4 5.7 2 2 0 0 1 6 3.5z"/>',
    edit: '<path d="M4 20h4l10-10-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6 7l1 13h10l1-13"/>',
    download: '<path d="M12 4v11"/><path d="M7.5 11l4.5 4.5L16.5 11"/><path d="M4 20h16"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/>',
    logout: '<path d="M14 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-2"/><path d="M17 15l3-3-3-3"/><path d="M10 12h10"/>',
    scale: '<path d="M12 3.5v17"/><path d="M8 20.5h8"/><path d="M12 5.6l7 2"/><path d="M12 5.6l-7 2"/><path d="M5 7.6l-2.4 5.8a3.3 3.3 0 0 0 4.8 0L5 7.6z"/><path d="M19 7.6l-2.4 5.8a3.3 3.3 0 0 0 4.8 0L19 7.6z"/>',
    folder: '<path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4l2 2.5h9A1.5 1.5 0 0 1 21 10v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18z"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
    bell: '<path d="M18 15V10a6 6 0 1 0-12 0v5l-1.5 2.5h15z"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/>',
  };

  function icon(name, size) {
    var s = size || 18;
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }

  /* ------------------------------ 格式化 ------------------------------ */
  function esc(v) {
    if (v === null || v === undefined) return '';
    return String(v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtMoney(n, decimals) {
    var v = Number(n) || 0;
    var d = decimals === undefined ? 2 : decimals;
    return '¥' + v.toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function fmtWan(n) {
    var v = Number(n) || 0;
    if (Math.abs(v) >= 10000) {
      var w = v / 10000;
      return (Math.abs(w) >= 100 ? w.toFixed(0) : w.toFixed(2).replace(/\.?0+$/, '')) + ' 万';
    }
    return v.toLocaleString('zh-CN');
  }

  function fmtDate(s) {
    if (!s) return '—';
    var str = String(s);
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    var d = new Date(str);
    if (isNaN(d.getTime())) return str.slice(0, 10);
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }

  function fmtDateTime(s) {
    if (!s) return '—';
    var d = new Date(s);
    if (isNaN(d.getTime())) return String(s).slice(0, 16).replace('T', ' ');
    return fmtDate(s) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }

  function p2(n) { return String(n).padStart(2, '0'); }

  function relTime(s) {
    if (!s) return '—';
    var d = new Date(s);
    if (isNaN(d.getTime())) return fmtDate(s);
    var diff = Date.now() - d.getTime();
    var min = Math.floor(diff / 60000);
    if (min < 1) return '刚刚';
    if (min < 60) return min + ' 分钟前';
    var h = Math.floor(min / 60);
    if (h < 24) return h + ' 小时前';
    var day = Math.floor(h / 24);
    if (day < 30) return day + ' 天前';
    return fmtDate(s);
  }

  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }

  function daysBetween(a, b) {
    var d1 = new Date(a + 'T00:00:00');
    var d2 = new Date(b + 'T00:00:00');
    return Math.round((d2 - d1) / 86400000);
  }

  /* ------------------------------ 状态徽标 ------------------------------ */
  var STAGE_STYLE = {
    '咨询': 'gray', '受理': 'blue', '办案中': 'green',
    '待结案': 'amber', '已结案': 'ink', '已归档': 'gray',
  };
  var CUST_STATUS = {
    consult: ['咨询中', 'gray'], following: ['跟进中', 'amber'],
    signed: ['已签约', 'green'], lost: ['已流失', 'gray'],
  };
  var LEVEL = {
    key: ['重点客户', 'ink'], normal: ['普通客户', 'gray'], potential: ['潜在客户', 'blue'],
  };
  var TODO_STATUS = {
    pending: ['待处理', 'amber'], doing: ['进行中', 'blue'],
    overdue: ['已超期', 'red'], done: ['已完成', 'green'],
  };
  var CONTRACT_STATUS = {
    active: ['回款中', 'amber'], settled: ['已结清', 'green'],
  };

  function badge(text, tone) {
    return '<span class="badge ' + (tone || 'gray') + '">' + esc(text) + '</span>';
  }
  function stageBadge(stage) { return badge(stage, STAGE_STYLE[stage] || 'gray'); }
  function custStatusBadge(s) {
    var m = CUST_STATUS[s] || [s || '—', 'gray'];
    return badge(m[0], m[1]);
  }
  function levelBadge(l) {
    var m = LEVEL[l] || ['普通客户', 'gray'];
    return badge(m[0], m[1]);
  }
  function todoBadge(s, overdue) {
    if (overdue && s !== 'done') return badge('已超期', 'red');
    var m = TODO_STATUS[s] || [s, 'gray'];
    return badge(m[0], m[1]);
  }
  function contractBadge(s) {
    var m = CONTRACT_STATUS[s] || [s, 'gray'];
    return badge(m[0], m[1]);
  }

  function avatar(user, size) {
    if (!user) return '<span class="avatar ' + (size || '') + '" style="background:#8aa593">?</span>';
    var name = user.name || '?';
    var ch = name.length > 2 ? name.slice(-2) : name;
    var color = user.color || '#1E3D2F';
    return '<span class="avatar ' + (size || '') + '" style="background:' + esc(color) + '" title="' + esc(name) + '">' + esc(ch) + '</span>';
  }

  /* ------------------------------ Toast ------------------------------ */
  function toast(msg, type) {
    var host = document.getElementById('toastHost');
    if (!host) return;
    var el = document.createElement('div');
    el.className = 'toast ' + (type === 'error' ? 'err' : type === 'ok' ? 'ok' : '');
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(function () {
      el.style.transition = 'opacity .25s, transform .25s';
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      setTimeout(function () { el.remove(); }, 260);
    }, type === 'error' ? 3600 : 2400);
  }

  /* ------------------------------ 抽屉 / 弹窗 ------------------------------ */
  var overlay, drawer, modal, lastFocus;

  function initOverlay() {
    overlay = document.getElementById('overlay');
    drawer = document.getElementById('drawer');
    modal = document.getElementById('modal');
    if (overlay) overlay.addEventListener('click', closeAll);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeAll();
    });
  }

  function showOverlay() {
    if (overlay) overlay.classList.add('show');
    document.body.style.overflow = 'hidden';
  }

  function openDrawer(opts) {
    if (!drawer) initOverlay();
    lastFocus = document.activeElement;
    var head = document.getElementById('drawerHead');
    var body = document.getElementById('drawerBody');
    var foot = document.getElementById('drawerFoot');
    head.innerHTML = '<div style="flex:1;min-width:0">' +
      '<h3>' + (opts.title || '') + '</h3>' +
      (opts.sub ? '<div class="sub">' + opts.sub + '</div>' : '') +
      '</div><button class="icon-btn" aria-label="关闭" onclick="UI.closeDrawer()">' + icon('close', 16) + '</button>';
    body.innerHTML = opts.body || '';
    foot.innerHTML = opts.foot || '';
    foot.style.display = opts.foot ? 'flex' : 'none';
    drawer.classList.add('show');
    drawer.setAttribute('aria-hidden', 'false');
    showOverlay();
    body.scrollTop = 0;
    setTimeout(function () {
      var f = body.querySelector('input,select,textarea');
      if (f && opts.autoFocus !== false) f.focus();
    }, 220);
  }

  function closeDrawer() {
    if (!drawer) return;
    drawer.classList.remove('show');
    drawer.setAttribute('aria-hidden', 'true');
    hideOverlayIfIdle();
  }

  function openModal(opts) {
    if (!modal) initOverlay();
    lastFocus = document.activeElement;
    var head = document.getElementById('modalHead');
    var body = document.getElementById('modalBody');
    var foot = document.getElementById('modalFoot');
    head.innerHTML = '<div style="flex:1"><h3>' + (opts.title || '') + '</h3>' +
      (opts.sub ? '<div class="sub">' + opts.sub + '</div>' : '') + '</div>' +
      '<button class="icon-btn" aria-label="关闭" onclick="UI.closeModal()">' + icon('close', 16) + '</button>';
    body.innerHTML = opts.body || '';
    foot.innerHTML = opts.foot || '';
    foot.style.display = opts.foot ? 'flex' : 'none';
    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
    showOverlay();
    setTimeout(function () {
      var f = body.querySelector('input,select,textarea');
      if (f && opts.autoFocus !== false) f.focus();
    }, 200);
  }

  function closeModal() {
    if (!modal) return;
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
    hideOverlayIfIdle();
  }

  function hideOverlayIfIdle() {
    var drawerOpen = drawer && drawer.classList.contains('show');
    var modalOpen = modal && modal.classList.contains('show');
    if (!drawerOpen && !modalOpen) {
      if (overlay) overlay.classList.remove('show');
      document.body.style.overflow = '';
      if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    }
  }

  function closeAll() {
    if (drawer) { drawer.classList.remove('show'); drawer.setAttribute('aria-hidden', 'true'); }
    if (modal) { modal.classList.remove('show'); modal.setAttribute('aria-hidden', 'true'); }
    if (overlay) overlay.classList.remove('show');
    document.body.style.overflow = '';
  }

  /* ------------------------------ 确认框 ------------------------------ */
  function confirmAction(opts) {
    var o = typeof opts === 'string' ? { text: opts } : (opts || {});
    return new Promise(function (resolve) {
      openModal({
        title: o.title || '确认操作',
        body: '<p style="font-size:13.5px;line-height:1.85;color:var(--text-2)">' + esc(o.text || '确定执行此操作吗？') + '</p>' +
          (o.danger ? '<div class="badge red mt-12" style="font-size:12px">该操作不可撤销</div>' : ''),
        foot: '<button class="btn btn-ghost" id="cfmNo">取消</button>' +
          '<button class="btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + '" id="cfmYes">' + esc(o.confirmText || '确定') + '</button>',
        autoFocus: false,
      });
      var yes = document.getElementById('cfmYes');
      var no = document.getElementById('cfmNo');
      function done(v) { closeModal(); resolve(v); }
      if (yes) yes.onclick = function () { done(true); };
      if (no) no.onclick = function () { done(false); };
    });
  }

  /* ------------------------------ 分页条 ------------------------------ */
  function pager(data, handlerName) {
    if (!data) return '';
    var p = data.page || 1;
    var pages = data.pages || 1;
    var total = data.total || 0;
    return '<div class="pager">' +
      '<span>共 <b>' + total + '</b> 条 · 第 ' + p + ' / ' + pages + ' 页</span>' +
      '<div class="spacer"></div>' +
      '<button ' + (p <= 1 ? 'disabled' : '') + ' onclick="' + handlerName + '(' + (p - 1) + ')">上一页</button>' +
      '<button ' + (p >= pages ? 'disabled' : '') + ' onclick="' + handlerName + '(' + (p + 1) + ')">下一页</button>' +
      '</div>';
  }

  function emptyState(text, iconName) {
    return '<div class="empty">' + icon(iconName || 'folder', 40) + '<p>' + esc(text || '暂无数据') + '</p></div>';
  }

  /* ------------------------------ 表单工具 ------------------------------ */
  function formValues(scope) {
    var out = {};
    if (!scope) return out;
    scope.querySelectorAll('[name]').forEach(function (el) {
      if (el.type === 'checkbox') out[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
      else out[el.name] = el.value;
    });
    return out;
  }

  function debounce(fn, wait) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, wait || 320);
    };
  }

  function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }

  function initials(name) {
    if (!name) return '?';
    return name.length > 2 ? name.slice(-2) : name;
  }

  w.UI = {
    ICONS: ICONS, icon: icon, esc: esc,
    fmtMoney: fmtMoney, fmtWan: fmtWan, fmtDate: fmtDate, fmtDateTime: fmtDateTime,
    relTime: relTime, todayStr: todayStr, daysBetween: daysBetween, p2: p2,
    badge: badge, stageBadge: stageBadge, custStatusBadge: custStatusBadge, levelBadge: levelBadge,
    todoBadge: todoBadge, contractBadge: contractBadge, avatar: avatar, initials: initials,
    toast: toast,
    openDrawer: openDrawer, closeDrawer: closeDrawer,
    openModal: openModal, closeModal: closeModal, closeAll: closeAll,
    confirmAction: confirmAction,
    pager: pager, emptyState: emptyState, formValues: formValues, debounce: debounce, pct: pct,
    initOverlay: initOverlay,
  };
})(window);
