/* 世界：分享帖（服务端全局，可被管理端审核）+ 内置示例帖（只读） */
(function (global) {
  'use strict';
  var Views = global.Views || (global.Views = {});
  var A = U.Actions;

  function me() {
    var u = global.Auth.current() || Store.currentUser();
    return { name: u.name || '我', avatar: u.avatar || '🙂', id: global.Auth.currentUserId() };
  }
  function sq() { return global.AppState.ui.square || (global.AppState.ui.square = { scope: 'all', q: '', page: 1 }); }
  var PER_PAGE = 9;

  /* 合并真实帖与示例帖 */
  function allPosts() {
    var real = Store.posts() || [];
    var demo = Store.demoPosts() || [];
    return real.concat(demo);
  }
  function sorted() {
    return allPosts().slice().sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
  }
  function isMine(p) { return p.ownerId && p.ownerId === me().id; }
  function isLiked(p) { return Store.postLikedByMe(p); }
  function isFaved(p) { return Store.postFavedByMe(p); }
  function isShared(p) { return Store.postSharedByMe(p); }
  function isDemo(p) { return !!p.isDemo; }
  /* 数量格式化：满 1000 用 k 计（1.2k / 10k），便于大数字展示 */
  function fmtCount(n) {
    n = Number(n) || 0;
    if (n < 1000) return String(n);
    var s = (n / 1000).toFixed(1);
    if (/\.0$/.test(s)) s = s.slice(0, -2);
    return s + 'k';
  }

  function filtered() {
    var f = sq(), list = sorted();
    return list.filter(function (p) {
      if (f.scope === 'mine' && !isMine(p)) return false;
      if (f.scope === 'like' && !(p.likedBy && me().id && p.likedBy.indexOf(me().id) >= 0)) return false;
      if (f.scope === 'fav' && !isFaved(p)) return false;
      if (f.q && !matchPost(p, f.q)) return false;
      return true;
    });
  }

  /* ==================== 世界 ==================== */
  Views.square = function () {
    var f = sq();
    var list = filtered();

    var html = '<div class="sq-top">' +
      '<span class="sq-tagline">把自己的故事讲给别人听，也看看自己在别人眼里的样子</span>' +
      (global.Auth.isLoggedIn() ? '<button class="btn btn-primary" data-act="newPost">✏️ 写分享</button>' : '<span class="muted small">登录后可发布分享</span></div>') +
      '</div>' +
      '<div class="sq-bar"><div class="seg">' +
      '<span class="seg-i' + (f.scope === 'all' ? ' on' : '') + '" data-act="squareScope" data-id="all">广场</span>' +
      '<span class="seg-i' + (f.scope === 'mine' ? ' on' : '') + '" data-act="squareScope" data-id="mine">我的</span>' +
      '<span class="seg-i' + (f.scope === 'like' ? ' on' : '') + '" data-act="squareScope" data-id="like">❤️ 喜欢</span>' +
      '<span class="seg-i' + (f.scope === 'fav' ? ' on' : '') + '" data-act="squareScope" data-id="fav">⭐ 收藏</span>' +
      '</div>' +
      '<span class="spacer"></span>' +
      '<input id="sqQ" placeholder="" value="' + U.esc(f.q || '') + '" data-input="squareSearch">' +
      '</div>';

    if (!list.length) {
      var blankTip = f.scope === 'fav'
        ? '还没有收藏的分享。看到想再读一遍的，点卡片上的「☆ 收藏」，就会收进这里。'
        : (f.scope === 'like' ? '还没有喜欢过的分享。看到喜欢的，点一下 ❤️ 就会记在这里。'
          : (global.Auth.isLoggedIn() ? '这里还没有分享，点右上角「写分享」开始你的第一篇。' : '还没有分享，登录后开始你的第一篇。'));
      return html + '<div class="card"><div class="empty"><span class="ico">🌱</span>' +
        (f.q ? '没有找到与「' + U.esc(f.q) + '」相关的分享。<br><span class="click" data-act="squareClear">清空搜索</span>' : blankTip) + '</div></div>';
    }
    f.page = Math.min(Math.max(parseInt(f.page, 10) || 1, 1), Math.max(1, Math.ceil(list.length / PER_PAGE)));
    var pages = Math.ceil(list.length / PER_PAGE);
    var shown = list.slice((f.page - 1) * PER_PAGE, f.page * PER_PAGE);
    html += '<div class="sq-list">' + shown.map(postCard).join('') + '</div>';
    if (pages > 1) {
      var pgBtn = function (label, p, cur, dis) { return '<span class="pg-btn' + (cur ? ' on' : '') + (dis ? ' disabled' : '') + '" data-act="squarePage" data-id="' + p + '">' + label + '</span>'; };
      var nums = '';
      for (var i = 1; i <= pages; i++) nums += pgBtn(i, i, i === f.page);
      html += '<div class="sq-pager">' + pgBtn('‹', f.page - 1, false, f.page <= 1) + nums + pgBtn('›', f.page + 1, false, f.page >= pages) +
        '<span class="pg-info">第 ' + f.page + ' / ' + pages + ' 页</span></div>';
    }
    return html;
  };

  /* 拉数据的三个状态位：请求中标记 / 上次完成时间 / 数据指纹。
     没有它们的话，mount 拿到数据就 reRender，而 reRender 又会触发 mount，
     形成 render → mount → fetch → reRender 的死循环：页面持续重绘，卡顿且无法滚动。 */
  var sqFetching = false, sqFetchedAt = 0, sqSig = null;

  function sigOf() {
    return (Store.posts() || []).map(function (p) {
      return p.id + ':' + (p.likes || 0) + ':' + ((p.comments || []).length) + ':' + (p.status || '');
    }).join('|');
  }

  /* 主动刷新（发帖 / 删帖后用）：忽略冷却，拉完再交给回调渲染 */
  function reloadPosts(done) {
    sqFetching = false; sqFetchedAt = 0;
    return Store.fetchPosts({ page: 1 }).then(function () {
      sqFetchedAt = Date.now(); sqSig = sigOf();
      if (done) done();
    }, function () { if (done) done(); });
  }
  global.sqReloadPosts = reloadPosts;

  Views.square.mount = function () {
    /* 拉取服务端真实帖（游客也会拉，便于看到他人发布的内容） */
    if (sqFetching) return;
    if (Date.now() - sqFetchedAt < 1500) return;
    sqFetching = true;
    Store.fetchPosts({ page: 1 }).then(function () {
      sqFetching = false;
      sqFetchedAt = Date.now();
      if (global.AppState.route !== 'square') return;
      var sig = sigOf();
      if (sig === sqSig) return;          /* 数据没变，不重绘 */
      sqSig = sig;
      global.reRender();
    }, function () { sqFetching = false; });
  };

  function grams(s) { var set = {}, t = String(s || '').replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, ''); for (var i = 0; i < t.length - 1; i++) set[t.substr(i, 2)] = 1; return set; }
  function fuzzyHit(wd, text) { var wg = grams(wd), keys = Object.keys(wg); if (!keys.length) return false; var tg = grams(text), hit = 0; keys.forEach(function (k) { if (tg[k]) hit++; }); return hit / keys.length >= 0.5; }
  function matchPost(p, q) {
    var words = String(q || '').split(/[\s,，、]+/).filter(Boolean);
    if (!words.length) return true;
    var hay = [p.title, p.content, p.ownerName || ''].join(' ');
    return words.every(function (wd) { wd = wd.toLowerCase(); if (hay.toLowerCase().indexOf(wd) >= 0) return true; if (wd.length >= 2) return fuzzyHit(wd, hay); return false; });
  }

  function postCard(p) {
    var col = global.themeColor(p.themeName || '');
    var img = (p.images && p.images[0]) ? '<img class="sq-card-img" src="' + U.esc(p.images[0]) + '" alt="">' : '';
    var mine = isMine(p);
    return '<div class="sq-card click' + (isDemo(p) ? ' demo' : '') + '" data-act="openPost" data-id="' + p.id + '" style="border-left-color:' + col + '">' +
      '<div class="sq-card-hd">' + U.avatarOf({ name: p.ownerName, avatar: p.ownerAvatar }, '') +
      '<div class="sq-who"><b>' + U.esc(p.ownerName) + (mine ? ' <span class="tag">我</span>' : '') + (isDemo(p) ? ' <span class="tag tag-demo">示例</span>' : '') + '</b>' +
      '<span class="small muted">' + U.fmtDate(p.createdAt) + '</span></div></div>' +
      '<div class="sq-card-title">' + U.esc(p.title) + '</div>' +
      '<div class="sq-card-sum">' + U.esc(U.summary(p.content, 80)) + '</div>' + img +
      '<div class="sq-card-ft">' +
      (isDemo(p)
        ? '<span class="sq-act" title="示例内容只读">❤️ ' + fmtCount(p.likes) + '</span>' +
          '<span class="sq-act">💬 ' + fmtCount((p.comments || []).length) + '</span>' +
          '<span class="sq-act">🔁 转发 ' + fmtCount(p.shares) + '</span>'
        : '<span class="sq-act' + (isLiked(p) ? ' on' : '') + '" data-act="likePost" data-id="' + p.id + '">' + (isLiked(p) ? '❤️' : '🤍') + ' 喜欢 ' + fmtCount(p.likes) + '</span>' +
          '<span class="sq-act" data-act="openPost" data-id="' + p.id + '">💬 评论 ' + fmtCount((p.comments || []).length) + '</span>' +
          '<span class="sq-act' + (isShared(p) ? ' on' : '') + '" data-act="sharePost" data-id="' + p.id + '" title="转发这条分享">🔁 转发 ' + fmtCount(p.shares) + '</span>' +
          '<span class="sq-act' + (isFaved(p) ? ' on' : '') + '" data-act="favPost" data-id="' + p.id + '" title="收藏到「我的收藏」">' + (isFaved(p) ? '⭐ 已收藏' : '☆ 收藏') + '</span>' +
          (mine ? '<span class="sq-act" data-act="delPost" data-id="' + p.id + '">🗑️ 删除</span>' : '')) +
      '</div></div>';
  }

  /* ==================== 帖子详情 ==================== */
  Views.post = function (id) {
    var p = Store.post(id) || (Store.demoPosts() || []).filter(function (x) { return x.id === id; })[0];
    if (!p) return '<div class="card"><div class="empty">这条分享不存在或已删除</div></div>';
    var col = global.themeColor(p.themeName || '');
    var mine = isMine(p), demo = isDemo(p);

    var html = '<div class="card mb14"><div style="height:5px;background:' + col + ';border-radius:10px 10px 0 0"></div>' +
      '<div class="card-bd"><div class="row-between"><div style="display:flex;gap:10px;align-items:center">' +
      U.avatarOf({ name: p.ownerName, avatar: p.ownerAvatar }, 'lg') +
      '<div><div style="font-size:15px;font-weight:700">' + U.esc(p.ownerName) + (mine ? ' <span class="tag">我</span>' : '') + (demo ? ' <span class="tag tag-demo">示例</span>' : '') + '</div>' +
      '<div class="small muted">' + U.fmtDateTime(p.createdAt) + '</div></div></div>' +
      '<div class="btn-row"><button class="btn btn-sm" data-act="nav" data-id="square">返回世界</button>' +
      (mine && !demo ? '<button class="btn btn-sm btn-ghost" data-act="delPost" data-id="' + p.id + '">删除</button>' : '') +
      '</div></div>' +
      '<h2 style="font-family:var(--serif);font-size:20px;margin:14px 0 8px">' + U.esc(p.title) + '</h2>' +
      '<div style="font-size:14.5px;line-height:1.9;color:var(--text-2)">' + U.esc(p.content).replace(/\n+/g, '<br>') + '</div>' +
      (p.images && p.images.length ? '<div class="sq-media">' + p.images.map(function (src) { return '<img src="' + U.esc(src) + '" style="max-width:100%;border-radius:10px;margin:6px 0">'; }).join('') + '</div>' : '') +
      '<div class="sq-card-ft sq-post-acts" style="margin-top:14px">' +
        '<button class="btn btn-sm' + (isLiked(p) ? ' btn-primary' : '') + '" data-act="likePost" data-id="' + p.id + '">' + (isLiked(p) ? '❤️ 已喜欢' : '🤍 喜欢') + ' ' + fmtCount(p.likes) + '</button>' +
        '<button class="btn btn-sm' + (isFaved(p) ? ' btn-primary' : '') + '" data-act="favPost" data-id="' + p.id + '">' + (isFaved(p) ? '⭐ 已收藏' : '☆ 收藏') + '</button>' +
        '<button class="btn btn-sm' + (isShared(p) ? ' btn-primary' : '') + '" data-act="sharePost" data-id="' + p.id + '">🔁 ' + (isShared(p) ? '已转发' : '转发') + ' ' + fmtCount(p.shares) + '</button>' +
        (demo ? '<span class="muted small" style="margin-left:auto;align-self:center">示例内容只读</span>' : '') +
        '</div>' + '</div></div>';

    var cs = p.comments || [];
    html += '<div class="card"><div class="card-hd"><h3>评论（' + cs.length + '）</h3></div><div class="card-bd">' +
      (cs.length ? '<div class="sq-comments">' + cs.slice().reverse().map(function (c) {
        return '<div class="sq-cmt"><div class="sq-cmt-hd"><b>' + U.esc(c.name) + '</b><span class="muted small">' + U.fmtDateTime(c.at) + '</span></div>' +
          '<div class="small">' + U.esc(c.content) + '</div></div>';
      }).join('') + '</div>' : '<div class="empty small">还没有评论，来说第一句</div>') +
      (demo ? '' : '<div class="sq-cmt-bar mt14"><input id="cmtInput" placeholder="">' +
        '<button class="sq-cmt-send" data-act="submitComment" data-id="' + p.id + '" title="发表评论">➤</button></div>') +
      '</div></div>';
    return html;
  };

  /* ==================== 发布 ==================== */
  function postForm(pre) {
    pre = pre || {};
    var images = (pre.images || []).slice();
    function imgCountHtml() { return images.length ? '<span class="muted small">已附 ' + images.length + ' 张图片</span>' : ''; }
    var body = '<div class="form-grid">' +
      global.uiField('标题', '<input id="pTitle" value="' + U.esc(pre.title || '') + '" placeholder="">', true, true) +
      global.uiField('正文', '<textarea id="pBody" style="min-height:150px" placeholder="">' + U.esc(pre.content || '') + '</textarea>', false, true) +
      '<div class="field full"><label>图片（可选）</label>' +
      '<div class="sq-upload-row"><label class="btn btn-sm sq-upload-btn">📷 上传图片' +
      '<input type="file" id="pFiles" accept="image/*" multiple style="display:none"></label>' +
      '<span id="pPickCount">' + imgCountHtml() + '</span></div></div>' +
      '</div><div class="hint mt8">分享发布到全站，所有人可见；管理员可在「管理端 · 内容审核」下架不当内容。</div>';
    function refresh(mm) { var s = U.$('#pPickCount', mm); if (s) s.innerHTML = imgCountHtml(); }
    function handleFiles(list, mm) {
      Array.prototype.slice.call(list || []).forEach(function (f) {
        if (!/^image\//.test(f.type || '')) { U.toast('仅支持图片', 'warn'); return; }
        var reader = new FileReader();
        reader.onload = function () { U.compressImage(String(reader.result || ''), function (out) { if (out) { images.push(out); refresh(mm); U.toast('已附上「' + f.name + '」', 'ok'); } else U.toast('「' + f.name + '」太大，已跳过', 'warn'); }); };
        reader.onerror = function () { U.toast('读取失败', 'warn'); };
        reader.readAsDataURL(f);
      });
    }
    var m = U.modal({ title: pre.title ? '分享到世界' : '写点什么', body: body, wide: true, buttons: [
      { text: '取消', cls: 'btn-ghost' },
      { text: '发布', cls: 'btn-primary', onClick: function (mm) {
        var title = U.trim((U.$('#pTitle', mm) || {}).value), content = U.trim((U.$('#pBody', mm) || {}).value);
        if (!title) { U.toast('先写个标题', 'err'); return false; }
        if (!content) { U.toast('写几句正文', 'err'); return false; }
        Store.publishPost({ title: title, content: content, images: images.slice() }).then(function (r) {
          if (!r.ok) { U.toast(r.msg || '发布失败', 'err'); return; }
          U.toast('已发布到世界', 'ok');
          /* 强制拉一次：刚进页面不久就发帖时不会被冷却挡掉，新帖立刻出现 */
          reloadPosts(function () { global.go('#/square'); });
        });
      } }
    ] });
    m.addEventListener('change', function (e) { if (e.target && e.target.id === 'pFiles') handleFiles(e.target.files, m); });
  }

  A.newPost = function () {
    if (!global.Auth.isLoggedIn()) { U.toast('请先登录再发布', 'warn'); return; }
    postForm(null);
  };
  global.shareDeed = function (deedId) {
    if (!global.Auth.isLoggedIn()) { U.toast('请先登录再分享', 'warn'); return; }
    var d = Store.deed(deedId); if (!d) return;
    postForm({ title: d.title, content: (d.content || '') + (d.result ? '\n\n收获：' + d.result : ''), images: [] });
  };
  A.shareDeed = function (el, ds) { global.shareDeed(ds.id); };

  /* ==================== 互动 ==================== */
  A.squareScope = function (el, ds) { var f = sq(); f.scope = ds.id; f.page = 1; global.reRender();
    var i = U.$('#sqQ'); if (i) { i.focus(); } };
  A.squareSearch = function () { var f = sq(); f.q = U.trim((U.$('#sqQ') || {}).value); f.page = 1; global.reRender();
    var i = U.$('#sqQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } };
  A.squareClear = function () { var f = sq(); f.q = ''; f.page = 1; global.reRender(); };
  A.squarePage = function (el, ds) { sq().page = parseInt(ds.id, 10) || 1; global.reRender(); window.scrollTo(0, 0); };
  A.openPost = function (el, ds) { global.go('#/post/' + ds.id); };
  A.likePost = function (el, ds) {
    var p = Store.post(ds.id); if (!p) return;
    if (isDemo(p)) { U.toast('示例内容只读，不能点赞', 'warn'); return; }
    Store.likePost(ds.id).then(function () { global.reRender(); });
  };
  A.favPost = function (el, ds) {
    var p = Store.post(ds.id); if (!p) return;
    if (isDemo(p)) { U.toast('示例内容只读，不能收藏', 'warn'); return; }
    if (!global.Auth.isLoggedIn()) { U.toast('请先登录再收藏', 'warn'); return; }
    Store.favPost(ds.id).then(function (r) {
      if (!r || !r.ok) { U.toast((r && r.msg) || '操作失败', 'err'); return; }
      U.toast(r.faved ? '已收藏，可在「我的收藏」里找到' : '已取消收藏', 'ok');
      global.reRender();
    });
  };
  A.sharePost = function (el, ds) {
    var p = Store.post(ds.id); if (!p) return;
    if (isDemo(p)) { U.toast('示例内容只读，不能转发', 'warn'); return; }
    if (!global.Auth.isLoggedIn()) { U.toast('请先登录再转发', 'warn'); return; }
    Store.sharePost(ds.id).then(function (r) {
      if (!r || !r.ok) { U.toast((r && r.msg) || '操作失败', 'err'); return; }
      U.toast(r.shared ? '已转发，转发量 +1' : '已取消转发', 'ok');
      global.reRender();
    });
  };
  A.delPost = function (el, ds) {
    var p = Store.post(ds.id); if (!p) return;
    U.confirm('删除这条分享？', function () {
      Store.deletePost(ds.id).then(function (r) {
        if (!r.ok) return;
        U.toast('已删除', 'ok');
        reloadPosts(function () { global.go('#/square'); });
      });
    }, '删除');
  };
  A.submitComment = function (el, ds) {
    var p = Store.post(ds.id); if (!p) return;
    var txt = U.trim((U.$('#cmtInput') || {}).value);
    if (!txt) { U.toast('先写点内容', 'warn'); return; }
    Store.commentPost(ds.id, txt).then(function (r) { if (r.ok) { U.toast('评论已发布', 'ok'); global.reRender(); } else U.toast(r.msg || '评论失败', 'err'); });
  };
})(window);
