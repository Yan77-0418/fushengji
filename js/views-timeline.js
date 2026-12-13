/* 时间树：勾选主题 → 按时间顺序排列事迹 → 导出 Word / PDF / 图片 */
(function (global) {
  'use strict';
  var Views = global.Views || (global.Views = {});
  var A = U.Actions;

  /* 地点展示文案：剥掉开头的省份/国别前缀，只留「城市 + 地点名称」；没填给占位 */
  function displayLoc(loc) {
    var s = U.trim(loc || '');
    if (!s) return '未填地点';
    var prefixes = (U.PROVINCES || []).concat(U.COUNTRY_LIST || []);
    for (var i = 0; i < prefixes.length; i++) {
      var c = prefixes[i];
      if (s.indexOf(c) === 0) {
        var tail = U.trim(s.slice(c.length));
        if (/^[·•、,，\/]/.test(tail)) {              /* 仅当前缀后确实跟着分隔符，才认定是「前缀 · 地点」 */
          var rest = U.trim(tail.replace(/^[·•、,，\/]\s*/, ''));
          if (rest) return rest;
        }
      }
    }
    return s;
  }

  var PIN_ICO = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>';

  function ui() {
    var t = global.AppState.ui.timeline || (global.AppState.ui.timeline = {});
    if (!Array.isArray(t.selected)) t.selected = [];   /* 勾选的主题；全选时忽略此值 */
    if (t.title == null) t.title = '';
    if (t.allProfiles == null) t.allProfiles = false;
    if (t.allCats == null) t.allCats = !t.selected.length;  /* 默认/兼容旧状态：未勾选 = 全选 */
    return t;
  }

  /* 时间树的数据视图：默认只看当前身份；点「全选身份」后合并所有身份的主题与事迹 */
  function viewData() {
    if (!ui().allProfiles) return Store.view();
    var db = Store.db();
    var v = {};
    Object.keys(db).forEach(function (k) { v[k] = db[k]; });
    v.deeds = (db.deeds || []).slice();
    v.categories = (db.categories || []).slice();
    return v;
  }

  /* 按勾选主题收集事迹：全选（allCats）时包含全部主题，否则只看勾选的 */
  function collect() {
    var t = ui();
    var db = viewData();
    var cats = db.categories || [];
    var sel = t.allCats ? cats.map(function (c) { return c.id; }) : t.selected;
    var list = db.deeds.filter(function (d) { return sel.indexOf(d.categoryId) >= 0; });
    list.sort(function (a, b) { return new Date(a.occurredAt) - new Date(b.occurredAt); });
    return { list: list, selected: sel, cats: cats };
  }

  function treeTitle() {
    var t = ui();
    var custom = U.trim(t.title);
    /* 真正独特的自定义标题（不含"时间树"）才保留；旧的自动标题一律换成昵称版 */
    if (custom && custom.indexOf('时间树') < 0) return custom;
    /* 默认标题：账号昵称 + 的时间树，例如「阿宗的时间树」 */
    var nick = '';
    try {
      var me = (global.Auth && global.Auth.current && global.Auth.current()) ||
        (global.Store && global.Store.currentUser && global.Store.currentUser());
      nick = U.trim((me && (me.name || me.nickname)) || '');
    } catch (e) {}
    if (!nick) { try { nick = U.trim(Store.currentProfile().name || ''); } catch (e) {} }
    return (nick || '我') + '的时间树';
  }

  Views.timeline = function () {
    var t = ui();
    var db = viewData();
    var cats = db.categories || [];
    var data = collect();
    var list = data.list;

    /* 第一步：身份优先——选身份决定看谁的时间树（身份切换复用全局 pickProfile） */
    var profs = Store.profiles();
    var curP = Store.currentProfile();
    var idBlock = Store.isCollab() ? '' : '<section class="tl-block">' +
      '<div class="tl-block-hd"><h3>① 选择身份</h3></div>' +
      '<div class="small muted mb12">' +
        (t.allProfiles ? '当前已合并全部身份；点某个身份可改回单独查看。' : '时间树按身份分开记录，先选好要看的身份，再勾主题。') +
      '</div>' +
      '<div class="pf-bar tl-pfbar"><span class="pf-lbl">身份</span><div class="pf-chips">' + profs.map(function (p) {
        return '<span class="pf-chip' + (!t.allProfiles && p.id === curP.id ? ' on' : '') + '" data-act="tlPickProfile" data-id="' + p.id + '">' +
          U.esc(p.name) + (p.org ? '<i>' + U.esc(p.org) + '</i>' : '') + '</span>';
      }).join('') + '</div></div>' +
      '<div class="tl-pf-foot"><button type="button" class="tl-all' + (t.allProfiles ? ' on' : '') +
        '" data-act="tlAllProfiles">' + (t.allProfiles ? '✓ 已全选' : '全选') + '</button></div>' +
      '</section>';

    /* 导出条：并入同一张卡片，紧贴标题框、不画横线；只留一个「导出」按钮，格式在弹窗里选 */
    var exportRow = '<div class="tl-export-row">' +
      '<span class="small muted">已计入 <b>' + list.length + '</b> 件事' +
      (list.length ? ' · 跨度 ' + spanText(list) : '') + '</span>' +
      '<div class="btn-row">' +
        '<button class="btn btn-sm btn-primary" data-act="tlExport">导出</button>' +
      '</div>' +
    '</div>';

    /* ① 身份 + ② 主题合并为同一张卡片 */
    var themeBlock = '<section class="tl-block">' +
      '<div class="tl-block-hd"><h3>② 选择计入的主题</h3></div>' +
      '<div class="small muted mb12">勾选要计入时间树的主题，下面的事迹会按发生时间从早到晚排列。不选则默认包含全部主题。</div>' +
      '<div class="tl-cats">' +
        cats.map(function (c) {
          var on = !t.allCats && t.selected.indexOf(c.id) >= 0;
          return '<button class="tl-chip' + (on ? ' on' : '') + '" data-act="tlToggle" data-id="' + c.id + '">' +
            '<span class="tl-dot" style="background:' + U.esc(c.color || global.themeColor(c.name)) + '"></span>' +
            U.esc(c.name) + '</button>';
        }).join('') +
      '</div>' +
      '<div class="tl-cat-foot"><button type="button" class="tl-all' + (t.allCats ? ' on' : '') +
        '" data-act="tlAllCats">' + (t.allCats ? '✓ 已全选' : '全选') + '</button></div>' +
      '<div class="field tl-title"><label>时间树标题</label>' +
        '<input id="tlTitle" value="' + U.esc(t.title) + '" placeholder="' + U.esc(treeTitle()) + '" data-input="tlTitleInput"></div>' +
      exportRow +
      '</section>';

    var html = '<div class="card tl-config">' + idBlock + themeBlock + '</div>';

    if (!list.length) {
      return html + '<div class="card tl-empty-card"><div class="empty"><span class="ico">🌳</span>勾选的主题下还没有事迹。<br>' +
        '<span class="small muted">去「主题」里添加，或换一个主题勾选。</span></div></div>';
    }

    var years = U.uniq(list.map(function (d) { return String(d.occurredAt).slice(0, 4); }));
    html += '<div class="tl-tree">';
    years.forEach(function (y) {
      var inYear = list.filter(function (d) { return String(d.occurredAt).slice(0, 4) === y; });
      html += '<section class="tl-sec"><div class="tl-year">' + y + '<span class="tl-year-cnt">' + inYear.length + ' 件</span></div>' +
        '<div class="tl-items">' + inYear.map(function (d) {
          var dt = new Date(d.occurredAt);
          var md = (dt.getMonth() + 1) + '.' + dt.getDate();
          var cat = Store.category(d.categoryId);
          var col = cat ? (cat.color || global.themeColor(cat.name)) : '#9a8b74';
          var topicName = (cat && U.trim(cat.name)) || '未归类';   /* 右上角始终显示主题名称 */
          /* 第一行：左边地点、右边主题（身份已由上方身份选择器说明，不再重复）；第二行内容；第三行收获 */
          var loc = displayLoc(d.location);
          var res = U.trim(d.result || '');
          return '<article class="tl-item" style="--tc:' + U.esc(col) + '">' +
            '<div class="tl-date">' + md + '</div>' +
            '<div class="tl-body">' +
              '<div class="tl-head">' +
                '<span class="tl-loc' + (loc === '未填地点' ? ' tl-empty' : '') + '" title="' + U.esc(loc) + '">' +
                  PIN_ICO + U.esc(loc) + '</span>' +
                '<span class="tl-topic" style="background:' + U.esc(col) + '16;border-color:' + U.esc(col) + '3d;color:' + U.esc(col) + '">' +
                  '<i style="background:' + U.esc(col) + '"></i><span>' + U.esc(topicName) + '</span></span>' +
              '</div>' +
              '<div class="tl-t">' + U.esc(d.title) + '</div>' +
              (U.trim(d.content || '') ? '<div class="tl-c">' + U.esc(U.summary(d.content, 90)) + '</div>' : '') +
              (res ? '<div class="tl-res"><b>收获</b><span>' + U.esc(U.summary(res, 120)) + '</span></div>' : '') +
            '</div></article>';
        }).join('') + '</div></section>';
    });
    return html + '</div>';
  };

  function spanText(list) {
    var a = new Date(list[0].occurredAt).getFullYear();
    var b = new Date(list[list.length - 1].occurredAt).getFullYear();
    return (b - a + 1) + ' 年';
  }

  /* ---------- 交互 ---------- */
  A.tlPickProfile = function (el, ds) {
    if (ds.id === Store.currentProfileId()) return;
    /* 切身份后清空旧身份的主题勾选，并换掉上一个身份留下的导出标题 */
    var t = ui();
    t.selected = [];
    t.title = '';
    t.allProfiles = false;
    if (Store.setProfile(ds.id)) global.reRender();
  };
  A.tlAllProfiles = function () {
    var t = ui();
    t.allProfiles = !t.allProfiles;
    /* 身份范围变了，旧身份下勾的主题和标题不再适用 */
    t.selected = [];
    t.title = '';
    global.reRender();
  };
  /* 主题全选：做成可切换开关，与身份区「全选」一致——点「✓ 已全选」可取消 */
  A.tlAllCats = function () {
    var t = ui();
    t.allCats = !t.allCats;
    global.reRender();
  };
  A.tlToggle = function (el, ds) {
    var t = ui();
    if (ds.id === '__all') { A.tlAllCats(); return; }  /* 兼容旧调用 */
    if (t.allCats) { t.allCats = false; t.selected = [ds.id]; }  /* 全选态下点具体主题 = 只看该主题 */
    else {
      var i = t.selected.indexOf(ds.id);
      if (i >= 0) t.selected.splice(i, 1); else t.selected.push(ds.id);
    }
    global.reRender();
  };
  A.tlTitleInput = function (el) {
    ui().title = el.value;
    /* 只改导出标题，不重渲染，避免输入框失焦 */
  };

  /* ---------- 导出 ---------- */
  /* 点「导出」后弹出格式选择，再调用对应导出动作 */
  A.tlExport = function () {
    var o = exportOpt();
    if (!o.deeds.length) { U.toast('没有可导出的事迹', 'warn'); return; }
    var fmt =
      '<div class="tl-fmt">' +
        '<button type="button" class="tl-fmt-item" data-act="tlExportWord">' +
          '<span class="tl-fmt-ico">📄</span><span class="tl-fmt-txt"><b>Word 文档</b><i>.doc · 可继续编辑排版</i></span></button>' +
        '<button type="button" class="tl-fmt-item" data-act="tlExportPdf">' +
          '<span class="tl-fmt-ico">📕</span><span class="tl-fmt-txt"><b>PDF 文档</b><i>.pdf · 单页 · 可打印、可分享</i></span></button>' +
        '<button type="button" class="tl-fmt-item" data-act="tlExportImage">' +
          '<span class="tl-fmt-ico">🖼️</span><span class="tl-fmt-txt"><b>长图图片</b><i>.png · 高清长图 · 可直接发出去</i></span></button>' +
      '</div>';
    U.modal({ title: '选择导出格式', body: fmt, narrow: true, buttons: [{ text: '取消', cls: 'btn-ghost' }] });
  };

  function exportOpt() {
    var d = collect();
    var t = ui();
    return {
      title: treeTitle(),
      subtitle: '共 ' + d.list.length + ' 件事 · ' + (d.list.length ? spanText(d.list) : ''),
      intro: '',
      deeds: d.list,
      cats: d.cats
    };
  }

  A.tlExportWord = function () {
    U.closeModal();
    var o = exportOpt();
    if (!o.deeds.length) { U.toast('没有可导出的事迹', 'warn'); return; }
    var filename = o.title + '.doc';
    /* Word 是纯文字年谱，预览也用文字版，和 PDF / 长图的树状图明显区分 */
    var rows = o.deeds.map(function (d) {
      var dt = new Date(d.occurredAt);
      var date = isNaN(dt.getTime()) ? '' : (dt.getFullYear() + '年' + (dt.getMonth() + 1) + '月' + dt.getDate() + '日');
      var loc = displayLoc(d.location);
      var cat = Store.category(d.categoryId);
      var tcol = cat ? (cat.color || global.themeColor(cat.name)) : '#9a8b74';
      var tname = (cat && U.trim(cat.name)) || '未归类';
      return '<div class="tl-doc-row">' +
        '<div class="tl-doc-date">' + U.esc(date) + (loc !== '未填地点' ? ' · ' + U.esc(loc) : '') +
          '<em class="tl-doc-id" style="color:' + U.esc(tcol) + ';background:' + U.esc(tcol) + '16;border-color:' + U.esc(tcol) + '3d">' + U.esc(tname) + '</em>' +
          '</div>' +
        '<div class="tl-doc-title">' + U.esc(d.title) + '</div>' +
        (U.trim(d.content || '') ? '<div class="tl-doc-body">' + U.esc(d.content).replace(/\n/g, '<br>') + '</div>' : '') +
        (U.trim(d.result || '') ? '<div class="tl-doc-res"><b>收获</b>' + U.esc(d.result).replace(/\n/g, '<br>') + '</div>' : '') +
        '</div>';
    }).join('');
    U.saveSheet({
      filename: filename,
      kind: 'Word 文档',
      icon: '📄',
      note: '.doc · 可用 Word / WPS 继续编辑',
      preview: '<div class="tl-doc"><h2>' + U.esc(o.title) + '</h2>' + rows + '</div>',
      build: function () {
        return new Blob(['\ufeff' + String(global.Chronicle.build(o) || '')], { type: 'application/msword;charset=utf-8' });
      }
    });
  };

  /* 在主页面直接预览时间树内容，确认后保存——避免跨窗口传数据失败导致“看不到内容” */
  function previewAndSave(o, kind) {
    var cv = buildTreeCanvas(o);
    if (!cv) { U.toast('时间树生成失败', 'err'); return; }
    var imgUrl = cv.toDataURL('image/png');
    var isPdf = kind === 'pdf';
    var filename = o.title + (isPdf ? '.pdf' : '.png');
    U.saveSheet({
      filename: filename,
      kind: isPdf ? 'PDF 文档' : '长图图片',
      icon: isPdf ? '📕' : '🖼️',
      note: isPdf ? '.pdf · 单页 · 可打印、可分享' : '.png · 高清长图 · 可直接发出去',
      preview: '<img src="' + imgUrl + '" alt="时间树内容预览">',
      build: function () { return isPdf ? U.canvasToPdfBlob(cv) : U.dataUrlToBlob(imgUrl); }
    });
  }

  A.tlExportPdf = function () {
    U.closeModal();
    var o = exportOpt();
    if (!o.deeds.length) { U.toast('没有可导出的事迹', 'warn'); return; }
    previewAndSave(o, 'pdf');
  };

  /* 纯 canvas 绘制时间树长图，不依赖外部库 */
  A.tlExportImage = function () {
    U.closeModal();
    var o = exportOpt();
    if (!o.deeds.length) { U.toast('没有可导出的内容', 'warn'); return; }
    previewAndSave(o, 'image');
  };

  /* 把时间树绘制成高清长图 canvas，供 PNG / PDF 导出共用。
     逻辑画布 1000px 宽、3 倍物理像素渲染；层级为 年份 → 月份 → 日期卡片。
     多身份时主题标签前带身份名；单身份时身份放在封面标题区。 */
  function buildTreeCanvas(o) {
    try {
      var W = 1000, PAD = 64;
      var AXIS_X = PAD + 11;
      var CARD_X = PAD + 74;
      var CARD_W = W - PAD - CARD_X;
      var TXT_X = CARD_X + 30;
      var TXT_W = CARD_W - 60;
      var measure = document.createElement('canvas').getContext('2d');
      var FAM = '"PingFang SC","Microsoft YaHei",sans-serif';
      var F = {
        title: '700 40px ' + FAM,
        sub: '400 17px ' + FAM,
        stat: '700 34px ' + FAM,
        statL: '400 13px ' + FAM,
        id: '400 14px ' + FAM,
        year: '700 26px ' + FAM,
        cnt: '400 14px ' + FAM,
        month: '700 20px ' + FAM,
        day: '700 20px ' + FAM,
        dateS: '400 13px ' + FAM,
        t: '700 21px ' + FAM,
        c: '400 15px ' + FAM,
        tag: '400 14px ' + FAM,
        foot: '400 14px ' + FAM
      };
      function lines(text, font, maxW) {
        measure.font = font;
        var out = [], cur = '';
        var str = String(text || '');
        for (var i = 0; i < str.length; i++) {
          var ch = str.charAt(i);
          if (ch === '\n') { out.push(cur); cur = ''; continue; }
          if (measure.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ch; }
          else cur += ch;
        }
        if (cur) out.push(cur);
        return out.length ? out : [''];
      }

      var db = Store.db();
      var profiles = db.profiles || [];
      function profileName(pid) {
        for (var i = 0; i < profiles.length; i++) if (profiles[i].id === pid) return profiles[i].name || '';
        return '';
      }
      function identityOf(d, cat) { return d.profileId || (cat && cat.profileId) || 'default'; }
      var pidMap = {};
      o.deeds.forEach(function (d) { pidMap[identityOf(d, Store.category(d.categoryId))] = 1; });
      var pids = Object.keys(pidMap);
      var multiIdentity = pids.length > 1;

      var years = U.uniq(o.deeds.map(function (d) { return String(d.occurredAt).slice(0, 4); }));
      var groups = years.map(function (yr) {
        var inYear = o.deeds.filter(function (d) { return String(d.occurredAt).slice(0, 4) === yr; });
        var mkeys = U.uniq(inYear.map(function (d) { return String(d.occurredAt).slice(5, 7); }));
        var months = mkeys.map(function (mk) {
          var items = inYear.filter(function (d) { return String(d.occurredAt).slice(5, 7) === mk; }).map(function (d) {
            var dt = new Date(d.occurredAt);
            var tl = lines(d.title, F.t, TXT_W);
            var cl = U.trim(d.content || '') ? lines(d.content, F.c, TXT_W) : [];
            var res = U.trim(d.result || '');
            var rl = res ? lines('收获：' + res, F.c, TXT_W - 18) : [];
            var cat = Store.category(d.categoryId);
            var col = cat ? (cat.color || global.themeColor(cat.name)) : '#a37e49';
            var topic = (cat && U.trim(cat.name)) || '未归类';      /* 主题：日期条最右侧胶囊，始终有名称 */
            var loc = displayLoc(d.location);                        /* 地点：日期后面显示「城市 + 地点名称」，剥掉国别，没填给占位 */
            /* 卡片三行：第一行日期条（日期 · 地点 · 主题），第二行标题+内容，第三行收获 */
            var h = 86 + tl.length * 30 + (cl.length ? 10 + cl.length * 25 : 0) + (rl.length ? 34 + rl.length * 25 : 0);
            return { d: d, day: dt.getDate(), tl: tl, cl: cl, col: col, topic: topic, loc: loc, rl: rl, h: Math.max(h, 116) };
          });
          return { key: mk, label: (parseInt(mk, 10) || 1) + ' 月', items: items };
        });
        return { y: yr, months: months };
      });

      /* 先算好每块位置，保证绘制高度精确一致 */
      var y = 212;
      groups.forEach(function (g) {
        g.top = y;
        y += 62;
        g.months.forEach(function (m) {
          m.top = y;
          y += 48;
          m.items.forEach(function (it) { it.top = y; y += it.h + 18; });
          y += 12;
        });
        y += 14;
      });
      var H = y + 74;

      var cv = document.createElement('canvas');
      var sc = 3;
      if (H * sc > 7600) sc = Math.max(1, 7600 / H);
      cv.width = Math.round(W * sc);
      cv.height = Math.round(H * sc);
      var ctx = cv.getContext('2d');
      ctx.scale(sc, sc);
      ctx.textBaseline = 'top';

      /* 暖色纸张底 + 淡装饰 */
      var bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#fdfbf6');
      bg.addColorStop(0.55, '#faf6ee');
      bg.addColorStop(1, '#f3ecdf');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      /* 封面标题区（右上角统计与装饰圆已按需求移除，避免与副标题重复） */
      ctx.fillStyle = '#26211b';
      ctx.font = F.title;
      ctx.fillText(o.title, PAD, 58);
      ctx.fillStyle = '#8b8173';
      ctx.font = F.sub;
      ctx.fillText(o.subtitle, PAD, 112);
      /* 身份徽标：单/多身份都排在副标题下方，多个身份横向依次排列 */
      if (pids.length) {
        var bx = PAD;
        pids.forEach(function (pid) {
          var idText = '身份 · ' + (profileName(pid) || '我的身份');
          ctx.font = F.id;
          var pw = ctx.measureText(idText).width + 32;
          if (bx + pw > W - PAD) { bx = PAD; }
          ctx.fillStyle = '#f2e8d6';
          roundRect(ctx, bx, 142, pw, 28, 14);
          ctx.fill();
          ctx.fillStyle = '#a37e49';
          ctx.fillText(idText, bx + 16, 148);
          bx += pw + 10;
        });
      }
      ctx.strokeStyle = '#e5dac7';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(PAD, 190); ctx.lineTo(W - PAD, 190); ctx.stroke();

      groups.forEach(function (g) {
        var yearTop = g.top;
        var lastMonth = g.months[g.months.length - 1];
        var lastItem = lastMonth.items[lastMonth.items.length - 1];
        var axisBottom = lastItem.top + lastItem.h;

        /* 年份主线（贯穿整年） */
        ctx.strokeStyle = '#e5d8bf';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(AXIS_X, yearTop + 18); ctx.lineTo(AXIS_X, axisBottom); ctx.stroke();

        /* 年份节点（双环） */
        ctx.fillStyle = '#fffdf8';
        ctx.strokeStyle = '#b08a52';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(AXIS_X, yearTop + 9, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#b08a52';
        ctx.beginPath(); ctx.arc(AXIS_X, yearTop + 9, 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#7a5426';
        ctx.font = F.year;
        var yl = g.y + ' 年';
        var yw = ctx.measureText(yl).width;
        ctx.fillText(yl, CARD_X, yearTop - 4);
        ctx.fillStyle = '#a09585';
        ctx.font = F.cnt;
        ctx.fillText(g.months.reduce(function (n, m) { return n + m.items.length; }, 0) + ' 件事', CARD_X + yw + 20, yearTop + 9);

        /* 月份：第二级 */
        g.months.forEach(function (m) {
          var mt = m.top;
          ctx.fillStyle = '#fffdf8';
          ctx.strokeStyle = '#c7ab7d';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(AXIS_X, mt + 9, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = '#eadfcb';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(AXIS_X + 10, mt + 9); ctx.lineTo(CARD_X - 4, mt + 9); ctx.stroke();
          ctx.fillStyle = '#a97c3f';
          ctx.font = F.month;
          var mw = ctx.measureText(m.label).width;
          ctx.fillText(m.label, CARD_X, mt - 3);
          ctx.fillStyle = '#a09585';
          ctx.font = F.cnt;
          ctx.fillText(m.items.length + ' 件事', CARD_X + mw + 16, mt + 6);

          /* 日期卡片：第三级 */
          m.items.forEach(function (it) {
            var itop = it.top, mid = itop + it.h / 2;
            /* 时间轴节点固定金色，与正文标签的主题色圆点区分开 */
            ctx.fillStyle = '#b08a52';
            ctx.beginPath(); ctx.arc(AXIS_X, mid, 4.5, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#eadfcb';
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(AXIS_X + 10, mid); ctx.lineTo(CARD_X - 4, mid); ctx.stroke();

            ctx.save();
            ctx.shadowColor = 'rgba(92,71,40,.13)';
            ctx.shadowBlur = 20;
            ctx.shadowOffsetY = 6;
            ctx.fillStyle = '#ffffff';
            roundRect(ctx, CARD_X, itop, CARD_W, it.h, 16);
            ctx.fill();
            ctx.restore();
            ctx.strokeStyle = '#efe7d9';
            ctx.lineWidth = 1;
            roundRect(ctx, CARD_X + 0.5, itop + 0.5, CARD_W - 1, it.h - 1, 16);
            ctx.stroke();

            /* 第一行：棕色日期条 —— 左边日期+地点，主题胶囊固定在最右侧 */
            ctx.save();
            roundRect(ctx, CARD_X + 1, itop + 1, CARD_W - 2, 54, 16);
            ctx.clip();
            ctx.fillStyle = '#f7eedd';
            ctx.fillRect(CARD_X + 1, itop + 1, CARD_W - 2, 54);
            ctx.restore();
            ctx.strokeStyle = '#eadfc9';
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(CARD_X + 2, itop + 55); ctx.lineTo(CARD_X + CARD_W - 2, itop + 55); ctx.stroke();
            ctx.textBaseline = 'middle';

            var dateY = itop + 28;

            /* 主题胶囊（最右）：主题色淡底 + 同色文字 + 小圆点 */
            var pillX = CARD_X + CARD_W - 16;
            if (it.topic) {
              ctx.font = F.tag;
              var pillW = Math.min(ctx.measureText(it.topic).width + 34, CARD_W * 0.34);
              pillX = CARD_X + CARD_W - 16 - pillW;
              ctx.fillStyle = tint(it.col, 0.13);
              roundRect(ctx, pillX, dateY - 13, pillW, 26, 13); ctx.fill();
              ctx.strokeStyle = tint(it.col, 0.3);
              ctx.lineWidth = 1;
              roundRect(ctx, pillX + 0.5, dateY - 12.5, pillW - 1, 25, 13); ctx.stroke();
              ctx.fillStyle = it.col;
              ctx.beginPath(); ctx.arc(pillX + 13, dateY, 3.2, 0, Math.PI * 2); ctx.fill();
              ctx.fillText(fitText(ctx, it.topic, pillW - 32), pillX + 22, dateY);
            }

            /* 日期 + 地点（左侧） */
            ctx.fillStyle = '#8c5a24';
            ctx.font = F.day;
            var dayText = it.day + ' 日';
            ctx.fillText(dayText, CARD_X + 26, dateY);
            var cx = CARD_X + 26 + ctx.measureText(dayText).width + 14;
            ctx.font = F.tag;
            if (it.loc && it.loc !== '未填地点') {
              ctx.fillStyle = '#9a8b74';
              var locTxt = fitText(ctx, it.loc, pillX - 16 - cx);
              if (locTxt) ctx.fillText(locTxt, cx, dateY);
            }

            /* 第二行：白色正文区，放标题和内容 */
            ctx.textBaseline = 'top';
            var tty = itop + 70;
            ctx.fillStyle = '#28231d';
            ctx.font = F.t;
            it.tl.forEach(function (ln) { ctx.fillText(ln, TXT_X, tty); tty += 30; });
            if (it.cl.length) {
              tty += 10;
              ctx.fillStyle = '#62594c';
              ctx.font = F.c;
              it.cl.forEach(function (ln) { ctx.fillText(ln, TXT_X, tty); tty += 25; });
            }

            /* 第三行：收获（暖底色块 + 左侧竖条） */
            if (it.rl.length) {
              var ry = tty + 12;
              var bh = it.rl.length * 25 + 12;
              ctx.fillStyle = '#fbf4e6';
              roundRect(ctx, TXT_X - 10, ry - 6, TXT_W + 20, bh, 9); ctx.fill();
              ctx.fillStyle = '#d9b782';
              ctx.fillRect(TXT_X - 10, ry - 6, 3, bh);
              ctx.fillStyle = '#75552c';
              ctx.font = F.c;
              var ry2 = ry;
              it.rl.forEach(function (ln) { ctx.fillText(ln, TXT_X + 2, ry2); ry2 += 25; });
            }
          });
        });
      });

      /* 页脚 */
      ctx.strokeStyle = '#e5dac7';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(PAD, H - 66); ctx.lineTo(W - PAD, H - 66); ctx.stroke();
      ctx.fillStyle = '#a39a8c';
      ctx.font = F.foot;
      ctx.fillText('共 ' + o.deeds.length + ' 件事  ·  由 ' + (db.meta.appName || '浮生记') + ' 整理', PAD, H - 46);
      ctx.textAlign = 'right';
      ctx.fillText('时间树 · ' + (new Date()).getFullYear(), W - PAD, H - 46);
      ctx.textAlign = 'left';

      return cv;
    } catch (e) {
      U.toast('时间树生成失败：' + e.message, 'err');
      return null;
    }
  }

  /* 十六进制颜色 → 带透明度的 rgba，用于主题胶囊的淡底/描边 */
  function tint(hex, a) {
    var s = String(hex || '').replace('#', '');
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    if (s.length !== 6) return 'rgba(163,126,73,' + a + ')';
    var r = parseInt(s.slice(0, 2), 16), g = parseInt(s.slice(2, 4), 16), b = parseInt(s.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  /* 单行文字按最大宽度截断（超出加省略号），用于日期条里挤在一起的地点/身份 */
  function fitText(ctx, text, maxW) {
    text = String(text || '');
    if (!text || maxW <= 14) return '';
    if (ctx.measureText(text).width <= maxW) return text;
    var s = text;
    while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return s + '…';
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
})(window);
