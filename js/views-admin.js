/* 管理端：统计看板 / 用户管理 / 内容审核 —— 仅 role=admin 可进入 */
(function (global) {
  'use strict';
  var Views = global.Views || (global.Views = {});
  var A = U.Actions;

  function adminState() {
    return global.AppState.ui.admin || (global.AppState.ui.admin = { tab: 'overview', postStatus: '', postPage: 1 });
  }
  function api(method, path, body) { return global.Auth.api(method, path, body, true); }

  /* ---------- 渲染骨架 ---------- */
  Views.admin = function () {
    if (!global.Auth.isAdmin()) return '<div class="card"><div class="empty">需要管理员权限</div></div>';
    var f = adminState();
    return '<div class="admin-wrap">' +
      '<div class="admin-tabs">' +
      '<span class="admin-tab' + (f.tab === 'overview' ? ' on' : '') + '" data-act="adminTab" data-id="overview">运营概览</span>' +
      '<span class="admin-tab' + (f.tab === 'users' ? ' on' : '') + '" data-act="adminTab" data-id="users">用户管理</span>' +
      '<span class="admin-tab' + (f.tab === 'posts' ? ' on' : '') + '" data-act="adminTab" data-id="posts">内容审核</span>' +
      '</div>' +
      '<div id="adminBody" class="admin-body"><div class="empty">加载中…</div></div>' +
      '</div>';
  };
  Views.admin.mount = function () { renderBody(); };

  function renderBody() {
    var f = adminState();
    var box = U.$('#adminBody');
    if (!box) return;
    if (f.tab === 'overview') return loadStats(box);
    if (f.tab === 'users') return loadUsers(box);
    return loadPosts(box);
  }

  /* ---------- 概览 ---------- */
  function loadStats(box) {
    box.innerHTML = '<div class="empty">加载中…</div>';
    api('GET', '/api/admin/stats').then(function (res) {
      if (!res.body.ok) { box.innerHTML = '<div class="empty">加载失败</div>'; return; }
      var s = res.body.stats;
      var cards = [
        { k: '注册用户', v: s.users, c: 'b' }, { k: '管理员', v: s.admins, c: 'p' },
        { k: '已停用', v: s.disabled, c: 'w' }, { k: '事迹总数', v: s.deeds, c: 'g' },
        { k: '分享帖', v: s.posts, c: 'b' }, { k: '已下架', v: s.removedPosts, c: 'r' },
        { k: '互动（赞）', v: s.likes, c: 'p' }
      ];
      box.innerHTML = '<div class="admin-cards">' + cards.map(function (c) {
        return '<div class="admin-card c-' + c.c + '"><div class="ac-v">' + c.v + '</div><div class="ac-k">' + c.k + '</div></div>';
      }).join('') + '</div>' +
      '<div class="note-strip mt16">数据为全站聚合：每位用户的事迹、帖子都汇总于此；停用 / 删除用户请在「用户管理」操作。</div>';
    });
  }

  /* ---------- 用户管理 ---------- */
  function loadUsers(box) {
    var st = adminState();
    st.uq = st.uq || '';
    box.innerHTML = '<div class="admin-toolbar">' +
      '<input id="auQ" class="admin-search" placeholder="" value="' + U.esc(st.uq) + '" data-input="adminUserSearch">' +
      (st.uq ? '<button class="btn btn-sm btn-ghost" data-act="adminUserClear">清空</button>' : '') +
      '<span class="spacer"></span>' +
      '<button class="btn btn-sm btn-ghost" data-act="adminUserReload">刷新</button></div>' +
      '<div class="admin-users-box"><div class="empty">加载中…</div></div>';
    var listBox = U.$('.admin-users-box', box);
    api('GET', '/api/admin/users' + (st.uq ? '?q=' + encodeURIComponent(st.uq) : '')).then(function (res) {
      if (!res.body.ok) { listBox.innerHTML = '<div class="empty">加载失败</div>'; return; }
      var list = res.body.users;
      if (!list.length) {
        listBox.innerHTML = '<div class="empty">' + (st.uq ? '没有匹配的用户' : '还没有注册用户') + '</div>';
        return;
      }
      var act = list.filter(function (x) { return x.status === 'active'; }).length;
      listBox.innerHTML = '<div class="hint mb10">共 ' + list.length + ' 位用户（正常 ' + act + ' · 停用 ' + (list.length - act) + '）。' +
        '停用后无法登录；重置密码会生成一次性临时密码；删除会连同其全部数据清空。</div>' +
        '<div class="admin-users">' + list.map(userRow).join('') + '</div>';
    });
  }
  function roleBadge(r) { return r === 'admin' ? '<span class="tag tag-admin">管理员</span>' : '<span class="tag">用户</span>'; }
  function statusBadge(st) { return st === 'active' ? '<span class="tag tag-ok">正常</span>' : '<span class="tag tag-off">已停用</span>'; }
  function userRow(u) {
    var meId = (global.Auth.current() || {}).id;
    var isMe = meId === u.id;
    var meta = ['注册 ' + U.fmtDate(u.createdAt)];
    if (u.lastLoginAt) meta.push('最近登录 ' + U.fmtDate(u.lastLoginAt));
    meta.push('事迹 ' + u.deedCount);
    meta.push('帖 ' + u.postCount);
    return '<div class="admin-user-row">' +
      U.avatarOf({ name: u.name, avatar: u.avatar }, 'sm') +
      '<div class="au-main"><div class="au-top"><b>' + U.esc(u.name) + '</b>' + roleBadge(u.role) + statusBadge(u.status) +
      '<span class="muted small">@' + U.esc(u.username) + '</span>' +
      (isMe ? '<span class="tag">当前账号</span>' : '') + '</div>' +
      '<div class="muted small">' + meta.join(' · ') + '</div>' +
      '<div class="muted small">' + (u.phone ? '📱 ' + u.phone : '未绑定手机号（不能用手机登录 / 找回密码）') + '</div></div>' +
      '<div class="au-ops">' +
      (u.status === 'active'
        ? '<button class="btn btn-sm btn-ghost" data-act="adminDisable" data-id="' + u.id + '">停用</button>'
        : '<button class="btn btn-sm" data-act="adminEnable" data-id="' + u.id + '">启用</button>') +
      '<button class="btn btn-sm btn-ghost" data-act="adminBindPhone" data-id="' + u.id + '"' +
        ' data-name="' + U.esc(u.name) + '" data-phone="' + U.esc(u.phone || '') + '">' +
        (u.hasPhone ? '换手机' : '绑手机') + '</button>' +
      '<button class="btn btn-sm btn-ghost" data-act="adminResetPass" data-id="' + u.id + '" data-name="' + U.esc(u.name) + '">重置密码</button>' +
      (isMe ? '' : '<button class="btn btn-sm btn-ghost" data-act="adminToggleRole" data-id="' + u.id + '"' +
        ' data-name="' + U.esc(u.name) + '" data-role="' + u.role + '">' +
        (u.role === 'admin' ? '降为普通' : '设为管理员') + '</button>') +
      (u.role === 'admin' ? '' : '<button class="btn btn-sm btn-danger" data-act="adminDelUser" data-id="' + u.id + '">删除</button>') +
      '</div></div>';
  }

  /* ---------- 内容审核 ---------- */
  function loadPosts(box) {
    var f = adminState();
    box.innerHTML = '<div class="empty">加载中…</div>';
    var q = '?page=' + f.postPage + (f.postStatus ? '&status=' + f.postStatus : '');
    api('GET', '/api/admin/posts' + q).then(function (res) {
      if (!res.body.ok) { box.innerHTML = '<div class="empty">加载失败</div>'; return; }
      var list = res.body.posts, total = res.body.total;
      var seg = '<div class="seg mb12"><span class="seg-i' + (!f.postStatus ? ' on' : '') + '" data-act="adminPostFilter" data-id="">全部</span>' +
        '<span class="seg-i' + (f.postStatus === 'published' ? ' on' : '') + '" data-act="adminPostFilter" data-id="published">已发布</span>' +
        '<span class="seg-i' + (f.postStatus === 'removed' ? ' on' : '') + '" data-act="adminPostFilter" data-id="removed">已下架</span></div>';
      if (!list.length) { box.innerHTML = seg + '<div class="empty">没有符合条件的分享</div>'; return; }
      box.innerHTML = seg + '<div class="admin-posts">' + list.map(postRow).join('') + '</div>' +
        '<div class="muted small mt10">共 ' + total + ' 条</div>';
    });
  }
  function postRow(p) {
    var st = p.status === 'removed' ? '<span class="tag tag-off">已下架</span>' : '<span class="tag tag-ok">已发布</span>';
    return '<div class="admin-post-row">' +
      '<div class="ap-main"><div class="ap-top"><b>' + U.esc(p.title || '（无标题）') + '</b>' + st +
      '<span class="muted small">' + U.esc(p.ownerName) + '</span></div>' +
      '<div class="muted small">' + U.fmtDate(p.createdAt) + ' · ❤️ ' + (p.likes || 0) + ' · 💬 ' + ((p.comments || []).length) + '</div>' +
      (p.content ? '<div class="ap-sum">' + U.esc(U.summary(p.content, 70)) + '</div>' : '') + '</div>' +
      '<div class="ap-ops">' +
      (p.status === 'removed'
        ? '<button class="btn btn-sm" data-act="adminRestore" data-id="' + p.id + '">恢复</button>'
        : '<button class="btn btn-sm btn-ghost" data-act="adminRemove" data-id="' + p.id + '">下架</button>') +
      '<button class="btn btn-sm btn-danger" data-act="adminDelPost" data-id="' + p.id + '">删除</button>' +
      '</div></div>';
  }

  /* ---------- 动作 ---------- */
  A.adminTab = function (el, ds) { var f = adminState(); f.tab = ds.id; renderBody(); highlightTab(); };
  function highlightTab() {
    var f = adminState();
    U.$$('.admin-tab').forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-id') === f.tab); });
  }
  A.adminPostFilter = function (el, ds) { var f = adminState(); f.postStatus = ds.id; f.postPage = 1; loadPosts(U.$('#adminBody')); highlightFilter(); };
  function highlightFilter() {
    var f = adminState();
    U.$$('.seg-i').forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-id') === (f.postStatus || '')); });
  }
  A.adminDisable = function (el, ds) {
    api('POST', '/api/admin/users/' + ds.id + '/disable', { status: 'disabled' }).then(function (r) {
      if (!r.body.ok) { U.toast(r.body.msg || '操作失败', 'err'); return; }
      U.toast('已停用该用户', 'ok'); loadUsers(U.$('#adminBody'));
    });
  };
  A.adminEnable = function (el, ds) {
    api('POST', '/api/admin/users/' + ds.id + '/disable', { status: 'active' }).then(function (r) {
      if (!r.body.ok) { U.toast(r.body.msg || '操作失败', 'err'); return; }
      U.toast('已启用该用户', 'ok'); loadUsers(U.$('#adminBody'));
    });
  };
  /* 用户搜索：输入即筛，重绘后把焦点还回输入框 */
  A.adminUserSearch = function (el) {
    adminState().uq = el.value;
    loadUsers(U.$('#adminBody'));
    var i = U.$('#auQ');
    if (i) { i.focus(); try { i.setSelectionRange(i.value.length, i.value.length); } catch (e) { } }
  };
  A.adminUserClear = function () { adminState().uq = ''; loadUsers(U.$('#adminBody')); };
  A.adminUserReload = function () { loadUsers(U.$('#adminBody')); };
  /* 管理员重置某个用户的密码：生成临时密码并弹窗告知 */
  A.adminResetPass = function (el, ds) {
    var nm = ds.name || '该用户';
    U.confirm('给「' + nm + '」重置一个新密码？原密码立即失效。', function () {
      api('POST', '/api/admin/users/' + ds.id + '/reset-pass', {}).then(function (r) {
        if (!r.body.ok) { U.toast(r.body.msg || '重置失败', 'err'); return; }
        U.modal({
          title: '临时密码已生成', narrow: true,
          body: '<div class="hint">把下面这串密码告诉「' + U.esc(nm) + '」，让他登录后立刻改掉。</div>' +
            '<div class="tmp-pass">' + U.esc(r.body.pass) + '</div>',
          buttons: [{ text: '知道了', cls: 'btn-primary' }]
        });
        loadUsers(U.$('#adminBody'));
      });
    }, '重置');
  };
  A.adminDelUser = function (el, ds) {
    U.confirm('删除该用户及其全部数据（不可恢复）？', function () {
      api('DELETE', '/api/admin/users/' + ds.id).then(function (r) {
        if (!r.body.ok) { U.toast(r.body.msg || '删除失败', 'err'); return; }
        U.toast('已删除用户', 'ok'); loadUsers(U.$('#adminBody'));
      });
    }, '删除');
  };
  /* 提升 / 取消管理员 */
  A.adminToggleRole = function (el, ds) {
    var to = ds.role === 'admin' ? 'owner' : 'admin';
    var txt = to === 'admin' ? '设为管理员' : '降为普通用户';
    U.confirm('把「' + (ds.name || '该用户') + '」' + txt + '？', function () {
      api('POST', '/api/admin/users/' + ds.id + '/role', { role: to }).then(function (r) {
        if (!r.body.ok) { U.toast(r.body.msg || '操作失败', 'err'); return; }
        U.toast('已' + txt, 'ok'); loadUsers(U.$('#adminBody'));
      });
    }, txt);
  };
  /* 补绑 / 换绑手机号：留空即解绑 */
  A.adminBindPhone = function (el, ds) {
    U.modal({
      title: '绑定手机号', narrow: true,
      body: '<div class="field"><label>新手机号</label>' +
        '<input id="apPhone" maxlength="11" inputmode="numeric" placeholder="11 位手机号；留空表示解绑"></div>' +
        '<div class="hint mt8">当前：' + (ds.phone ? U.esc(ds.phone) : '未绑定') +
        '。绑定后该用户可用手机号登录，也能自己用短信找回密码。</div>',
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        {
          text: '保存', cls: 'btn-primary', onClick: function (m) {
            var v = U.trim((U.$('#apPhone', m) || {}).value);
            if (v && !/^1\d{10}$/.test(v)) { U.toast('手机号格式不对（11 位，1 开头）', 'err'); return false; }
            api('POST', '/api/admin/users/' + ds.id + '/phone', { phone: v }).then(function (r) {
              if (!r.body.ok) { U.toast(r.body.msg || '保存失败', 'err'); return; }
              U.toast(v ? '已绑定 ' + r.body.phone : '已解绑手机号', 'ok');
              loadUsers(U.$('#adminBody'));
            });
          }
        }
      ]
    });
  };
  A.adminRemove = function (el, ds) {
    api('POST', '/api/admin/posts/' + ds.id + '/moderate', { status: 'removed' }).then(function (r) {
      if (!r.body.ok) { U.toast(r.body.msg || '操作失败', 'err'); return; }
      U.toast('已下架', 'ok'); loadPosts(U.$('#adminBody'));
    });
  };
  A.adminRestore = function (el, ds) {
    api('POST', '/api/admin/posts/' + ds.id + '/moderate', { status: 'published' }).then(function (r) {
      if (!r.body.ok) { U.toast(r.body.msg || '操作失败', 'err'); return; }
      U.toast('已恢复', 'ok'); loadPosts(U.$('#adminBody'));
    });
  };
  A.adminDelPost = function (el, ds) {
    U.confirm('永久删除这条分享？', function () {
      api('DELETE', '/api/admin/posts/' + ds.id).then(function (r) {
        if (!r.body.ok) { U.toast(r.body.msg || '删除失败', 'err'); return; }
        U.toast('已删除', 'ok'); loadPosts(U.$('#adminBody'));
      });
    }, '删除');
  };
})(window);
