/* 账号系统（本地版）：账号密码为主，验证码在本地回显（无短信通道）。
   对外接口与云端版完全一致，界面层无需改动；数据走 local-api.js 的 /api/*。 */
(function (global) {
  'use strict';

  var A = {};
  var USER_KEY = 'fs_user';
  var GUEST_KEY = 'fs_guest';
  var TOKEN_KEY = 'fs_token';
  var GUEST = { id: 'guest', username: 'guest', name: '游客', avatar: '📖', authType: 'guest', role: 'viewer', hint: '', status: 'active' };
  A.GUEST = GUEST;

  var _user = null, _guest = false, _token = '';
  var pending = null;   /* { phone, code } 本地生成的验证码 */

  function saveAuth() {
    try {
      if (_user) localStorage.setItem(USER_KEY, JSON.stringify(_user)); else localStorage.removeItem(USER_KEY);
      if (_guest) localStorage.setItem(GUEST_KEY, '1'); else localStorage.removeItem(GUEST_KEY);
      if (_token) localStorage.setItem(TOKEN_KEY, _token); else localStorage.removeItem(TOKEN_KEY);
    } catch (e) {}
  }

  function api(method, path, body) {
    var headers = { 'Content-Type': 'application/json' };
    if (_token) headers.Authorization = 'Bearer ' + _token;
    var opts = { method: method, headers: headers };
    if (body !== undefined && body !== null) opts.body = JSON.stringify(body);
    return fetch(path, opts).then(function (r) {
      return r.json().then(function (j) { return { status: r.status, body: j }; })
        .catch(function () { return { status: r.status, body: {} }; });
    }).catch(function (e) { return { status: 0, body: { ok: false, msg: '网络错误：' + e.message } }; });
  }
  A.api = api;
  A.token = function () { return _token; };

  function applyUser(u, token) {
    if (token) _token = token;
    if (!u) return null;
    _user = {
      id: u.id || '',
      username: u.username || u.name || '用户',
      name: u.name || '我',
      avatar: u.avatar || '',
      hint: u.hint || '',
      role: u.role || 'owner',
      status: u.status || 'active',
      authType: 'password',
      phone: u.phone || '',
      hasPhone: !!u.hasPhone
    };
    _guest = false; pending = null; saveAuth();
    return _user;
  }

  /* 恢复会话：本地 token 走 /api/me 校验；失效则清掉重新登录 */
  A.init = function () {
    try {
      var u = localStorage.getItem(USER_KEY);
      if (u) { try { _user = JSON.parse(u); } catch (e) { _user = null; } }
      _token = localStorage.getItem(TOKEN_KEY) || '';
      if (localStorage.getItem(GUEST_KEY)) _guest = true;
    } catch (e) {}
    if (_guest) return Promise.resolve(true);
    if (!_token) { _user = null; saveAuth(); return Promise.resolve(false); }
    return api('GET', '/api/me').then(function (res) {
      if (res.status === 200 && res.body && res.body.ok && res.body.user) {
        applyUser(res.body.user, _token);
        return true;
      }
      _user = null; _token = ''; saveAuth();
      return false;
    }).catch(function () { return !!_user; });
  };

  /* 第一步：本地生成验证码并回显（没有短信通道）。发送给未注册号码也允许，用于注册。 */
  A.sendCode = function (phone) {
    phone = String(phone || '').replace(/\D/g, '');
    if (!/^1\d{10}$/.test(phone)) return Promise.resolve({ ok: false, msg: '请输入正确的 11 位手机号' });
    var code = String(Math.floor(100000 + Math.random() * 900000));
    pending = { phone: phone, code: code };
    /* 写入本地库，供「验证码登录」校验（未注册号码也允许写入，注册时忽略） */
    api('POST', '/api/code-set', { phone: phone, code: code });
    return Promise.resolve({
      ok: true, phone: phone, code: code,
      msg: '本地验证码 ' + code + '（无短信通道，请直接填入）'
    });
  };

  /* 验证码登录：本地校验通过后用「手机号 + 本地验证码」直接签发会话（无需密码）。
     仅对已注册账号有效；未注册则提示先注册。 */
  A.login = function (phone, code) {
    phone = String(phone || '').replace(/\D/g, '');
    code = String(code || '').replace(/\D/g, '');
    if (!/^1\d{10}$/.test(phone)) return Promise.resolve({ ok: false, msg: '请输入正确的 11 位手机号' });
    if (!/^\d{6}$/.test(code)) return Promise.resolve({ ok: false, msg: '请输入 6 位验证码' });
    if (!pending || pending.phone !== phone) return Promise.resolve({ ok: false, msg: '请先获取这个手机号的验证码' });
    if (code !== pending.code) return Promise.resolve({ ok: false, msg: '验证码不对' });
    return api('POST', '/api/code-login', { phone: phone, code: code }).then(function (res) {
      if (res.status === 200 && res.body && res.body.ok) {
        return { ok: true, user: applyUser(res.body.user, res.body.token) };
      }
      return { ok: false, msg: (res.body && res.body.msg) || '该手机号尚未注册，请先注册' };
    }).catch(function (e) { return { ok: false, msg: '网络异常：' + (e && e.message || '') }; });
  };

  /* 注册：手机号作用户名 + 密码 + 昵称，验证码仅本地校验 */
  A.register = function (o) {
    o = o || {};
    var phone = String(o.phone || '').replace(/\D/g, '');
    var pass = String(o.password || '');
    var code = String(o.code || '').replace(/\D/g, '');
    var name = String(o.name || '').trim();
    if (!/^1\d{10}$/.test(phone)) return Promise.resolve({ ok: false, msg: '请输入正确的 11 位手机号' });
    if (pass.length < 6) return Promise.resolve({ ok: false, msg: '请设置至少 6 位密码' });
    if (!/^\d{6}$/.test(code)) return Promise.resolve({ ok: false, msg: '请输入 6 位验证码' });
    if (!pending || pending.phone !== phone || code !== pending.code) return Promise.resolve({ ok: false, msg: '验证码不对，请重新获取' });
    if (!name) name = '用户' + phone.slice(-4);
    return api('POST', '/api/register', { name: name, username: phone, pass: pass, phone: phone }).then(function (res) {
      if (res.status === 200 && res.body && res.body.ok) {
        return { ok: true, user: applyUser(res.body.user, res.body.token) };
      }
      return { ok: false, msg: (res.body && res.body.msg) || '注册失败，请重试' };
    }).catch(function (e) { return { ok: false, msg: '网络异常：' + (e && e.message || '') }; });
  };

  /* 密码登录：手机号 + 密码 */
  A.loginWithPassword = function (phone, password) {
    phone = String(phone || '').replace(/\D/g, '');
    password = String(password || '');
    if (!/^1\d{10}$/.test(phone)) return Promise.resolve({ ok: false, msg: '请输入正确的 11 位手机号' });
    if (!password) return Promise.resolve({ ok: false, msg: '请输入登录密码' });
    return api('POST', '/api/login', { username: phone, pass: password }).then(function (res) {
      if (res.status === 200 && res.body && res.body.ok) {
        return { ok: true, user: applyUser(res.body.user, res.body.token) };
      }
      return { ok: false, msg: (res.body && res.body.msg) || '手机号或密码不对' };
    }).catch(function (e) { return { ok: false, msg: '网络异常：' + (e && e.message || '') }; });
  };

  /* 修改密码 */
  A.changePass = function (oldPass, newPass) {
    if (!A.isLoggedIn()) return Promise.resolve({ ok: false, msg: '请先登录' });
    newPass = String(newPass || '');
    if (newPass.length < 6) return Promise.resolve({ ok: false, msg: '新密码至少 6 位' });
    return api('POST', '/api/change-pass', { oldPass: String(oldPass || ''), newPass: newPass }).then(function (res) {
      if (res.status === 200 && res.body && res.body.ok) return { ok: true };
      return { ok: false, msg: (res.body && res.body.msg) || '修改失败' };
    }).catch(function (e) { return { ok: false, msg: '网络异常：' + (e && e.message || '') }; });
  };

  /* 用验证码重设密码：sendCode 把验证码写入 pending；这里同时写入后端 reset 记录后校验 */
  A.resetPassWithCode = function (phone, code, newPass) {
    phone = String(phone || '').replace(/\D/g, '');
    code = String(code || '').replace(/\D/g, '');
    newPass = String(newPass || '');
    if (!/^1\d{10}$/.test(phone)) return Promise.resolve({ ok: false, msg: '请输入正确的 11 位手机号' });
    if (!/^\d{6}$/.test(code)) return Promise.resolve({ ok: false, msg: '请输入 6 位验证码' });
    if (newPass.length < 6) return Promise.resolve({ ok: false, msg: '新密码至少 6 位' });
    /* 本地先按 pending 校验 */
    if (!pending || pending.phone !== phone || code !== pending.code) {
      return Promise.resolve({ ok: false, msg: '验证码不对，请重新获取' });
    }
    /* 同步后端 reset 记录：/api/forgot/start 会生成自己的验证码，这里用它覆盖为同一个 */
    return api('POST', '/api/forgot/start', { phone: phone }).then(function (r0) {
      return api('POST', '/api/forgot/reset-sync', { phone: phone, code: code });
    }).then(function () {
      return api('POST', '/api/forgot/reset', { phone: phone, code: code, pass: newPass });
    }).then(function (res) {
      if (res.status === 200 && res.body && res.body.ok) return { ok: true };
      return { ok: false, msg: (res.body && res.body.msg) || '重设失败，请重新获取验证码' };
    }).catch(function (e) { return { ok: false, msg: '网络异常：' + (e && e.message || '') }; });
  };

  A.forgotStart = function (phone) { return A.sendCode(phone); };
  A.forgotReset = function (o) { return A.resetPassWithCode(o.phone, o.code, o.password || o.pass); };

  A.logout = function () {
    _user = null; _guest = false; pending = null;
    var token = _token; _token = ''; saveAuth();
    if (token) return api('POST', '/api/logout').then(function () { return { ok: true }; }).catch(function () { return { ok: true }; });
    return Promise.resolve({ ok: true });
  };

  A.guestLogin = function () {
    _guest = true; _user = null; pending = null; saveAuth();
    try { GUEST.avatar = localStorage.getItem('fs_guest_avatar') || '📖'; } catch (e) {}
    return { ok: true, user: GUEST };
  };

  A.currentUserId = function () { return _guest ? 'guest' : (_user ? _user.id : ''); };
  A.isLoggedIn = function () { return !!_user && !_guest; };
  A.isGuest = function () { return _guest; };
  A.current = function () { return _guest ? GUEST : _user; };
  A.isAdmin = function () { return !!(_user && _user.role === 'admin'); };   /* 本地版保留管理端 */
  A.canRoute = function () { return A.isLoggedIn() || A.isGuest(); };

  /* 账号资料：本地版把昵称写进本地库 */
  A.updateProfile = function (patch) {
    patch = patch || {};
    if (_user) {
      ['name', 'avatar', 'hint'].forEach(function (k) {
        if (patch[k] != null && String(patch[k]).trim() !== '') _user[k] = String(patch[k]).trim();
      });
      saveAuth();
      api('POST', '/api/update-profile', patch);
    }
    return Promise.resolve({ ok: true, user: _user });
  };

  A.setAvatar = function (av) {
    var val = String(av == null ? '' : av).trim();
    if (_user) { _user.avatar = val; saveAuth(); api('POST', '/api/update-profile', { avatar: val }); }
    if (_guest) { GUEST.avatar = val || '📖'; try { localStorage.setItem('fs_guest_avatar', val); } catch (e) {} }
    try { if (global.U && global.U.setMyAvatar) global.U.setMyAvatar(val); } catch (e) {}
    return Promise.resolve({ ok: true, avatar: val });
  };

  A.deleteAccount = function () {
    return api('POST', '/api/delete-account').then(function (res) {
      if (res.status === 200 && res.body && res.body.ok) {
        _user = null; _token = ''; _guest = false; saveAuth();
        return { ok: true };
      }
      return { ok: false, msg: (res.body && res.body.msg) || '注销失败' };
    }).catch(function (e) { return { ok: false, msg: '网络异常' }; });
  };

  A.strength = function (pass) {
    var p = String(pass || '');
    if (p.length < 6) return { lv: 0, text: '太短，至少 6 位' };
    var kinds = (/\d/.test(p) ? 1 : 0) + (/[a-zA-Z]/.test(p) ? 1 : 0) + (/[^0-9a-zA-Z]/.test(p) ? 1 : 0);
    if (p.length >= 10 && kinds >= 2) return { lv: 3, text: '够结实' };
    if (p.length >= 8 || kinds >= 2) return { lv: 2, text: '还可以' };
    return { lv: 1, text: '偏简单' };
  };
  A.VIA_LABEL = { phone: '📱 手机号登录', password: '🔑 密码登录', guest: '📖 示例', demo: '📖 示例' };

  global.Auth = A;
})(window);
