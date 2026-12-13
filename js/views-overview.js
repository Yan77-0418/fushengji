/* 概览（主轴：主题驱动）+ 主题详情——时间只是其中一条分支 */
(function (global) {
  'use strict';
  var Views = global.Views || (global.Views = {});
  var A = U.Actions;

  /* 每个主题的一句话描述（内联，不污染数据落库） */
  var THEME_DESC = {
    '求学成长': '从背着棉被上县城，到四十五岁自考本科',
    '职业生涯': '入职、当班长、冰灾抢修、疫情保电……站了一辈子',
    '技术钻研': '自造工具、学数据中台、试飞无人机',
    '家庭生活': '结婚、女儿出生、母亲八十大寿——家里那盏灯',
    '荣誉时刻': '青年岗位能手、劳模、建党百年讲台',
    '公益服务': '结对帮扶山里的孩子，一帮就是十年',
    '健康与转折': '父亲、母亲住院，还有决定整理这一生',
    '师徒情谊': '师傅那句话，我记了半辈子'
  };

  function themeColor(name) { return global.themeColor ? global.themeColor(name) : '#5a6781'; }

  function meSubject() {
    var db = Store.db();
    return Store.subject((db.meta && db.meta.owner) || '') ||
      U.pick(db.subjects, function (s) { return s.type === 'person'; });
  }

  /* ==================== 概览（主轴） ==================== */
  Views.overview = function () {
    var db = Store.view();   /* 只看当前身份 */
    var me = meSubject();
    var deeds = db.deeds;
    var years = U.uniq(deeds.map(function (d) { return String(d.occurredAt).slice(0, 4); }));
    var span = years.length ? (years[years.length - 1] - years[0] + 1) + ' 年' : '—';

    /* 世界分享里「我」的帖子获得的点赞 + 收藏总数 */
    var myName = me ? me.name : '';
    var gained = db.posts.reduce(function (n, p) {
      return p.authorName === myName ? n + (p.likes || 0) + (p.faves || 0) : n;
    }, 0);

    /* ---- 人物 Hero（回忆录卷首页） ---- */
    /* 头像与侧栏用户卡片共用账号头像：只在侧栏头像处修改上传，这里只读展示 */
    var surname = (me && me.name ? U.esc(me.name) : '记').charAt(0);
    var myAva = U.myAvatar();
    if (!myAva.name || myAva.name === '我') myAva.name = (me && me.name) || myAva.name;
    var hero = '<div class="ov-hero">' +
      '<span class="ov-hero-wm" aria-hidden="true">' + surname + '</span>' +
      '<div class="ov-hero-top">' +
        '<div class="ov-hero-ava" title="在左下角头像处修改">' +
          U.avatarOf(myAva, 'xl') +
        '</div>' +
        '<div class="ov-hero-info">' +
          '<div class="ov-hero-nameline">' +
            '<span class="ov-hero-name">' + U.esc(me ? me.name : '我的故事') + '</span>' +
            '<span class="ov-hero-seal" aria-hidden="true">記</span>' +
          '</div>' +
          '<div class="ov-hero-sub">' + U.esc(me ? ((me.title || '') + (me.org ? ' · ' + me.org : '')) : '') + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="ov-hero-desc">' + U.esc(me ? (me.intro || '') : '把一辈子的事，按主题、人物、时间理清楚。') + '</div>' +
      '<div class="ov-stats">' +
        stat(deeds.length, '件事') +
        stat(span, '时间跨度') +
        stat(db.subjects.length, '位人物') +
        stat(db.categories.length, '个主题') +
        stat(gained, '获赞与收藏') +
      '</div>' +
      '<div class="ov-actions mt14">' +
        '<button class="btn btn-primary btn-sm" data-act="newDeed">＋ 写一件新事</button>' +
      '</div>' +
    '</div>';

    /* ---- 主题墙（主轴） ---- */
    var themes = db.categories.slice().sort(function (a, b) { return a.sort - b.sort; });
    var wall = '<div class="ov-section"><h2 class="ov-h2">从主题看 <span class="muted small">一件事归一类，便于挑选与成篇</span></h2>' +
      '<div class="ov-themes">' + themes.map(function (c) {
        var n = Store.deedCountByCategory(c.id);
        var col = themeColor(c.name);
        var wm = (c.name || '').charAt(0);
        return '<div class="ov-theme click" style="--tc:' + col + '" data-act="openTheme" data-id="' + c.id + '">' +
          '<span class="ov-theme-wm">' + U.esc(wm) + '</span>' +
          '<div class="ov-theme-hd"><span class="ov-theme-seal"></span>' +
          '<span class="ov-theme-name">' + U.esc(c.name) + '</span></div>' +
          '<div class="ov-theme-desc">' + U.esc(THEME_DESC[c.name] || '这一类的事，都收在这里') + '</div>' +
          '<div class="ov-theme-ft"><span class="ov-theme-n">' + n + ' 件事</span><span class="ov-theme-go">翻开 ›</span></div>' +
          '</div>';
      }).join('') + '</div></div>';

    /* ---- 最近书写（时间倒序） ---- */
    var recent = deeds.slice().sort(function (a, b) { return new Date(b.occurredAt) - new Date(a.occurredAt); }).slice(0, 6);
    var recentHtml = '<div class="ov-section"><h2 class="ov-h2">最近书写</h2>' +
      '<div class="ov-recent">' + recent.map(function (d) {
        var cat = Store.category(d.categoryId);
        var col = themeColor(cat ? cat.name : '');
        return '<div class="ov-item click" data-act="openDeed" data-id="' + d.id + '">' +
          '<span class="ov-item-dot" style="background:' + col + '"></span>' +
          '<div class="ov-item-main">' +
            '<div class="ov-item-title">' + U.esc(d.title) + '</div>' +
            '<div class="ov-item-sub">' + U.fmtDate(d.occurredAt).replace(/-/g, '.') +
            (cat ? ' · ' + U.esc(cat.name) : '') + ' · <span class="ov-loc' + (d.location ? '' : ' empty') + '">' +
            (d.location ? U.esc(d.location) : '未填地点') + '</span></div>' +
          '</div>' +
          '<span class="muted">›</span></div>';
      }).join('') + '</div></div>';

    return hero + wall + recentHtml;
  };

  function stat(v, lb) {
    return '<div class="ov-stat"><b>' + v + '</b><span>' + lb + '</span></div>';
  }

  /* ==================== 主题详情 ==================== */
  Views.theme = function (id) {
    var c = Store.category(id);
    if (!c) return '<div class="card"><div class="empty">主题不存在</div></div>';
    var col = themeColor(c.name);
    var list = Store.view().deeds.filter(function (d) { return d.categoryId === c.id; })
      .sort(function (a, b) { return new Date(a.occurredAt) - new Date(b.occurredAt); });

    var html = '<div class="theme-hd">' +
      '<div class="theme-hd-bar" style="background:' + col + '"></div>' +
      '<div class="row-between"><div><div class="theme-hd-name">' + U.esc(c.name) + '</div>' +
      '<div class="small muted">' + list.length + ' 件事' +
      (THEME_DESC[c.name] ? ' · ' + U.esc(THEME_DESC[c.name]) : '') + '</div></div>' +
      '<div class="btn-row"><button class="btn btn-sm" data-act="nav" data-id="overview">返回概览</button>' +
      '<button class="btn btn-sm btn-primary" data-act="newDeed" data-category-id="' + c.id + '">＋ 写一件新事</button></div></div></div>';

    if (!list.length) return html + '<div class="card"><div class="empty">这个主题下还没有事，去「写一件新事」补一条吧</div></div>';

    html += '<div class="ov-recent">' + list.map(function (d) {
      return '<div class="ov-item click" data-act="openDeed" data-id="' + d.id + '">' +
        '<span class="ov-item-dot" style="background:' + col + '"></span>' +
        '<div class="ov-item-main">' +
          '<div class="ov-item-title">' + U.esc(d.title) + (d.status === 'draft' ? ' <span class="tag warn">草稿</span>' : '') + '</div>' +
          '<div class="ov-item-sub">' + U.fmtDate(d.occurredAt).replace(/-/g, '.') +
          ' · <span class="ov-loc' + (d.location ? '' : ' empty') + '">' + (d.location ? U.esc(d.location) : '未填地点') + '</span></div>' +
          '<div class="ov-item-sum">' + U.esc(U.summary(d.content, 64)) + '</div>' +
        '</div>' +
        '<span class="muted">›</span></div>';
    }).join('') + '</div>';
    return html;
  };

  A.openTheme = function (el, ds) { global.go('#/theme/' + ds.id); };
})(window);
