/* 路由、导航、全局事件委托 */
(function (global) {
  'use strict';

  var Views = global.Views || (global.Views = {});

  var NAV = [
    { id: 'overview', name: '概览', icon: '◈', title: '概览', desc: '从主题、人物、时间，一眼看清这一生' },
    { id: 'themes', name: '主题', icon: U.ico('book'), title: '主题', desc: '人生主题的维护与管理' },
    { id: 'timeline', name: '时间树', icon: '🌳', title: '时间树', desc: '勾选主题，按时间顺序排列，导出成册' },
    { id: 'smart', name: '整理', icon: '✨', title: '整理', desc: '一股脑的文字 / 图片 / 视频，自动拆成事迹并归类' },
    { id: 'people', name: '人物', icon: '◉', title: '人物', desc: '每个重要的人，一条自己的时间线' },
    { id: 'square', name: '世界', icon: '🌍', title: '世界', desc: '把自己的故事分享出去，也看看别人的分享' },
    { id: 'groups', name: '群组', icon: '💬', title: '协作群组', desc: '和协作者在群里聊天沟通' },
    { id: 'trash', name: '回收站', icon: '🗑️', title: '回收站', desc: '删除的内容在这里，可随时还原' },
    { id: 'settings', name: '设置', icon: U.ico('gear'), title: '设置', desc: '账号、备份与数据' },
    { id: 'admin', name: '管理端', icon: '🛡️', title: '管理端', desc: '用户管理、内容审核、运营统计', adminOnly: true },
    { id: 'topic', name: '故事集', icon: '', title: '故事集', desc: '', hidden: true }
  ];

  var state = { route: '', params: {}, filters: {}, ui: {} };
  global.AppState = state;

  /* 整屏铺开的页面：内容以卡片墙/网格为主，不需要限制行宽 */
  var WIDE_ROUTES = { themes: 1 };

  /* 记住上次渲染的路由：同页重渲染（点赞、评论、异步补数据）时不再把页面拉回顶部，
     否则用户滚到一半会被强行顶回去，看起来像"卡住不能滚" */
  var lastRenderKey = '';

  function navList() { return NAV; }

  function renderNav() {
    var count = Store.db().deeds.length;
    var html = '';
    navList().forEach(function (n) {
      if (n.hidden) return;
      if (n.adminOnly && !global.Auth.isAdmin()) return;
      var badge = '';
      html += '<div class="nav-item' + (state.route === n.id ? ' active' : '') + '" data-act="nav" data-id="' + n.id + '">' +
        '<span class="nav-ico">' + n.icon + '</span><span>' + U.esc(n.name) + '</span>' + badge + '</div>';
    });
    U.$('#nav').innerHTML = html;

    var u = U.myAvatar();
    U.$('#userChip').innerHTML =
      '<div class="uc-main">' +
        '<span class="uc-ava" data-act="editMyAvatar" title="点击修改头像">' + U.avatarOf(u, 'lg') +
          '<span class="uc-ava-edit">✎</span>' +
        '</span>' +
        '<div class="uc-info"><div class="nm">' + U.esc(u.name) + '</div></div>' +
        '<button class="btn btn-sm btn-ghost uc-logout" data-act="logout">退出登录</button>' +
      '</div>';

    /* 个人版本无角色概念：账号所有者拥有自己数据的全部操作权，角色切换器不启用 */
    var sel = U.$('#roleSelect');
    sel.style.display = 'none';

    /* 身份切换：一个身份一套主题，切过去就是另一套并行的记录体系 */
    var ps = U.$('#profileSelect');
    if (ps) {
      var curP = Store.currentProfile();
      ps.innerHTML = Store.profiles().map(function (p) {
        return '<option value="' + p.id + '"' + (p.id === curP.id ? ' selected' : '') + '>' +
          U.esc(p.name) + (p.org ? ' · ' + U.esc(p.org) : '') + '</option>';
      }).join('') + '<option value="__new__">＋ 新建身份…</option>';
      ps.title = '当前身份：' + curP.name + '（每个身份有独立的一套主题）';
    }
  }

  function render() {
    Store.load();

    /* 未登录且非游客：渲染登录页 */
    if (!global.Auth.isLoggedIn() && !global.Auth.isGuest()) {
      document.body.classList.add('guest');
      var ar = U.$('#authRoot');
      try {
        ar.innerHTML = Views.login();
        if (Views.login.mount) Views.login.mount(ar);
      } catch (e) {
        ar.innerHTML = '<div class="login-wrap">登录页渲染出错：' + U.esc(e.message) + '</div>';
        if (global.console) console.error(e);
      }
      state.route = 'login';
      return;
    }
    document.body.classList.remove('guest');

    var hash = location.hash.replace(/^#\/?/, '');
    var parts = hash.split('/');
    var route = parts[0] || 'overview';
    var arg = parts[1] ? decodeURIComponent(parts[1]) : '';
    var arg2 = parts[2] ? decodeURIComponent(parts[2]) : '';
    if (route === 'login') { route = 'overview'; arg = ''; arg2 = ''; }
    if (route === 'admin' && !global.Auth.isAdmin()) { route = 'overview'; arg = ''; }

    /* 全局检索框：时间树内有自己的搜索，顶栏保留对标题/正文的检索 */
    var sb = U.$('.search-box');
    if (sb) sb.style.display = 'none';

    state.route = route;
    state.arg = arg;

    var nav = U.pick(navList(), function (n) { return n.id === route; });
    var fallbackTitle = { topic: '故事集', theme: '主题', post: '分享详情', login: '登录', join: '协作邀请', collab: '协作中', deed: '写一件事', groups: '协作群组' };
    /* 模块标题旁不再放简介：标题独立呈现，页面内自己说话 */
    U.$('#pageTitle').textContent = nav ? nav.title : (fallbackTitle[route] || '时间树');

    var view = U.$('#view');
    /* 卡片墙类页面（主题）按整屏铺开，读文类页面仍保留 1280 的行宽上限 */
    if (view.classList) view.classList.toggle('wide', !!WIDE_ROUTES[route]);
    var fn = Views[route] || Views.overview;
    try {
      view.innerHTML = fn(arg, arg2);
    } catch (e) {
      view.innerHTML = '<div class="card"><div class="empty">页面渲染出错：' + U.esc(e.message) + '</div></div>';
      if (global.console) console.error(e);
    }
    if (typeof fn.mount === 'function') {
      try { fn.mount(view, arg, arg2); } catch (e) { if (global.console) console.error(e); }
    }
    renderNav();
    var renderKey = route + '/' + arg + '/' + arg2;
    if (renderKey !== lastRenderKey) {
      lastRenderKey = renderKey;
      view.scrollTop = 0;
      if (window.scrollTo) window.scrollTo(0, 0);
    }
  }

  function go(hash) {
    if (location.hash === hash) { render(); return; }
    location.hash = hash;
    render();
  }
  global.go = go;

  /* ---------- 全局委托 ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]');
    if (!t) return;
    var name = t.getAttribute('data-act');
    var fn = U.Actions[name];
    if (!fn) return;
    e.preventDefault();
    fn(t, t.dataset, e);
  });

  document.addEventListener('change', function (e) {
    var t = e.target.closest('[data-change]');
    if (!t) return;
    var fn = U.Actions[t.getAttribute('data-change')];
    if (fn) fn(t, t.dataset, e);
  });

  document.addEventListener('input', function (e) {
    var t = e.target.closest('[data-input]');
    if (!t) return;
    var fn = U.Actions[t.getAttribute('data-input')];
    if (fn) fn(t, t.dataset, e);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') U.closeModal();
  });

  U.Actions.nav = function (el, ds) { go('#/' + ds.id); };

  U.Actions.search = function () {
    var q = U.trim(U.$('#globalSearch').value);
    if (!q) { U.toast('请输入检索关键词', 'warn'); return; }
    go('#/search/' + encodeURIComponent(q));
  };
  U.$('#searchBtn').addEventListener('click', function () { U.Actions.search(); });
  U.$('#globalSearch').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') U.Actions.search();
  });
  U.$('#roleSelect').addEventListener('change', function (e) {
    Store.setRole(e.target.value);
    var u = Store.currentUser();
    U.toast('已切换为「' + U.pick(Store.ROLES, function (r) { return r.id === u.role; }).name + '」视角', 'ok');
    Store.log('切换角色', u.name, '按角色验证权限');
    render();
  });

  U.$('#profileSelect').addEventListener('change', function (e) {
    var v = e.target.value;
    if (v === '__new__') {
      e.target.value = Store.currentProfileId();
      if (U.Actions.newProfile) U.Actions.newProfile();
      return;
    }
    if (Store.setProfile(v)) {
      var p = Store.currentProfile();
      U.toast('已切换到「' + p.name + '」', 'ok');
      render();
    }
  });

  window.addEventListener('hashchange', render);

  /* ---------- 侧边栏收起 / 展开 ---------- */
  var NAV_KEY = 'fs_nav_collapsed';
  function navIsCollapsed() { return document.body.classList.contains('nav-collapsed'); }
  function applyNav(collapsed, persist) {
    document.body.classList.toggle('nav-collapsed', !!collapsed);
    var b = U.$('#navToggle');
    if (b) {
      b.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      b.setAttribute('aria-label', (collapsed ? '展开' : '收起') + '侧边栏');
      b.title = (collapsed ? '展开' : '收起') + '侧边栏（Ctrl+B）';
    }
    if (persist) {
      try { localStorage.setItem(NAV_KEY, collapsed ? '1' : '0'); } catch (e) { }
    }
  }
  (function initNav() {
    var saved = null;
    try { saved = localStorage.getItem(NAV_KEY); } catch (e) { }
    /* 没存过就按屏幕宽度决定：窄屏默认收起 */
    applyNav(saved === null ? (window.innerWidth <= 900) : saved === '1', false);
    var btn = U.$('#navToggle');
    if (btn) {
      btn.addEventListener('click', function () { applyNav(!navIsCollapsed(), true); });
    }
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'B')) {
        e.preventDefault();
        applyNav(!navIsCollapsed(), true);
      }
    });
  })();

  /* 启动：先恢复登录态，再从服务器/本地把数据拉进内存缓存，最后渲染。
     关键：刷新后必须 fetchData，否则 DB 停留在示例数据，任何写操作都会用它覆盖云端真实数据。 */
  Store.load();
  global.Auth.init().then(function () {
    return Store.fetchData();
  }).then(function () {
    render();
  }).catch(function () { render(); });

  global.reRender = render;
})(window);
