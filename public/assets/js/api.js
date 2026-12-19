/* API 客户端：统一鉴权、错误处理、查询串拼接 */
(function (w) {
  'use strict';

  var TOKEN_KEY = 'lawcrm_token';
  var USER_KEY = 'lawcrm_user';

  /* 托管平台（如工作台云）要求每个请求都带 sharecode，
     页面地址上的 sharecode 需要透传到接口与跳转里 */
  function shareCode() {
    try {
      var m = /[?&]sharecode=([^&#]+)/.exec(w.location.search || '');
      return m ? decodeURIComponent(m[1]) : '';
    } catch (e) { return ''; }
  }
  var SC = shareCode();

  function withShare(url) {
    if (!SC) return url;
    return url + (url.indexOf('?') === -1 ? '?' : '&') + 'sharecode=' + encodeURIComponent(SC);
  }

  var API = {
    token: null,
    user: null,
    withShare: withShare,

    loadAuth: function () {
      try {
        this.token = localStorage.getItem(TOKEN_KEY);
        var u = localStorage.getItem(USER_KEY);
        this.user = u ? JSON.parse(u) : null;
      } catch (e) {
        this.token = null;
        this.user = null;
      }
      return this.token;
    },

    saveAuth: function (token, user) {
      this.token = token;
      this.user = user;
      try {
        localStorage.setItem(TOKEN_KEY, token);
        localStorage.setItem(USER_KEY, JSON.stringify(user));
      } catch (e) { /* 忽略 */ }
    },

    clearAuth: function () {
      this.token = null;
      this.user = null;
      try {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
      } catch (e) { /* 忽略 */ }
    },

    logout: function () {
      var self = this;
      return this.post('/auth/logout').catch(function () {}).then(function () {
        self.clearAuth();
        location.replace(withShare('/'));
      });
    },

    buildUrl: function (path, query) {
      var qs = '';
      if (query && typeof query === 'object') {
        var parts = [];
        Object.keys(query).forEach(function (k) {
          var v = query[k];
          if (v === undefined || v === null || v === '') return;
          parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
        });
        if (parts.length) qs = '?' + parts.join('&');
      }
      return withShare('/api' + path + qs);
    },

    request: function (method, path, body, query) {
      var headers = { 'Accept': 'application/json' };
      if (body !== undefined && body !== null) headers['Content-Type'] = 'application/json';
      if (this.token) {
        headers.Authorization = 'Bearer ' + this.token;
        // 托管平台网关会覆盖 Authorization，改用专用头传令牌
        headers['X-Auth-Token'] = this.token;
      }

      return fetch(this.buildUrl(path, query), {
        method: method,
        headers: headers,
        body: body === undefined || body === null ? undefined : JSON.stringify(body),
      }).then(function (res) {
        if (res.status === 401) {
          API.clearAuth();
          location.replace(withShare('/'));
          throw new Error('登录已过期');
        }
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) throw new Error(data.error || '请求失败（' + res.status + '）');
          return data;
        });
      });
    },

    get: function (path, query) { return this.request('GET', path, null, query); },
    post: function (path, body, query) { return this.request('POST', path, body || {}, query); },
    put: function (path, body, query) { return this.request('PUT', path, body || {}, query); },
    del: function (path, query) { return this.request('DELETE', path, null, query); },
  };

  w.API = API;
})(window);
