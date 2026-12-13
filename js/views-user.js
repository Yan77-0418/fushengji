/* 账号界面：登录 / 注册 / 忘记密码(联系管理员) / 账号维护 —— 服务端账号 */
(function (global) {
  'use strict';
  var Views = global.Views || (global.Views = {});
  var A = U.Actions;
  /* 记住密码：只存在本机浏览器，不上传云端 */
  var REMEMBER_KEY = 'fs_remember_login';
  /* 记住账号：手机号单独记住，由「保存账号」复选框控制 */
  var ACCOUNT_KEY = 'fs_last_account';
  var SAVE_ACCOUNT_KEY = 'fs_save_account';
  /* 账号记忆：四重保险。本地 file:// / 隐私模式 / WebView 里 localStorage 或 Cookie
     可能写入失败（被 try/catch 吞掉），所以同时写 sessionStorage 与 window.name。
     window.name 在同一标签页内跨刷新必定保留，且不依赖 origin/cookie 策略，
     是本地打开时最可靠的一份；读取时按 localStorage→session→window.name→Cookie 依次取。 */
  var NAME_KEY = '__fsacct__';
  function validPhone(v) { return (typeof v === 'string' && /^1\d{10}$/.test(v)) ? v : ''; }
  /* 终极兜底：把账号写进 URL 查询参数。localStorage/sessionStorage/Cookie/window.name
     在沙箱 iframe、无痕、file:// 等环境里都可能失效或被隔离，但地址栏在同一页刷新时
     一定保留。用 history.replaceState 写入，不改 hash、不触发路由、不产生历史记录。 */
  function readFromUrl() {
    try {
      var m = String(location.search || '').match(/[?&]fsacct=(1\d{10})(?:&|$)/);
      return m ? m[1] : '';
    } catch (e) { return ''; }
  }
  /* 地址栏 query 在 WorkBuddy 预览 / 分享面板里可能被宿主重置；hash 是应用自己控制的路由，
     只要页面没被完全换掉就会保留。把账号同时写进 #/login?fsacct=...，多一层兜底。 */
  function readFromHash() {
    try {
      var m = String(location.hash || '').match(/[?&]fsacct=(1\d{10})(?:&|$)/);
      return m ? m[1] : '';
    } catch (e) { return ''; }
  }
  function writeToHash(phone) {
    try {
      var h = String(location.hash || '');
      if (!/^#\/?login(?:[?\/]|$)/.test(h)) return;
      var rest = h.replace(/^#\/?login/, '').replace(/^\?/, '');
      var q = [];
      rest.split('&').forEach(function (kv) {
        if (!kv || kv.indexOf('fsacct=') === 0) return;
        q.push(kv);
      });
      if (phone) q.push('fsacct=' + phone);
      location.hash = '#/login' + (q.length ? '?' + q.join('&') : '');
    } catch (e) {}
  }
  function writeToUrl(phone) {
    try {
      var base = location.pathname || '';
      var q = [];
      String(location.search || '').replace(/^\?/, '').split('&').forEach(function (kv) {
        if (!kv || kv.indexOf('fsacct=') === 0) return;
        q.push(kv);
      });
      if (phone) q.push('fsacct=' + phone);
      history.replaceState(null, '', base + (q.length ? '?' + q.join('&') : '') + (location.hash || ''));
    } catch (e) {}
  }
  function readAccount() {
    var v;
    /* 本地存储优先；它们是“最近一次”的权威值。window.name / hash / query 是浏览器禁用存储时的兜底。 */
    try { v = validPhone(localStorage.getItem(ACCOUNT_KEY)); if (v) return v; } catch (e) {}
    try { v = validPhone(sessionStorage.getItem(ACCOUNT_KEY)); if (v) return v; } catch (e) {}
    try {
      var nm = String(global.name || '');
      var hit = nm.match(/(?:^|&)fs=(1\d{10})(?:&|$)/);
      v = validPhone(hit ? hit[1] : '');
      if (v) return v;
    } catch (e) {}
    try { v = readFromHash(); if (v) return v; } catch (e) {}
    try { v = readFromUrl(); if (v) return v; } catch (e) {}
    try {
      var m = document.cookie.match(/(?:^|;\s*)fs_last_account=([^;]+)/);
      v = m ? validPhone(decodeURIComponent(m[1])) : '';
      if (v) return v;
    } catch (e) {}
    return '';
  }
  function writeWindowName(phone) {
    try {
      var nm = String(global.name || '');
      /* 去掉自己之前写的一段，保留页面可能用到的其它 name 内容 */
      nm = nm.replace(/(?:^|&)fs=1\d{10}(?=&|$)/, '').replace(/^&|&$|&&/g, '');
      global.name = phone ? (nm ? nm + '&' : '') + 'fs=' + phone : nm;
    } catch (e) {}
  }
  function readSaveAccount() {
    /* 保存开关也存多份：localStorage 失效时退回 sessionStorage / window.name */
    var v = null;
    try { v = localStorage.getItem(SAVE_ACCOUNT_KEY); } catch (e) {}
    if (v == null) { try { v = sessionStorage.getItem(SAVE_ACCOUNT_KEY); } catch (e) {} }
    if (v == null) {
      try { var nm = String(global.name || ''); var h = nm.match(/(?:^|&)sv=([01])(?:&|$)/); if (h) v = h[1]; } catch (e) {}
    }
    if (v == null) return true;   /* 默认勾选：记住账号 */
    return v !== '0';
  }
  function writeSaveFlag(on) {
    var v = on ? '1' : '0';
    try { localStorage.setItem(SAVE_ACCOUNT_KEY, v); } catch (e) {}
    try { sessionStorage.setItem(SAVE_ACCOUNT_KEY, v); } catch (e) {}
    try {
      var nm = String(global.name || '').replace(/(?:^|&)sv=[01](?=&|$)/, '').replace(/^&|&$|&&/g, '');
      global.name = nm ? nm + '&sv=' + v : 'sv=' + v;
    } catch (e) {}
  }
  function saveAccount(phone) {
    /* 未勾选「保存账号」时不写入，且清掉此前保存的账号 */
    if (!UI.saveAccount) return clearAccount();
    if (!/^1\d{10}$/.test(phone)) return;
    try { localStorage.setItem(ACCOUNT_KEY, phone); } catch (e) {}
    try { sessionStorage.setItem(ACCOUNT_KEY, phone); } catch (e) {}
    writeToUrl(phone);
    writeToHash(phone);
    writeWindowName(phone);
    try { document.cookie = 'fs_last_account=' + encodeURIComponent(phone) + ';path=/;max-age=31536000;SameSite=Lax'; } catch (e) {}
  }
  function clearAccount() {
    try { localStorage.removeItem(ACCOUNT_KEY); } catch (e) {}
    try { sessionStorage.removeItem(ACCOUNT_KEY); } catch (e) {}
    writeToUrl('');
    writeToHash('');
    writeWindowName('');
    try { document.cookie = 'fs_last_account=;path=/;max-age=0;SameSite=Lax'; } catch (e) {}
  }
  function readRemember() {
    try {
      var raw = localStorage.getItem(REMEMBER_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      return (o && typeof o.phone === 'string' && typeof o.password === 'string') ? o : null;
    } catch (e) { return null; }
  }
  function saveRemember(phone, password) {
    try { localStorage.setItem(REMEMBER_KEY, JSON.stringify({ phone: phone, password: password })); } catch (e) {}
  }
  function clearRemember() {
    try { localStorage.removeItem(REMEMBER_KEY); } catch (e) {}
  }
  var remembered = readRemember() || {};
  var UI = {
    tab: 'signin', mode: 'password', setPass: false, name: '',
    /* 手机号优先取「记住密码」里的，其次取单独记住的账号 */
    phone: readAccount() || remembered.phone || '', pass: remembered.password || '', remember: !!remembered.password,
    saveAccount: readSaveAccount(), pwdErr: false
  };
  /* 图标语义=当前状态：睁眼=正在显示明文，划线眼=已隐藏（圆点） */
  var EYE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M2.2 12s3.6-6.3 9.8-6.3 9.8 6.3 9.8 6.3-3.6 6.3-9.8 6.3S2.2 12 2.2 12z"/>' +
    '<circle cx="12" cy="12" r="2.7"/></svg>';
  var EYE_OFF_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M4 4l16 16"/><path d="M9.6 6.2A9.8 9.8 0 0 1 12 5.7c6.2 0 9.8 6.3 9.8 6.3a17 17 0 0 1-3.3 3.9"/>' +
    '<path d="M6.3 8.4A17 17 0 0 0 2.2 12s3.6 6.3 9.8 6.3c1.1 0 2.1-.2 3-.5"/>' +
    '<path d="M9.9 10.1a2.9 2.9 0 0 0 4 4"/></svg>';
  /* 进入按钮：羽毛笔书写，呼应「浮生记」记录人生的主题 */
  var ENTER_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M20.2 3.8c1.1 1.1 1.1 2.9 0 4L10 18l-4.6 1.4L6.8 15 20.2 3.8z"/>' +
    '<path d="M4 20.5h16"/>' +
    '<path d="M14.6 6.4l3 3"/></svg>';

  function pw(id) { return (U.$(id) || {}).value || ''; }
  function val(id) { return U.trim((U.$(id) || {}).value); }
  /* 密码错误红字：仅在卡片内提示，不弹窗 */
  function showPwdErr(msg) {
    UI.pwdErr = true;
    UI.pwdErrMsg = msg || '密码输入错误';
    global.reRender();
  }

  /* 登录卡内回车即提交 */
  if (!global.__lgEnterBound) {
    global.__lgEnterBound = true;
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var t = e.target;
      if (!t || !t.closest || !t.closest('.lg-card')) return;
      var phoneEl = U.$('#lgPhone');
      if (phoneEl && /^1\d{10}$/.test(U.trim(phoneEl.value))) saveAccount(U.trim(phoneEl.value));
      var btn = U.$('.lg-card .lg-btn.main');
      if (btn) btn.click();
    });
  }
  /* 记住密码：输入内容同步到 UI，切换登录模式/重渲染时不丢失 */
  if (!global.__lgRememberBound) {
    global.__lgRememberBound = true;
    document.addEventListener('input', function (e) {
      if (!e.target) return;
      if (e.target.id === 'lgPass') {
        UI.pass = e.target.value;
        if (UI.pwdErr) {
          UI.pwdErr = false; UI.pwdErrMsg = '';
          var errEl = U.$('.lg-pwerr');
          if (errEl) errEl.textContent = '';
        }
      }
      if (e.target.id === 'lgPhone') {
        UI.phone = e.target.value;
        /* 输入即记忆账号：只要输过合法手机号就记住，不依赖登录是否成功
           （示例模式、登录失败、验证码未发等场景也能记住） */
        if (/^1\d{10}$/.test(U.trim(e.target.value))) saveAccount(U.trim(e.target.value));
      }
    });
    /* 浏览器自动填充、粘贴后失焦，都再记一次账号，不依赖 input 事件一定触发 */
    function capturePhone(el) {
      if (!el || el.id !== 'lgPhone') return;
      UI.phone = el.value || '';
      var ph = U.trim(UI.phone);
      if (/^1\d{10}$/.test(ph)) saveAccount(ph);
    }
    document.addEventListener('change', function (e) {
      if (!e.target) return;
      capturePhone(e.target);
      if (e.target.id === 'lgRemember') {
        UI.remember = !!e.target.checked;
        /* 取消勾选「记住密码」：立即清空内存密码、持久层密码和当前密码框，
           确保“没记住密码”时页面任何地方都不再残留密码 */
        if (!UI.remember) {
          UI.pass = '';
          clearRemember();
          var pe = U.$('#lgPass');
          if (pe) { pe.value = ''; pe.setAttribute('autocomplete', 'new-password'); }
        }
      }
      if (e.target.id === 'lgSaveAccount') {
        UI.saveAccount = !!e.target.checked;
        writeSaveFlag(UI.saveAccount);
        if (!UI.saveAccount) clearAccount();
        else if (UI.phone) saveAccount(UI.phone);
      }
    });
    document.addEventListener('focusout', function (e) { capturePhone(e.target); });
    /* 页面离开前强制抓一次输入框：浏览器自动填充常常不触发 input/change，
       刷新/关闭时直接从 DOM 读，确保 autofill 的手机号也能记住。 */
    function captureOnLeave() {
      var el = U.$('#lgPhone');
      if (el) capturePhone(el);
    }
    global.addEventListener('pagehide', captureOnLeave);
    global.addEventListener('beforeunload', captureOnLeave);
  }

  function leftCol() {
    return '<div class="lg-left">' +
      '<div class="lg-brand"><span class="lg-mark"><svg viewBox="0 0 24 24" fill="none" stroke="#fdf9f0" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M4 12.5c2.3-.9 5-.8 7.2.6v7.2c-2.2-1.4-4.9-1.5-7.2-.6z"/>' +
        '<path d="M20 12.5c-2.3-.9-5-.8-7.2.6v7.2c2.2-1.4 4.9-1.5 7.2-.6z"/>' +
        '<path d="M12 12.8V4.8"/>' +
        '<path d="M12 7.2c-.3-2.2-1.6-3.5-3.8-3.8.3 2.2 1.6 3.5 3.8 3.8z"/>' +
        '<path d="M12 7.2c.3-2.2 1.6-3.5 3.8-3.8-.3 2.2-1.6 3.5-3.8 3.8z"/>' +
        '</svg></span>' +
      '<div><div class="lg-title">浮生记</div>' +
      '<div class="lg-sub">按主题、人物、时间，把一辈子的事理清楚</div></div></div>' +
      '<div class="lg-desc">' +
      '<p>把事情一件件写下来，哪怕只有一句话；可以从主题、人物、时间任何一个角度切入。</p>' +
      '<p>「主题」是主轴——一件事归一类；「时光」按年份排成树；「人物」每人一条线。写得多了，年谱自然就长出来了。</p>' +
      '</div>' +
      '<div class="lg-note"><div class="small strong">关于账号</div>' +
      '<div class="small">本地版：注册时设好密码，以后用手机号 + 密码即可进入。记录保存在这台设备的浏览器里，不会上云；换设备或清理浏览器数据会丢失，请在设置里定期导出备份。</div></div></div>';
  }

  function tabs(active) {
    return '<div class="lg-tabs">' +
      '<span class="lg-tab' + (active === 'signin' ? ' on' : '') + '" data-act="lgTab" data-tab="signin">登录</span>' +
      '<span class="lg-tab' + (active === 'register' ? ' on' : '') + '" data-act="lgTab" data-tab="register">注册</span>' +
      '</div>';
  }

  /* ---------- 登录 / 注册 ---------- */
  function modeTabs() {
    return '<div class="lg-tabs lg-tabs-mode">' +
      '<span class="lg-tab' + (UI.mode === 'password' ? ' on' : '') + '" data-act="authMode" data-mode="password">🔑 密码登录</span>' +
      '<span class="lg-tab' + (UI.mode === 'code' ? ' on' : '') + '" data-act="authMode" data-mode="code">📱 验证码登录</span>' +
      '</div>';
  }

  function codeField() {
    return '<div class="lg-pwrow"><input class="lg-field lg-code" id="lgCode" placeholder="6 位验证码" maxlength="6" inputmode="numeric" value="' + U.esc(UI.code || '') + '">' +
      '<span class="lg-getcode" data-act="sendCode">' + (UI.cool > 0 ? UI.cool + 's 后重发' : '获取验证码') + '</span></div>';
  }

  function phoneCard(isRegister) {
    var s = '<div class="lg-card">' + tabs(isRegister ? 'register' : 'signin') +
      '<div class="lg-card-hd">' + (isRegister ? '用手机号创建一个账号' : '欢迎回来') + '</div>' +
      '<input class="lg-field" id="lgPhone" name="phone" autocomplete="username" placeholder="11 位手机号" maxlength="11" inputmode="numeric" value="' + U.esc(UI.phone || '') + '">';

    if (isRegister) {
      s += codeField() +
        '<input class="lg-field" id="lgName" placeholder="昵称（选填）" maxlength="12" value="' + U.esc(UI.name || '') + '">';
      /* 验证码通过后，密码直接在注册卡内展开，不再弹独立窗口 */
      if (UI.setPass) {
        s += '<div class="lg-setpass">' +
          '<div class="lg-setpass-hd">手机号已验证，设置登录密码</div>' +
          '<div class="lg-pwrow"><input class="lg-field" id="setPass" type="password" placeholder="登录密码（至少 6 位）" maxlength="40" autocomplete="new-password">' +
          '<span class="lg-eye" data-act="togglePass" title="显示密码" aria-label="显示密码">' + EYE_OFF_SVG + '</span></div>' +
          '<div class="lg-pwrow"><input class="lg-field" id="setPass2" type="password" placeholder="再输一遍密码" maxlength="40" autocomplete="new-password">' +
          '<span class="lg-eye" data-act="togglePass" title="显示密码" aria-label="显示密码">' + EYE_OFF_SVG + '</span></div>' +
          '</div>';
      }
    } else if (UI.mode === 'password') {
      s += modeTabs() +
        '<div class="lg-pwrow"><input class="lg-field" id="lgPass" type="password" placeholder="登录密码" maxlength="40" autocomplete="' + (UI.remember ? 'current-password' : 'new-password') + '" value="' + U.esc(UI.pass || '') + '">' +
        '<span class="lg-eye" data-act="togglePass" title="显示密码" aria-label="显示密码">' + EYE_OFF_SVG + '</span></div>' +
        (UI.pwdErr ? '<div class="lg-pwerr lg-pwerr-row">' + U.esc(UI.pwdErrMsg || '密码输入错误') + '</div>' : '') +
        '<div class="lg-pwrow-foot">' +
        '<label class="lg-check lg-save-account"><input type="checkbox" id="lgSaveAccount"' + (UI.saveAccount ? ' checked' : '') + '>保存账号</label>' +
        '<label class="lg-check lg-remember"><input type="checkbox" id="lgRemember"' + (UI.remember ? ' checked' : '') + '>记住密码</label></div>';
    } else {
      s += modeTabs() + codeField();
    }

    var regDone = isRegister && UI.setPass;
    var enterCls = regDone ? 'lg-enter-stacked'
      : (isRegister ? 'lg-enter-register'
        : (UI.mode === 'password' ? 'lg-enter-withremember' : 'lg-enter-login'));
    s += '<button class="lg-btn main lg-enter ' + enterCls + '" data-act="' + (regDone ? 'finishRegister' : (isRegister ? 'regAccount' : 'signin')) + '">' +
      '<span class="lg-ico">' + ENTER_SVG + '</span><span>' + (regDone ? '完成注册' : (isRegister ? '创建账号' : '进入我的浮生记')) + '</span></button>' +
      '<div class="lg-or"><span>或</span></div>' +
      '<button class="lg-btn admin" data-act="guestLogin"><span class="lg-ico">📖</span><span>先看看示例（周明远的二十八年）</span></button>' +
      '</div>';
    return s;
  }
  function signinCard() { return phoneCard(false); }
  function registerCard() { return phoneCard(true); }
  function forgotCard() { return phoneCard(false); }

  Views.login = function () {
    /* 每次渲染都无条件从持久层读一次账号：换账号登录、退出重进、别处写入、内存残留旧值，
       都以持久层的最新号码为准。持久层为空时才保留内存里的 UI.phone（刚输入还没存的场景）。 */
    var acc = readAccount();
    if (acc) UI.phone = acc;
    /* 登录页可见时，把最新号码同步回地址栏和 hash，确保刷新/重开标签都能带出。 */
    if (acc && UI.saveAccount) { writeToUrl(acc); writeToHash(acc); }
    var tab = UI.tab || 'signin';
    var card = tab === 'register' ? registerCard() : (tab === 'forgot' ? forgotCard() : signinCard());
    /* 未勾选「记住密码」时，浏览器原生密码管理器仍可能自动填充密码框
       （autofill 不触发 input/change，JS 无从同步）。渲染后延迟把这类残留清掉。 */
    if (!UI.remember) setTimeout(clearAutofilledPass, 0);
    return '<div class="login-wrap">' + leftCol() + card + '</div>';
  };
  function clearAutofilledPass() {
    if (UI.remember) return;
    var pe = U.$('#lgPass');
    /* 只清掉“非本会话主动输入”的残留：UI.pass 为空说明用户没输入过，框里的值必是自动填充 */
    if (pe && !UI.pass && pe.value) pe.value = '';
  }

  /* ---------- 动作 ---------- */
  A.lgTab = function (el, ds) { UI.tab = ds.tab; UI.mode = 'password'; UI.code = ''; UI.cool = 0; UI.sentPhone = ''; UI.setPass = false; UI.name = ''; UI.pwdErr = false; UI.pwdErrMsg = ''; global.reRender(); };
  A.authMode = function (el, ds) { UI.mode = ds.mode; UI.code = ''; UI.cool = 0; UI.sentPhone = ''; UI.setPass = false; UI.name = ''; UI.pwdErr = false; UI.pwdErrMsg = ''; global.reRender(); };
  A.lgForgot = function () { UI.tab = 'signin'; global.reRender(); };

  /* 发送短信验证码 */
  A.sendCode = function () {
    if (UI.cool > 0) { U.toast('请等 ' + UI.cool + ' 秒后再获取', 'warn'); return; }
    var ph = val('#lgPhone');
    if (!/^1\d{10}$/.test(ph)) { U.toast('请先填 11 位手机号', 'warn'); return; }
    UI.phone = ph;
    saveAccount(ph);
    global.Auth.sendCode(ph).then(function (r) {
      if (!r.ok) { U.toast(r.msg || '获取失败', 'err'); return; }
      UI.sentPhone = r.phone || ph;
      UI.cool = 60;
      U.toast(r.msg || '验证码已发送', 'ok');
      global.reRender();
      (function tick() {
        var btn = U.$('.lg-getcode');
        if (!btn) return;
        UI.cool--;
        if (UI.cool <= 0) { btn.textContent = '获取验证码'; return; }
        btn.textContent = UI.cool + 's 后重发';
        setTimeout(tick, 1000);
      })();
    });
  };
  A.forgotSend = function () { A.sendCode(); };
  A.forgotReset = function () { A.signin(); };
  A.togglePass = function (el) {
    var box = el.parentNode, i = box.querySelector('input');
    if (!i) return;
    var toText = i.type === 'password';
    i.type = toText ? 'text' : 'password';
    /* 图标语义=当前状态：显示明文时睁眼，隐藏（圆点）时划线眼 */
    el.innerHTML = toText ? EYE_SVG : EYE_OFF_SVG;
    var label = toText ? '隐藏密码' : '显示密码';
    el.setAttribute('title', label);
    el.setAttribute('aria-label', label);
  };
  A.contactAdmin = function () { U.toast('请联系系统管理员（默认账号 admin）重置密码', 'warn'); };
  A.passStrength = function () {
    var p = pw('#lgPass') || pw('#rgPass'), s = global.Auth.strength(p);
    var bar = U.$('#rgMeter'), txt = U.$('#rgMeterTxt');
    if (bar) { bar.style.width = (p ? [25, 45, 70, 100][s.lv] : 0) + '%'; bar.className = 'lv' + s.lv; }
    if (txt) txt.textContent = p ? ('强度：' + s.text) : '';
  };

  function afterCloudLogin(r, isNew, nickGiven) {
    if (!r.ok) { U.toast(r.msg, 'err'); return; }
    /* 登录成功：始终记住这个手机号（与是否勾选「记住密码」无关） */
    var loggedPhone = val('#lgPhone') || UI.phone ||
      ((r.user && (r.user.phone || r.user.username)) || '');
    if (/^1\d{10}$/.test(loggedPhone)) saveAccount(loggedPhone);
    var nick = nickGiven != null ? nickGiven : val('#lgName');
    if (nick) global.Auth.updateProfile({ name: nick });
    U.toast((isNew ? '账号已开通，欢迎，' : '欢迎回来，') + (nick || r.user.name), 'ok');
    /* 会话已建立就先放行进入应用，数据拉取在后台进行；
       即使云端读取卡住/超时，也不能把用户留在登录页。 */
    var entered = false;
    function enter() {
      if (entered) return;
      entered = true;
      /* 若是从协作邀请页跳来登录的，登录后回到那个邀请页 */
      var backJoin = '';
      try { backJoin = localStorage.getItem('fs_join_after_login') || ''; localStorage.removeItem('fs_join_after_login'); } catch (e) {}
      global.go(backJoin ? ('#/join/' + encodeURIComponent(backJoin)) : '#/overview');
    }
    function seedIfNeeded() {
      if (!isNew) return;
      var cur = global.Store.db();
      /* 只有空账号才写初始数据，避免误把已有记录覆盖掉 */
      if (!((cur.deeds || []).length || (cur.categories || []).length || (cur.profiles || []).length > 1)) {
        var db = global.SeedData.blank(nick || r.user.name);
        delete db.posts;
        global.Store.setLocal(db);
      }
    }
    var p = null;
    try { p = global.Store.fetchData(); } catch (e) {}
    if (p && typeof p.then === 'function') {
      p.then(function () { seedIfNeeded(); enter(); }).catch(function () { enter(); });
    } else {
      seedIfNeeded();
      enter();
    }
    setTimeout(enter, 2500);
  }
  A.signin = function () {
    var ph = val('#lgPhone');
    if (!/^1\d{10}$/.test(ph)) { U.toast('请填 11 位手机号', 'warn'); return; }
    /* 只要点过进入，就先记住号码；密码错、验证码错也不能把账号一起丢掉 */
    saveAccount(ph);
    if (UI.mode === 'password') {
      var p = pw('#lgPass');
      if (!p) { U.toast('请输入登录密码', 'warn'); return; }
      var remember = UI.remember;
      U.toast('正在登录…');
      global.Auth.loginWithPassword(ph, p).then(function (r) {
        if (r.ok) {
          if (remember) saveRemember(ph, p); else { clearRemember(); UI.pass = ''; }
          afterCloudLogin(r, false);
          return;
        }
        /* 密码登不上：仅在密码框下方显示红字，不弹窗、不打断输入 */
        showPwdErr('密码输入错误');
      });
      return;
    }
    var code = val('#lgCode');
    if (!/^\d{6}$/.test(code)) { U.toast('请填 6 位验证码', 'warn'); return; }
    U.toast('正在登录…');
    global.Auth.login(ph, code).then(function (r) { afterCloudLogin(r, false); });
  };

  A.regAccount = function () {
    var ph = val('#lgPhone'), code = val('#lgCode'), nick = val('#lgName');
    if (!/^1\d{10}$/.test(ph)) { U.toast('请填 11 位手机号', 'warn'); return; }
    if (!/^\d{6}$/.test(code)) { U.toast('请填 6 位验证码', 'warn'); return; }
    /* 验证码通过后：密码直接在注册卡内展开，不弹独立窗口 */
    UI.phone = ph;
    UI.code = code;
    UI.name = nick;
    saveAccount(ph);
    UI.setPass = true;
    global.reRender();
    var first = U.$('#setPass');
    if (first) first.focus();
  };
  A.finishRegister = function () {
    var ph = val('#lgPhone'), code = val('#lgCode'), nick = val('#lgName');
    var p1 = pw('#setPass'), p2 = pw('#setPass2');
    if (!/^1\d{10}$/.test(ph)) { U.toast('请填 11 位手机号', 'warn'); return; }
    if (!/^\d{6}$/.test(code)) { U.toast('请填 6 位验证码', 'warn'); return; }
    if (p1.length < 6) { U.toast('请设置至少 6 位登录密码', 'err'); return; }
    if (p1 !== p2) { U.toast('两次输入的密码不一致', 'err'); return; }
    saveAccount(ph);
    U.toast('正在开通账号…');
    global.Auth.register({ phone: ph, code: code, password: p1, name: nick })
      .then(function (r) {
        if (r.ok) {
          UI.setPass = false;
          if (r.warn) U.toast(r.warn, 'warn');
          afterCloudLogin(r, true, nick);
          return;
        }
        /* 验证码失效/未先获取：退回注册页重新走验证码，别卡在密码步骤 */
        if (/验证码/.test(r.msg || '')) {
          UI.setPass = false; UI.code = ''; UI.sentPhone = ''; UI.cool = 0;
          global.reRender();
        }
        afterCloudLogin(r, true, nick);
      });
  };

  A.guestLogin = function () {
    global.Auth.guestLogin();
    global.Store.fetchData().then(function () {
      U.toast('已进入示例，可随意翻看；注册账号才有自己的空间', 'ok');
      global.go('#/overview');
    });
  };

  A.guestToLogin = function () {
    global.Auth.logout();
    UI.tab = 'signin'; UI.mode = 'password';
    location.hash = '#/login';
    var acc = readAccount();
    if (acc) saveAccount(acc);
    global.reRender();
  };

  /* ---------- 账号维护 ---------- */
  /* 注意：不可用 editProfile 这个名字——它会覆盖 views-life.js 里「身份改名」的 A.editProfile，
     导致主题页身份栏点「改名」变成改账号昵称。这里改用 editAccount。 */
  A.editAccount = function () {
    var u = global.Auth.current();
    if (!u || u.id === 'guest') { U.toast('游客不能改资料，先注册一个账号', 'warn'); return; }
    U.modal({
      title: '修改资料', narrow: true,
      body: '<div class="field"><label>昵称</label><input id="pfName" value="' + U.esc(u.name) + '" maxlength="12"></div>' +
        '<div class="field mt8"><label>登录手机号</label><input value="' + U.esc(u.phone || u.username || '') + '" disabled></div>' +
        '<div class="field mt8"><label>头像（emoji 或图片地址，可留空）</label><input id="pfAva" value="' + U.esc(u.avatar || '') + '"></div>',
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        {
          text: '保存', cls: 'btn-primary', onClick: function (m) {
            global.Auth.updateProfile({
              name: (U.$('#pfName', m) || {}).value,
              avatar: (U.$('#pfAva', m) || {}).value
            }).then(afterProfile);
          }
        }
      ]
    });
  };
  function afterProfile(r) {
    if (!r || !r.ok) { U.toast((r && r.msg) || '保存失败', 'err'); return; }
    U.toast('已保存', 'ok'); U.closeModal(); global.reRender();
  }

  /* 侧栏头像：点击弹出编辑窗，上传图片裁成圆形 / 选 emoji / 恢复默认 */
  A.editMyAvatar = function () {
    var u = global.Auth.current() || { name: '我', avatar: '' };
    var isImg = U.isImgAvatar(u.avatar);
    var emojis = ['🌳', '📖', '✍️', '🌾', '☀️', '🌙', '🍀', '⚡', '🔧', '📚', '❤️', '🏅'];
    var curEmoji = (!isImg && u.avatar) ? u.avatar : '';
    var body = '<div class="ava-pick">' +
      '<span class="ava-pick-prev" id="myAvaPrev">' + U.avatarOf(u, 'lg') + '</span>' +
      '<div class="ava-pick-btns">' +
        '<label class="btn btn-sm" for="myAvaFile">📷 上传图片</label>' +
        '<input type="file" id="myAvaFile" accept="image/*" data-change="myAvaFile" style="display:none">' +
        '<button type="button" class="btn btn-sm btn-ghost" data-act="myAvaReset">恢复默认</button>' +
        '<span class="small muted">图片自动裁成圆形；也可直接点下面的小图标</span>' +
      '</div>' +
      '</div>' +
      '<div class="field mt10"><label>或选一个小图标</label><div class="ava-emoji-grid" id="myAvaEmojis">' +
      emojis.map(function (e) {
        return '<span class="ava-emoji' + (curEmoji === e ? ' on' : '') + '" data-act="myAvaEmoji" data-emoji="' + e + '">' + e + '</span>';
      }).join('') + '</div></div>' +
      '<input type="hidden" id="myAvaVal" value="' + U.esc(u.avatar || '') + '">';
    U.modal({
      title: '修改头像', narrow: true, body: body,
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        {
          text: '保存', cls: 'btn-primary', onClick: function () {
            var v = (U.$('#myAvaVal') || {}).value || '';
            global.Auth.setAvatar(v).then(function () {
              U.toast('头像已更新', 'ok'); U.closeModal(); global.reRender();
            });
          }
        }
      ]
    });
  };
  /* 上传图片：canvas 居中裁方 → 256px jpeg dataURL */
  A.myAvaFile = function (el) {
    var f = el.files && el.files[0];
    if (!f) return;
    if (!/^image\//.test(f.type)) { U.toast('请选择图片文件', 'warn'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var size = 256, url;
        try {
          var cv = document.createElement('canvas');
          cv.width = size; cv.height = size;
          var ctx = cv.getContext('2d');
          var side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
          ctx.drawImage(img, ((img.naturalWidth || img.width) - side) / 2, ((img.naturalHeight || img.height) - side) / 2, side, side, 0, 0, size, size);
          url = cv.toDataURL('image/jpeg', 0.86);
        } catch (err) { url = String(reader.result); }
        if (String(url).length > 1600000) { U.toast('图片过大，请换一张小图', 'err'); return; }
        var hid = U.$('#myAvaVal'); if (hid) hid.value = url;
        var prev = U.$('#myAvaPrev');
        if (prev) prev.innerHTML = '<span class="avatar lg" style="border-radius:50%;background-image:url(' + url + ');background-size:cover;background-position:center"></span>';
        U.toast('头像已选好，点保存后生效', 'ok');
      };
      img.onerror = function () { U.toast('图片读取失败，请换一张', 'err'); };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(f);
  };
  A.myAvaEmoji = function (el, ds) {
    var hid = U.$('#myAvaVal'); if (hid) hid.value = ds.emoji || '';
    var prev = U.$('#myAvaPrev');
    if (prev) prev.innerHTML = '<span class="avatar lg">' + U.esc(ds.emoji || '') + '</span>';
    var wrap = U.$('#myAvaEmojis');
    if (wrap) Array.prototype.forEach.call(wrap.children, function (c) { c.classList.toggle('on', c === el); });
  };
  A.myAvaReset = function () {
    var hid = U.$('#myAvaVal'); if (hid) hid.value = '';
    var prev = U.$('#myAvaPrev');
    if (prev) prev.innerHTML = '<span class="avatar lg">默认</span>';
    var wrap = U.$('#myAvaEmojis');
    if (wrap) Array.prototype.forEach.call(wrap.children, function (c) { c.classList.remove('on'); });
  };

  A.changePass = function () {
    var u = global.Auth.current();
    if (!u || u.id === 'guest') { U.toast('游客没有密码', 'warn'); return; }
    var phone = u.phone || u.username || '';
    var byCode = false;
    function body() {
      return byCode
        ? '<div class="hint mb8">收短信验证码重设，无需原密码；适合忘记密码或账号还没设过密码。</div>' +
          '<div class="field"><label>验证码</label><div style="display:flex;gap:8px">' +
          '<input id="cpCode" style="flex:1" placeholder="6 位验证码" maxlength="6">' +
          '<button type="button" class="btn btn-sm" data-act="cpSendCode">获取验证码</button></div></div>' +
          '<div class="field mt8"><label>新密码</label><input id="cpNew" type="password" placeholder="至少 6 位"></div>' +
          '<div class="field mt8"><label>再输一遍</label><input id="cpNew2" type="password"></div>'
        : '<div class="field"><label>原密码</label><input id="cpOld" type="password"></div>' +
          '<div class="field mt8"><label>新密码</label><input id="cpNew" type="password" placeholder="至少 6 位"></div>' +
          '<div class="field mt8"><label>再输一遍</label><input id="cpNew2" type="password"></div>' +
          '<div class="hint mt8" style="cursor:pointer;color:var(--primary)" data-act="cpToggle">忘记原密码 / 还没设过密码？用验证码重设</div>';
    }
    function openModal() {
      U.modal({
        title: byCode ? '用验证码重设密码' : '修改密码', narrow: true,
        body: body(),
        buttons: [
          { text: '取消', cls: 'btn-ghost' },
          {
            text: byCode ? '重设密码' : '修改', cls: 'btn-primary', onClick: function (m) {
              var n = (U.$('#cpNew', m) || {}).value || '';
              var n2 = (U.$('#cpNew2', m) || {}).value || '';
              if (n.length < 6) { U.toast('新密码至少 6 位', 'err'); return false; }
              if (n !== n2) { U.toast('两次输入不一致', 'err'); return false; }
              if (byCode) {
                var code = (U.$('#cpCode', m) || {}).value || '';
                global.Auth.resetPassWithCode(phone, code, n).then(function (r) {
                  if (r.ok) { U.toast('密码已重设，以后可用手机号+密码登录', 'ok'); U.closeModal(); }
                  else U.toast(r.msg, 'err');
                });
                return false;
              }
              var o = (U.$('#cpOld', m) || {}).value || '';
              global.Auth.changePass(o, n).then(function (r) {
                if (!r.ok && /原密码|旧密码|检查/.test(r.msg || '')) {
                  U.toast('原密码不对？可改用验证码重设', 'warn');
                }
                afterPass(r);
              });
              return false;
            }
          }
        ]
      });
    }
    A.cpSendCode = function () {
      global.Auth.sendCode(phone).then(function (r) {
        U.toast(r.ok ? '验证码已发送' : (r.msg || '发送失败'), r.ok ? 'ok' : 'err');
      });
    };
    A.cpToggle = function () { byCode = true; openModal(); };
    openModal();
  };
  function afterPass(r) {
    if (!r || !r.ok) { U.toast((r && r.msg) || '修改失败', 'err'); return; }
    U.toast('密码已更新', 'ok'); U.closeModal();
  }

  A.deleteAccount = function () {
    var u = global.Auth.current();
    if (!u || u.id === 'guest') { U.toast('游客账号不能注销', 'warn'); return; }
    U.modal({
      title: '注销账号', narrow: true,
      body: '<div class="small" style="line-height:1.9">注销会<b>永久删除这个账号及其全部记录</b>（事迹、人物、照片、分享），无法恢复。</div>' +
        '<div class="hint mt8">想留底的话，先去「我的数据」导出一份备份。</div>' +
        '<div class="field mt8"><label>输入密码确认</label><input id="dlPass" type="password"></div>',
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        {
          text: '确认注销', cls: 'btn-danger', onClick: function (m) {
            global.Auth.deleteAccount((U.$('#dlPass', m) || {}).value || '').then(afterDelete);
          }
        }
      ]
    });
  };
  function afterDelete(r) {
    if (!r || !r.ok) { U.toast((r && r.msg) || '注销失败', 'err'); return; }
    U.toast('账号已注销', 'ok');
    U.closeModal();
    location.hash = '#/login';
    global.reRender();
  }

  A.logout = function () {
    U.confirm('退出后仍可随时回来继续写，确定退出？', function () {
      global.Auth.logout();
      UI.tab = 'signin'; UI.mode = 'password';
      location.hash = '#/login';
      var acc = readAccount();
      if (acc) saveAccount(acc);
      U.toast('已退出', 'ok');
      global.reRender();
    }, '退出');
  };
})(window);
