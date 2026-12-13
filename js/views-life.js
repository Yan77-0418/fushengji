/* 人物 / 主题与标签 / 材料 / 年谱与故事 / 设置 */
(function (global) {
  'use strict';
  var Views = global.Views || (global.Views = {});
  var A = U.Actions;
  /* 空动作：给卡片内的换色控件占位，点它时命中本动作，不冒泡触发卡片的 openTheme 跳转 */
  A.noop = function () { };
  function appName() { return (Store.db().meta && Store.db().meta.appName) || '浮生记'; }

  /* 主题排序：偏好存本机；自定义模式可拖动卡片调整顺序 */
  var SORT_KEY = 'fs_theme_sort';
  var sortMode = 'custom';
  try { sortMode = localStorage.getItem(SORT_KEY) || 'custom'; } catch (e) {}
  var draggingId = null;
  function clearDragMarks() {
    var marked = document.querySelectorAll('.cat-dragging,.cat-drop-target');
    for (var i = 0; i < marked.length; i++) marked[i].classList.remove('cat-dragging', 'cat-drop-target');
  }
  document.addEventListener('dragstart', function (e) {
    if (sortMode !== 'custom' || !e.target || !e.target.closest) return;
    var card = e.target.closest('.cat-card[data-id]');
    if (!card) return;
    draggingId = card.getAttribute('data-id');
    card.classList.add('cat-dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', draggingId);
    }
  });
  document.addEventListener('dragover', function (e) {
    if (!draggingId || !e.target || !e.target.closest) return;
    var card = e.target.closest('.cat-card[data-id]');
    if (!card || card.getAttribute('data-id') === draggingId) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    card.classList.add('cat-drop-target');
  });
  document.addEventListener('dragleave', function (e) {
    if (!e.target || !e.target.closest) return;
    var card = e.target.closest('.cat-card[data-id]');
    if (card) card.classList.remove('cat-drop-target');
  });
  document.addEventListener('drop', function (e) {
    if (!draggingId || !e.target || !e.target.closest) return;
    var card = e.target.closest('.cat-card[data-id]');
    if (!card) return;
    e.preventDefault();
    var fromId = draggingId, toId = card.getAttribute('data-id');
    draggingId = null; clearDragMarks();
    if (toId === fromId) return;
    var all = Store.db().categories, fi = -1, ti = -1;
    all.forEach(function (c, i) {
      if (c.id === fromId) fi = i;
      if (c.id === toId) ti = i;
    });
    if (fi < 0 || ti < 0) return;
    var item = all.splice(fi, 1)[0];
    all.splice(ti, 0, item);
    all.forEach(function (c, i) { c.sort = i + 1; });
    Store.persist();
    U.toast('顺序已保存', 'ok');
    global.reRender();
  });
  document.addEventListener('dragend', function () { draggingId = null; clearDragMarks(); });

  /* ==================== 年谱生成器 ==================== */
  var Chronicle = {};
  global.Chronicle = Chronicle;

  Chronicle.build = function (opt) {
    var list = opt.deeds.slice().sort(function (a, b) { return new Date(a.occurredAt) - new Date(b.occurredAt); });
    var years = U.uniq(list.map(function (d) { return String(d.occurredAt).slice(0, 4); }));
    var body = years.map(function (y) {
      var items = list.filter(function (d) { return String(d.occurredAt).slice(0, 4) === y; });
      return '<h2 style="font-size:14pt;margin:16pt 0 6pt;padding-bottom:4pt;border-bottom:1px solid #ccc">' + U.esc(y) + ' 年</h2>' +
        items.map(function (d) {
          var dt = new Date(d.occurredAt);
          var md = (dt.getMonth() + 1) + '.' + dt.getDate();
          var assets = (d.attachmentIds || []).map(function (i) {
            var a = U.pick(Store.db().assets, function (x) { return x.id === i; });
            return a ? a.name : '';
          }).filter(Boolean);
          return '<p style="margin:8pt 0 2pt"><b>' + md + '　' + U.esc(d.title) + '</b>' +
            (d.location ? '<span style="color:#666;font-size:9pt">　（' + U.esc(d.location) + '）</span>' : '') + '</p>' +
            '<p style="margin:0 0 4pt;text-indent:2em">' + U.esc(d.content) + '</p>' +
            (d.result ? '<p style="margin:0 0 4pt;text-indent:2em;color:#444">收获：' + U.esc(d.result) + '</p>' : '') +
            (assets.length ? '<p style="margin:0 0 8pt;font-size:9pt;color:#888">佐证：' + U.esc(assets.join('；')) + '</p>' : '');
        }).join('');
    }).join('');

    return '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
      '<head><meta charset="utf-8"><title>' + U.esc(opt.title) + '</title>' +
      '<style>body{font-family:"宋体",serif;font-size:11pt;line-height:1.7}h1{text-align:center;font-size:20pt}h2{font-family:"黑体",sans-serif}p{margin:0 0 6pt}</style>' +
      '</head><body>' +
      '<h1>' + U.esc(opt.title) + '</h1>' +
      '<p style="text-align:center;color:#555;font-size:10pt">' + U.esc(opt.subtitle || '') + '</p>' +
      (opt.intro ? '<p style="text-indent:2em;margin:14pt 0">' + U.esc(opt.intro) + '</p>' : '') +
      body +
      '<p style="margin-top:18pt;font-size:9pt;color:#888;text-align:center">共 ' + list.length + ' 件事 · 由 ' + U.esc(appName()) + ' 整理生成</p>' +
      '</body></html>';
  };

  Chronicle.timelinePage = function (opt) {
    var list = opt.deeds.slice().sort(function (a, b) { return new Date(a.occurredAt) - new Date(b.occurredAt); });
    var years = U.uniq(list.map(function (d) { return String(d.occurredAt).slice(0, 4); }));
    var cards = years.map(function (y) {
      var items = list.filter(function (d) { return String(d.occurredAt).slice(0, 4) === y; });
      return '<div class="yr-block"><div class="yr-tag">' + y + '</div>' +
        items.map(function (d) {
          var dt = new Date(d.occurredAt);
          var cat = Store.category(d.categoryId);
          var col = global.themeColor(cat ? cat.name : '');
          return '<div class="ev" style="border-left-color:' + col + '">' +
            '<div class="ev-d">' + (dt.getMonth() + 1) + '月' + dt.getDate() + '日' + (d.location ? ' · ' + U.esc(d.location) : '') + '</div>' +
            '<div class="ev-t">' + U.esc(d.title) + '</div>' +
            '<div class="ev-c">' + U.hlPersons(d.content, (d.subjectIds || []).map(Store.subjectName), { nl: true }) + '</div>' +
            (d.result ? '<div class="ev-r">收获：' + U.esc(d.result) + '</div>' : '') +
            (cat ? '<div class="ev-tag">' + U.esc(cat.name) + '</div>' : '') +
            '</div>';
        }).join('') + '</div>';
    }).join('');

    return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + U.esc(opt.title) + '</title><style>' +
      'body{margin:0;background:#f6f4f0;color:#2a2a2a;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}' +
      '.wrap{max-width:640px;margin:0 auto;padding:28px 18px 60px}' +
      '.hero{text-align:center;padding:20px 0 26px}.hero h1{font-size:24px;margin:0}' +
      '.hero p{color:#8a8175;font-size:13px;margin:6px 0 0}' +
      '.yr-block{position:relative;padding-left:60px;margin-bottom:8px}' +
      '.yr-tag{position:absolute;left:0;top:6px;font-size:13px;font-weight:700;color:#a08a6a;background:#efe9df;border-radius:14px;padding:2px 10px}' +
      '.ev{background:#fff;border-left:3px solid #1b58c4;border-radius:8px;padding:12px 14px;margin-bottom:10px;box-shadow:0 1px 3px rgba(0,0,0,.06)}' +
      '.ev-d{font-size:12px;color:#a08a6a}.ev-t{font-size:15px;font-weight:700;margin:3px 0 5px}' +
      '.ev-c{font-size:14px;line-height:1.8}.ev-r{margin-top:6px;font-size:13px;background:#faf7f2;padding:7px 9px;border-radius:6px;color:#5c5347}' +
      '.ev-tag{display:inline-block;margin-top:7px;font-size:11px;background:#f0ece4;color:#8a8175;border-radius:10px;padding:2px 9px}' +
      '.foot{text-align:center;color:#a89e90;font-size:12px;margin-top:26px}' +
      '</style></head><body><div class="wrap">' +
      '<div class="hero"><h1>' + U.esc(opt.title) + '</h1><p>' + U.esc(opt.subtitle || '') + '</p>' +
      (opt.intro ? '<p style="margin-top:10px">' + U.esc(opt.intro) + '</p>' : '') + '</div>' +
      cards +
      '<div class="foot">共 ' + list.length + ' 件事 · 由 ' + U.esc(appName()) + ' 整理</div>' +
      '</div></body></html>';
  };

  /* ==================== 人物 ==================== */
  /* ---------- 关系网：共同出现（自动）+ 手动标注的关系 ---------- */
  function graphData() {
    var db = Store.db();                     /* 关系网看全量，跨身份也能分析 */
    var persons = db.subjects.filter(function (s) { return s.type === 'person'; });
    var byId = {};
    persons.forEach(function (p) { byId[p.id] = p; });
    var cnt = {}, pair = {}, pcat = {}, pairCat = {};
    var pdeeds = {}, pairDeeds = {};
    function bump(map, key, name) {
      if (!name) return;
      map[key] = map[key] || {};
      map[key][name] = (map[key][name] || 0) + 1;
    }
    db.deeds.forEach(function (d) {
      var ids = (d.subjectIds || []).filter(function (id) { return byId[id]; });
      var cname = Store.categoryName(d.categoryId) || '';
      ids.forEach(function (id) {
        cnt[id] = (cnt[id] || 0) + 1;
        bump(pcat, id, cname);
        (pdeeds[id] = pdeeds[id] || []).push(d);
      });
      for (var i = 0; i < ids.length; i++) {
        for (var j = i + 1; j < ids.length; j++) {
          var k = ids[i] < ids[j] ? ids[i] + '|' + ids[j] : ids[j] + '|' + ids[i];
          pair[k] = (pair[k] || 0) + 1;
          bump(pairCat, k, cname);
          (pairDeeds[k] = pairDeeds[k] || []).push(d);
        }
      }
    });
    var rels = (db.relations || []).filter(function (r) { return byId[r.from] && byId[r.to]; });
    return {
      persons: persons, byId: byId, cnt: cnt, pair: pair, rels: rels,
      pcat: pcat, pairCat: pairCat, pdeeds: pdeeds, pairDeeds: pairDeeds
    };
  }

  function byTimeDesc(a, b) { return new Date(b.occurredAt || 0) - new Date(a.occurredAt || 0); }
  function yearOf(d) { return String((d && d.occurredAt) || '').slice(0, 4); }

  /* 中心辐射布局：参与最多的人居中，其余围绕一圈 —— 比所有人平铺一圈更像"关系网" */
  function graphView(g, sel) {
    var nodes = g.persons.slice().slice(0, 10);
    if (!nodes.length) return '';
    var W = 760, H = 380, cx = W / 2, cy = H / 2;

    function strength(id) {
      var s = 0;
      Object.keys(g.pair).forEach(function (k) {
        var a = k.split('|'); if (a[0] === id || a[1] === id) s += g.pair[k];
      });
      g.rels.forEach(function (r) { if (r.from === id || r.to === id) s += 2; });
      return s;
    }
    nodes.sort(function (a, b) {
      var sa = (g.cnt[a.id] || 0) + strength(a.id) * 3;
      var sb = (g.cnt[b.id] || 0) + strength(b.id) * 3;
      return sb - sa;
    });

    var hub = nodes[0], rest = nodes.slice(1);
    var R = Math.min(W, H) / 2 - 68;
    var pos = {};
    pos[hub.id] = { x: cx, y: cy };
    rest.forEach(function (p, i) {
      var a = -Math.PI / 2 + i * (2 * Math.PI / rest.length);
      pos[p.id] = { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) };
    });

    function rad(id) {
      var r = 20 + Math.sqrt(g.cnt[id] || 0) * 2.1;
      if (id === hub.id) r += 3;
      return Math.min(r, 34);
    }
    function linked(a, b) {
      if (g.pair[[a, b].sort().join('|')]) return true;
      return g.rels.some(function (x) { return (x.from === a && x.to === b) || (x.to === a && x.from === b); });
    }

    /* 底纹：两圈淡环，让图有"网"的底盘 */
    var bg = '<circle cx="' + cx + '" cy="' + cy + '" r="' + (R * 0.62).toFixed(0) + '" fill="none" stroke="rgba(122,146,98,.10)" stroke-dasharray="3 6"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + R.toFixed(0) + '" fill="none" stroke="rgba(122,146,98,.13)" stroke-dasharray="3 6"/>';

    var edges = '';
    Object.keys(g.pair).forEach(function (k) {
      var ids = k.split('|'), a = pos[ids[0]], b = pos[ids[1]], w = g.pair[k];
      if (!a || !b) return;
      var on = sel && (sel === ids[0] || sel === ids[1]);
      edges += '<line x1="' + a.x.toFixed(1) + '" y1="' + a.y.toFixed(1) + '" x2="' + b.x.toFixed(1) + '" y2="' + b.y.toFixed(1) + '"' +
        ' stroke="' + (on ? '#3f7d5c' : '#9fae9b') + '" stroke-linecap="round"' +
        ' stroke-width="' + (1.4 + Math.min(w, 5) * 0.8).toFixed(1) + '"' +
        ' opacity="' + (sel ? (on ? .9 : .14) : .5) + '"/>';
    });
    g.rels.forEach(function (r) {
      var a = pos[r.from], b = pos[r.to];
      if (!a || !b) return;
      var on = sel && (sel === r.from || sel === r.to);
      edges += '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '"' +
        ' stroke="#b06a00" stroke-width="2" stroke-dasharray="6 5" stroke-linecap="round"' +
        ' opacity="' + (sel ? (on ? .95 : .1) : .55) + '"/>';
    });

    var nodesHtml = '';
    nodes.forEach(function (p) {
      var pt = pos[p.id], r = rad(p.id), on = sel === p.id;
      var dim = sel && !on && !linked(sel, p.id);
      var nm = String(p.name || '');
      var label = nm.length > 4 ? nm.slice(0, 4) : nm;
      var fs = r >= 30 ? 13.5 : (r >= 26 ? 12.5 : 11.5);
      nodesHtml += '<g class="rg-node" data-act="pickPerson" data-id="' + p.id + '" style="cursor:pointer" opacity="' + (dim ? .32 : 1) + '">' +
        '<circle cx="' + pt.x.toFixed(1) + '" cy="' + pt.y.toFixed(1) + '" r="' + (r + 5).toFixed(1) + '"' +
        ' fill="' + (on ? 'rgba(63,125,92,.16)' : 'rgba(63,125,92,.06)') + '"/>' +
        '<circle cx="' + pt.x.toFixed(1) + '" cy="' + pt.y.toFixed(1) + '" r="' + r.toFixed(1) + '"' +
        ' fill="' + (on ? '#3f7d5c' : '#eef4ef') + '" stroke="' + (on ? '#2c5c43' : '#b6cbbd') + '" stroke-width="2"/>' +
        '<text x="' + pt.x.toFixed(1) + '" y="' + (pt.y + fs * 0.36).toFixed(1) + '" text-anchor="middle"' +
        ' font-size="' + fs + '" font-weight="700" letter-spacing=".5"' +
        ' fill="' + (on ? '#fff' : '#2c5c43') + '">' + U.esc(label) + '</text>' +
        '<title>' + U.esc(nm + ' · ' + (g.cnt[p.id] || 0) + ' 件事') + '</title>' +
        '</g>';
    });

    return '<svg class="rg-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="人物关系网">' +
      bg + edges + nodesHtml + '</svg>';
  }

  function graphSide(g, sel, q) {
    q = String(q || '').trim().toLowerCase();
    function hit(parts) {
      if (!q) return true;
      return parts.filter(Boolean).join(' ').toLowerCase().indexOf(q) >= 0;
    }
    var pu = global.AppState.ui.people || (global.AppState.ui.people = { sel: '' });
    var exp = pu.expand || (pu.expand = {});

    function evLine(d) {
      return '<span class="rg-ev" data-act="openDeed" data-id="' + d.id + '">' +
        '<i>' + yearOf(d) + '</i><b>' + U.esc(d.title) + '</b></span>';
    }

    var head = '';
    if (sel && g.byId[sel]) {
      var map = g.pcat[sel] || {};
      var tagNames = Object.keys(map).sort(function (a, b) { return map[b] - map[a]; });
      var tagHtml = tagNames.map(function (name) {
        var col = global.themeColor(name);
        return '<span class="rg-tag" style="background:' + col + '1f;border-color:' + col + '55;color:' + col + '">' +
          U.esc(name) + (map[name] > 1 ? ' ' + map[name] : '') + '</span>';
      }).join('');
      var mine = (g.pdeeds[sel] || []).slice().sort(byTimeDesc).filter(function (d) {
        return hit([d.title, yearOf(d), Store.categoryName(d.categoryId)]);
      });
      var evLimit = exp.ev ? mine.length : 5;
      head = '<div class="rg-person">' +
        '<div class="rg-cur"><b>' + U.esc(g.byId[sel].name) + '</b><span>' +
        (g.cnt[sel] || 0) + ' 件事 · ' + (g.pair ? Object.keys(g.pair).filter(function (k) { return k.indexOf(sel) >= 0; }).length : 0) + ' 位相关的人</span></div>' +
        '<div class="rg-sub-hd">涉及主题<i class="rg-count">' + tagNames.length + '</i></div>' +
        (tagNames.length
          ? '<div class="rg-tagwrap">' +
              (tagNames.length > 4 ? '<span class="rg-arrow" data-act="rgScroll" data-dir="-1" title="往前">‹</span>' : '') +
              '<div class="rg-tagrow">' + tagHtml + '</div>' +
              (tagNames.length > 4 ? '<span class="rg-arrow" data-act="rgScroll" data-dir="1" title="往后">›</span>' : '') +
            '</div>'
          : '<div class="rg-tags"><span class="rg-none">还没有归到主题的事</span></div>') +
        '<div class="rg-sub-hd">相关事件<i class="rg-count">' + mine.length + '</i></div>' +
        '<div class="rg-events">' + (mine.length
          ? mine.slice(0, evLimit).map(evLine).join('')
          : '<span class="rg-none">' + (q ? '没有匹配的事件' : '还没有参与任何事件') + '</span>') + '</div>' +
        (mine.length > 5
          ? '<div class="rg-more" data-act="rgExpand" data-kind="ev">' + (exp.ev ? '收起' : '展开全部 ' + mine.length + ' 件') + '</div>'
          : '') +
        '</div>';
    }

    var items = [];
    g.pair && Object.keys(g.pair).forEach(function (k) {
      var ids = k.split('|');
      if (sel && ids[0] !== sel && ids[1] !== sel) return;
      var cats = Object.keys(g.pairCat[k] || {});
      var pds = (g.pairDeeds[k] || []).slice().sort(byTimeDesc);
      if (!hit([(g.byId[ids[0]] || {}).name, (g.byId[ids[1]] || {}).name, cats.join(' '),
                pds.map(function (d) { return d.title; }).join(' ')])) return;
      items.push({
        w: g.pair[k], kind: 'co',
        txt: (g.byId[ids[0]] || {}).name + ' ↔ ' + (g.byId[ids[1]] || {}).name,
        sub: '共同出现在 ' + g.pair[k] + ' 件事里' + (cats.length ? ' · ' + cats.slice(0, 3).join('、') : ''),
        deeds: pds.slice(0, 3)
      });
    });
    g.rels.forEach(function (r) {
      if (sel && r.from !== sel && r.to !== sel) return;
      var na = (g.byId[r.from] || {}).name, nb = (g.byId[r.to] || {}).name;
      if (!hit([na, nb, r.label, r.note])) return;
      items.push({
        w: 99, kind: 'rel', txt: na + ' — ' + nb,
        sub: (r.label || '关系') + (r.note ? ' · ' + r.note : ''), deeds: []
      });
    });
    items.sort(function (a, b) { return b.w - a.w; });

    var body;
    if (!items.length) {
      body = '<div class="rg-side-empty">' +
        (q ? '没有找到与「' + U.esc(q) + '」相关的人物或事件。'
           : '还没有连线。<br>同一件事里勾上两个以上的人，他们之间就会连起来；也可以点右上角「＋ 建立关系」手动标注师徒、父子之类的联系。') +
        '</div>';
    } else {
      var shown = exp.rel ? items : items.slice(0, 4);
      body = '<div class="rg-sub-hd">' + (sel ? '与他人的关系' : '全部关系') + '<i class="rg-count">' + items.length + '</i></div>' +
        '<div class="rg-list">' + shown.map(function (it) {
          return '<div class="rg-item ' + it.kind + '"><b>' + U.esc(it.txt) + '</b><span>' + U.esc(it.sub) + '</span>' +
            (it.deeds && it.deeds.length ? '<div class="rg-events">' + it.deeds.map(evLine).join('') + '</div>' : '') +
            '</div>';
        }).join('') + '</div>' +
        (items.length > 4
          ? '<div class="rg-more" data-act="rgExpand" data-kind="rel">' + (exp.rel ? '收起' : '展开全部 ' + items.length + ' 条') + '</div>'
          : '');
    }
    return head + body;
  }

  /* 人物 = 事件涉及的人：按「参与了多少件事」聚合，可以给每个人补一段说明 */
  Views.people = function () {
    var db = Store.view();
    var all = Store.db().subjects.filter(function (s) { return s.type === 'person'; });
    var rows = all.map(function (s) {
      var ds = Store.deedsOfSubject(s.id).filter(function (d) {
        return (d.profileId || Store.currentProfileId()) === Store.currentProfileId();
      });
      return { s: s, ds: ds, years: U.uniq(ds.map(function (d) { return String(d.occurredAt).slice(0, 4); })) };
    }).sort(function (a, b) { return b.ds.length - a.ds.length; });

    var inEvents = rows.filter(function (r) { return r.ds.length; });
    var idle = rows.filter(function (r) { return !r.ds.length; });

    var curP = Store.currentProfile();
    var html = '<div class="pp-bar">' +
      '<div class="pp-bar-lead"><b>事件涉及的人物</b>' +
        '<span>这些人在「' + U.esc(curP.name) + '」的事迹里出现过 · ' + inEvents.length + ' 位参与过 ' + db.deeds.length + ' 件事</span></div>' +
      '<span class="spacer"></span>' +
      '<button class="btn btn-primary btn-sm" data-act="newSubject">＋ 添加人物</button></div>';

    /* 关系网 */
    var g = graphData();
    var pu = global.AppState.ui.people || (global.AppState.ui.people = { sel: '' });
    if (pu.sel && !g.byId[pu.sel]) pu.sel = '';
    if (g.persons.length) {
      html += '<div class="rg-card">' +
        '<div class="rg-hd"><b>人物关系网</b>' +
          '<span>同件事里的人自动连线，粗细=共同经历件数；虚线是手动标注的关系</span>' +
          '<span class="spacer"></span>' +
          (pu.sel ? '<button class="btn btn-sm btn-ghost" data-act="pickPerson" data-id="">看全部</button>' : '') +
          '<button class="btn btn-sm" data-act="newRelation">＋ 建立关系</button>' +
        '</div>' +
        '<div class="rg-body">' +
          '<div class="rg-canvas">' + graphView(g, pu.sel) + '</div>' +
          '<div class="rg-panel">' +
            '<div class="rg-search">' +
              '<input id="rgQ" placeholder="" value="' + U.esc(pu.q || '') + '" data-input="rgSearch">' +
              (pu.q ? '<span class="rg-clear" data-act="rgClear" title="清空搜索">×</span>' : '') +
            '</div>' +
            (pu.sel ? '' : '<div class="rg-sel">点一个圆点，单独看他的主题与关系</div>') +
            graphSide(g, pu.sel, pu.q) +
          '</div>' +
        '</div>' +
      '</div>';
    }

    function personCard(r) {
      var s = r.s, ds = r.ds;
      var roles = String(s.title || '').split(/[、，,;；/]+/).map(function (t) { return U.trim(t); }).filter(Boolean);
      var roleTags = roles.map(function (t) { return '<span class="tag">' + U.esc(t) + '</span>'; }).join('');
      if (s.org) roleTags += '<span class="tag">' + U.esc(s.org) + '</span>';
      var span = r.years.length
        ? (r.years[0] === r.years[r.years.length - 1] ? r.years[0] : r.years[0] + '—' + r.years[r.years.length - 1])
        : '';
      var recent = ds.slice().sort(function (a, b) { return new Date(b.occurredAt) - new Date(a.occurredAt); })[0];
      return '<div class="pp-card' + (ds.length ? '' : ' idle') + '">' +
        '<div class="pp-hd">' + U.avatarOf(s, 'lg') +
          '<div class="pp-id"><div class="pp-nm">' + U.esc(s.name) + '</div>' +
          '<div class="chips" style="margin-top:4px">' + (roleTags || '<span class="muted small">未填身份</span>') + '</div></div>' +
          '<span class="pp-cnt">' + ds.length + ' 件事</span>' +
        '</div>' +
        (s.intro
          ? '<div class="pp-note">' + U.esc(s.intro) + '</div>'
          : '<div class="pp-note empty">还没有说明 —— 可以写他是谁、怎么出现在这些事里。<span class="pp-note-add" data-act="editSubject" data-id="' + s.id + '">＋ 添加说明</span></div>') +
        '<div class="pp-ft">' +
          (span ? '<span class="pp-span">' + U.esc(span) + '</span>' : '<span class="pp-span">尚未出现在事件中</span>') +
          (recent ? '<span class="pp-recent" title="' + U.esc(recent.title) + '">最近 · ' + U.esc(recent.title) + '</span>' : '') +
          '<span class="spacer"></span>' +
          (ds.length ? '<button class="btn btn-sm btn-ghost" data-act="gotoTree" data-id="' + s.id + '">相关事件</button>' : '') +
          '<button class="btn btn-sm btn-ghost" data-act="editSubject" data-id="' + s.id + '">编辑</button>' +
        '</div>' +
      '</div>';
    }

    if (!rows.length) {
      return html + '<div class="card"><div class="empty"><span class="ico">👥</span>' +
        '还没有人物。记一件事时在「人物」里勾上相关的人，他们就会出现在这里。</div></div>';
    }
    html += '<div class="pp-grid">' + inEvents.map(personCard).join('') + '</div>';
    if (idle.length) {
      html += '<div class="pp-sep"><span>还没出现在事件里（' + idle.length + '）</span></div>' +
        '<div class="pp-grid">' + idle.map(personCard).join('') + '</div>';
    }
    return html;
  };

  A.gotoTree = function (el, ds) {
    var u = global.AppState.ui.tree || (global.AppState.ui.tree = {});
    u.person = ds.id;
    global.go('#/tree');
  };

  A.newSubject = function () { subjectForm(null); };
  A.editSubject = function (el, ds) { subjectForm(Store.subject(ds.id)); };

  /* 关系网：点圆点聚焦某个人 */
  A.pickPerson = function (el, ds) {
    var pu = global.AppState.ui.people || (global.AppState.ui.people = { sel: '' });
    pu.sel = (ds.id && pu.sel !== ds.id) ? ds.id : '';
    global.reRender();
  };

  /* 关系网侧栏：搜索 / 清空 / 展开更多 / 主题横向滚动 */
  A.rgSearch = function (el) {
    var pu = global.AppState.ui.people || (global.AppState.ui.people = { sel: '' });
    pu.q = el.value;
    global.reRender();
    var i = U.$('#rgQ');
    if (i) { i.focus(); try { i.setSelectionRange(i.value.length, i.value.length); } catch (e) { } }
  };
  A.rgClear = function () {
    var pu = global.AppState.ui.people || (global.AppState.ui.people = { sel: '' });
    pu.q = '';
    global.reRender();
  };
  A.rgExpand = function (el, ds) {
    var pu = global.AppState.ui.people || (global.AppState.ui.people = { sel: '' });
    pu.expand = pu.expand || {};
    pu.expand[ds.kind] = !pu.expand[ds.kind];
    global.reRender();
  };
  A.rgScroll = function (el, ds) {
    var row = U.$('.rg-tagrow');
    if (!row) return;
    var step = (parseInt(ds.dir, 10) || 1) * 220;
    if (row.scrollBy) { try { row.scrollBy({ left: step, behavior: 'smooth' }); } catch (e) { row.scrollLeft += step; } }
    else row.scrollLeft += step;
  };

  A.newRelation = function () {
    var persons = Store.db().subjects.filter(function (s) { return s.type === 'person'; });
    if (persons.length < 2) { U.toast('至少要有两个人物才能建立关系', 'warn'); return; }
    var opts = function () {
      return persons.map(function (p) {
        return '<option value="' + p.id + '">' + U.esc(p.name) + (p.title ? '（' + U.esc(p.title) + '）' : '') + '</option>';
      }).join('');
    };
    U.modal({
      title: '建立人物关系', narrow: true,
      body: '<div class="field"><label>人物 A</label><select id="relA">' + opts() + '</select></div>' +
        '<div class="field mt10"><label>人物 B</label><select id="relB">' + opts() + '</select></div>' +
        '<div class="field mt10"><label>关系</label><input id="relLabel" placeholder=""></div>' +
        '<div class="field mt10"><label>说明（选填）</label><textarea id="relNote" style="min-height:60px" placeholder=""></textarea></div>',
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        {
          text: '建立', cls: 'btn-primary', onClick: function (m) {
            var a = (U.$('#relA', m) || {}).value, b = (U.$('#relB', m) || {}).value;
            var label = U.trim((U.$('#relLabel', m) || {}).value);
            if (a === b) { U.toast('请选择两个不同的人', 'err'); return false; }
            if (!label) { U.toast('写一下是什么关系', 'err'); return false; }
            Store.addRelation({ from: a, to: b, label: label, note: (U.$('#relNote', m) || {}).value });
            U.toast('关系已加上', 'ok');
            global.reRender();
          }
        }
      ]
    });
    /* 第二个人默认选第 2 位，省一次点击 */
    setTimeout(function () {
      var selB = U.$('#relB');
      if (selB && persons[1]) selB.value = persons[1].id;
    }, 30);
  };

  function subjectForm(s) {
    var isNew = !s;
    s = s || { name: '', type: 'person', org: '', title: '', intro: '', avatar: '', status: 'active' };
    var body = '<div class="ava-pick">' +
      '<span class="ava-pick-prev" id="avaPrev">' + U.avatarOf(s, 'lg') + '</span>' +
      '<div class="ava-pick-btns">' +
        '<label class="btn btn-sm" for="avaFile">📷 上传图片</label>' +
        '<input type="file" id="avaFile" accept="image/*" data-change="subjAvaFile" style="display:none">' +
        '<button type="button" class="btn btn-sm btn-ghost" data-act="subjAvaReset">恢复默认</button>' +
        '<span class="small muted">选张照片当头像，自动裁圆；留空则显示姓名末两字</span>' +
      '</div>' +
      '<input type="hidden" name="avatar" value="' + U.esc(s.avatar || '') + '">' +
      '</div>' +
      '<div class="form-grid">' +
      global.uiField('姓名', '<input name="name" value="' + U.esc(s.name) + '" placeholder="">', true) +
      global.uiField('称谓 / 身份角色', '<input name="title" value="' + U.esc(s.title) + '" placeholder="">') +
      global.uiField('单位 / 归属', '<input name="org" value="' + U.esc(s.org) + '" placeholder="">') +
      global.uiField('说明', '<textarea name="intro" style="min-height:80px" placeholder="">' + U.esc(s.intro) + '</textarea>', false, true) +
      '</div>';
    U.modal({
      title: isNew ? '新增人物' : '编辑人物',
      body: body,
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        {
          text: isNew ? '创建' : '保存', cls: 'btn-primary', onClick: function (m) {
            var d = U.formData(m);
            if (!U.trim(d.name)) { U.toast('姓名不能为空', 'err'); return false; }
            if (isNew) {
              Store.insert('subjects', { name: d.name, type: 'person', org: d.org, title: d.title, intro: d.intro, avatar: d.avatar, status: 'active' });
              U.toast('人物已创建', 'ok');
            } else {
              Store.update('subjects', s.id, { name: d.name, org: d.org, title: d.title, intro: d.intro, avatar: d.avatar });
              U.toast('已保存', 'ok');
            }
            global.reRender();
          }
        }
      ]
    });
  }

  /* 头像上传：canvas 居中裁方 → 256px jpeg dataURL（省 localStorage 空间） */
  A.subjAvaFile = function (el) {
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
        if (url.length > 1600000) { U.toast('图片过大，请换一张小图或先压缩', 'err'); return; }
        var hidden = U.$('input[name="avatar"]');
        if (hidden) hidden.value = url;
        var prev = U.$('#avaPrev');
        if (prev) prev.innerHTML = '<span class="avatar lg" style="background-image:url(' + url + ');background-size:cover;background-position:center"></span>';
        U.toast('头像已选好，点保存后生效', 'ok');
      };
      img.onerror = function () { U.toast('图片读取失败，请换一张试试', 'err'); };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(f);
  };
  A.subjAvaReset = function () {
    var hidden = U.$('input[name="avatar"]');
    if (hidden) hidden.value = '';
    var prev = U.$('#avaPrev');
    if (prev) prev.innerHTML = '<span class="avatar lg">默认</span>';
    U.toast('已恢复默认头像（保存后生效）', 'ok');
  };

  /* ==================== 主题与标签 ==================== */
  Views.themes = function () {
    var db = Store.view();          /* 只看当前身份的主题与事迹 */
    var profs = Store.profiles();
    var curP = Store.currentProfile();
    /* 协作模式下不显示身份切换栏。右侧下拉按钮：一律展开身份面板由用户点选，点按钮本身不切换身份 */
    var pfBar = Store.isCollab() ? '' : '<div class="pf-bar pf-bar-compact">' +
      '<span class="pf-lbl">身份</span>' +
      '<span class="pf-chip on">' + U.esc(curP.name) + (curP.org ? '<i>' + U.esc(curP.org) + '</i>' : '') + '</span>' +
      '<span class="pf-count">' + profs.length + '</span>' +
      '<button type="button" class="pf-drop" data-act="profileDrop" title="展开身份列表" aria-label="身份下拉">▾</button>' +
      '</div>';
    var cnt = {}, byCat = {};
    db.deeds.forEach(function (d) {
      cnt[d.categoryId] = (cnt[d.categoryId] || 0) + 1;
      (byCat[d.categoryId] || (byCat[d.categoryId] = [])).push(d);
    });
    var catIds = {};
    db.categories.forEach(function (c) { catIds[c.id] = 1; });
    var orphan = db.deeds.filter(function (d) { return !catIds[d.categoryId]; }).length;

    /* 按用户选择的顺序排主题；自定义即为当前保存的顺序 */
    var cats = db.categories.slice();
    if (sortMode === 'name') {
      cats.sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN'); });
    } else if (sortMode === 'created') {
      var pos = {};
      db.categories.forEach(function (c, i) { pos[c.id] = i; });
      cats.sort(function (a, b) {
        var ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        var tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        if (tb !== ta) return tb - ta;
        return (pos[a.id] || 0) - (pos[b.id] || 0);
      });
    } else if (sortMode === 'recent') {
      function latest(cid) {
        var t = 0;
        (byCat[cid] || []).forEach(function (d) {
          var v = new Date(d.occurredAt || 0).getTime();
          if (v > t) t = v;
        });
        return t;
      }
      cats.sort(function (a, b) {
        var ta = latest(a.id), tb = latest(b.id);
        if (tb !== ta) return tb - ta;
        return String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN');
      });
    }

    /* 卡片信息密度按「主题名 / 件事 + 年份跨度 / 最近一件事 / 维护」四层排，
       不再只是一个名字加个数字——否则主题少的时候整页全是空卡片，看着很荒。 */
    var cards = cats.map(function (c) {
      var n = cnt[c.id] || 0;
      var col = global.themeColor(c.name);
      var list = (byCat[c.id] || []).slice().sort(function (a, b) {
        return new Date(b.occurredAt || 0) - new Date(a.occurredAt || 0);
      });
      var years = list.map(function (d) { return String(d.occurredAt || '').slice(0, 4); })
        .filter(function (y) { return /^\d{4}$/.test(y); }).sort();
      var span = '';
      if (years.length) {
        span = years[0] === years[years.length - 1] ? years[0] : years[0] + '–' + years[years.length - 1];
      }
      var last = list[0];
      return '<div class="cat-card' + (sortMode === 'custom' ? ' cat-sortable' : '') + '" style="--tc:' + col + '"' +
        ' data-act="openTheme" data-id="' + c.id + '"' +
        (sortMode === 'custom' ? ' draggable="true" title="点击查看事迹，拖动可调整顺序"' : ' title="点击查看这个主题的事迹"') + '>' +
        '<div class="cat-top">' +
          '<span class="cat-name" title="' + U.esc(c.name) + '">' + U.esc(c.name) + '</span>' +
          '<input type="color" class="cat-color" title="更换主题色" value="' + (c.color || col) + '" data-act="noop" data-change="setCatColor" data-id="' + c.id + '">' +
        '</div>' +
        '<div class="cat-meta">' +
          '<span class="cat-num">' + n + '</span>' +
          '<span class="cat-unit">件事</span>' +
          (span ? '<span class="cat-span">' + U.esc(span) + '</span>' : '') +
        '</div>' +
        (last
          ? '<div class="cat-last" title="' + U.esc(last.title) + '"><i>最近</i><span>' + U.esc(last.title) + '</span></div>'
          : '<div class="cat-last empty"><span class="cat-empty-t">还没有事</span><span class="cat-empty-d">去「整理」里加一件</span></div>') +
        '<div class="cat-ft">' +
          '<span class="cat-op" data-act="renameCat" data-id="' + c.id + '">改名</span>' +
          '<span class="cat-op cat-op-danger" data-act="delCat" data-id="' + c.id + '">删除</span>' +
        '</div>' +
      '</div>';
    }).join('');

    var empty = db.categories.length ? '' :
      '<div class="cat-empty">' +
        '<b>还没有主题</b>' +
        '<span>主题回答「这是哪一类事」。先建一个「求学成长」，以后每件事都归到某一类，这里就会按颜色一格格铺开。</span>' +
      '</div>';

    /* 固定 3 列网格：每屏最多 3 行 9 张，多出的主题在墙内竖向滚动。 */
    var wall = '<div class="cat-wall">' + empty + cards + '</div>';
    var sortOpts = [['custom', '自定义'], ['name', '按名称'], ['created', '按创建时间'], ['recent', '按最近事件']];
    var sortHtml = '<label class="cat-sort"><span>排序</span><select data-change="setCatSort">' +
      sortOpts.map(function (o) {
        return '<option value="' + o[0] + '"' + (sortMode === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></label>';

    return '<div class="cat-page">' +
      pfBar +
      '<div class="card">' +
        '<div class="card-hd cat-hd">' +
          '<h3>' + U.esc(curP.name) + ' · 主题<span class="cat-total">' + db.categories.length + '</span></h3>' +
          '<span class="cat-summary small muted">共 ' + db.deeds.length + ' 件事 · ' + db.categories.length + ' 个主题' +
            (orphan ? ' · ' + orphan + ' 件未归类' : '') + '</span>' +
          sortHtml +
          '<button class="btn btn-sm btn-primary cat-add" data-act="newCat">＋ 新建</button>' +
        '</div>' +
        '<div class="card-bd">' + wall +
        '</div>' +
      '</div>' +
      global.U.guideCard('怎么用', [
        { icon: 'layers', head: '主题', txt: '一件事归一类，是整理的主轴；概览页的主题墙按这里的颜色分色。' },
        { icon: 'sliders', head: '身份', txt: '换一段任职、换一个单位，就建一个新身份；每个身份各有一套主题，互不干扰。' }
      ], '', true) +
    '</div>';
  };

  /* ---------- 身份维护 ---------- */
  A.pickProfile = function (el, ds) {
    if (Store.setProfile(ds.id)) {
      /* 关闭身份面板：modal-mask 上挂了 __close，逐个调用以保持 modalStack 同步 */
      try {
        var masks = document.querySelectorAll('#modalRoot .modal-mask');
        for (var i = 0; i < masks.length; i++) if (masks[i].__close) masks[i].__close();
      } catch (e) {}
      global.reRender();
    }
  };
  /* 右侧下拉按钮：一律展开身份面板由用户点选切换，点按钮本身不改变当前身份（chip 名称保持不变） */
  A.profileDrop = function () {
    A.openProfilePicker();
  };

  /* 身份很多时的统一入口：网格列全部身份，点选切换、拖拽排序，排第一的即为默认身份 */
  A.openProfilePicker = function () {
    var profs = Store.profiles();
    var curP = Store.currentProfile();
    var mask = U.modal({
      title: '全部身份（' + profs.length + '）',
      headBtns: [
        { text: '＋ 新建身份', cls: 'btn-ghost', onClick: function () { setTimeout(function () { A.newProfile(); }, 0); return true; } },
        { text: '改名', cls: 'btn-ghost', onClick: function () { setTimeout(function () { A.editProfile(null, { id: curP.id }); }, 0); return true; } },
        { text: '邀请协作', cls: 'btn-ghost', onClick: function () { setTimeout(function () { A.manageShares && A.manageShares(); }, 0); return true; } },
        { text: '完成', cls: 'btn-primary' }
      ],
      body: '<div class="pf-picker" data-pf-list>' + profs.map(function (p, i) {
        return '<div class="pf-pick' + (p.id === curP.id ? ' on' : '') + '" data-pf-id="' + p.id + '" data-act="pickProfile" draggable="true">' +
          '<span class="pf-grip" title="拖动排序">⠿</span>' +
          '<span class="pf-pick-name">' + U.esc(p.name) + (p.id === curP.id ? '<span class="pf-pick-ok">✓</span>' : '') + '</span>' +
          (p.org ? '<i>' + U.esc(p.org) + '</i>' : '') + '</div>';
      }).join('') + '</div>'
    });
    bindProfileDrag(mask);
  };

  /* 身份面板内拖拽排序：放下后写回顺序（第一个即默认身份），再重渲染 */
  function bindProfileDrag(mask) {
    var list = U.$('[data-pf-list]', mask);
    if (!list) return;
    var dragging = null;
    list.addEventListener('dragstart', function (e) {
      var item = e.target.closest('.pf-pick');
      if (!item) return;
      dragging = item;
      item.classList.add('dragging');
      try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', item.getAttribute('data-pf-id')); } catch (err) {}
    });
    list.addEventListener('dragover', function (e) {
      if (!dragging) return;
      e.preventDefault();
      var over = e.target.closest('.pf-pick');
      if (!over || over === dragging) return;
      var box = over.getBoundingClientRect();
      var before = e.clientY < box.top + box.height / 2;
      list.insertBefore(dragging, before ? over : over.nextSibling);
    });
    list.addEventListener('dragend', function () {
      if (!dragging) return;
      dragging.classList.remove('dragging');
      dragging = null;
      var ids = [].slice.call(list.querySelectorAll('.pf-pick')).map(function (el) { return el.getAttribute('data-pf-id'); });
      Store.reorderProfiles(ids);
      U.toast('顺序已保存，第一个身份为默认身份', 'ok');
      global.reRender();
    });
  }
  A.newProfile = function () {
    U.modal({
      title: '新建身份', narrow: true,
      body: '<div class="field"><label>身份名</label><input id="pfName" placeholder=""></div>' +
        '<div class="field mt10"><label>单位 / 归属（选填）</label><input id="pfOrg" placeholder=""></div>' +
        '<div class="field mt10"><label>说明（选填）</label><textarea id="pfNote" style="min-height:64px" placeholder=""></textarea></div>' +
        '<div class="hint mt10">新身份有一整套独立的主题，互不干扰。</div>',
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        {
          text: '创建并切换', cls: 'btn-primary', onClick: function (m) {
            var n = U.trim((U.$('#pfName', m) || {}).value);
            if (!n) { U.toast('身份名不能为空', 'err'); return false; }
            Store.addProfile({
              name: n,
              org: (U.$('#pfOrg', m) || {}).value,
              note: (U.$('#pfNote', m) || {}).value
            });
            U.toast('已创建「' + n + '」', 'ok');
            global.reRender();
          }
        }
      ]
    });
  };
  A.editProfile = function (el, ds) {
    var p = U.pick(Store.profiles(), function (x) { return x.id === ds.id; });
    if (!p) return;
    U.modal({
      title: '编辑身份', narrow: true,
      body: '<div class="field"><label>身份名</label><input id="pfName" value="' + U.esc(p.name) + '"></div>' +
        '<div class="field mt10"><label>单位 / 归属</label><input id="pfOrg" value="' + U.esc(p.org || '') + '"></div>' +
        '<div class="field mt10"><label>说明</label><textarea id="pfNote" style="min-height:64px">' + U.esc(p.note || '') + '</textarea></div>',
      buttons: [
        { text: '删除所属份', cls: 'btn-ghost danger-ghost', onClick: function () {
            var r = Store.removeProfile(p.id);
            if (!r.ok) { U.toast(r.msg, 'err'); return false; }
            U.toast('身份已删除', 'ok'); global.reRender(); return true;
          } },
        { text: '取消', cls: 'btn-ghost' },
        {
          text: '保存', cls: 'btn-primary', onClick: function (m) {
            Store.updateProfile(p.id, {
              name: (U.$('#pfName', m) || {}).value,
              org: (U.$('#pfOrg', m) || {}).value,
              note: (U.$('#pfNote', m) || {}).value
            });
            U.toast('已保存', 'ok'); global.reRender();
          }
        }
      ]
    });
  };

  A.setCatSort = function (el) {
    sortMode = el.value || 'custom';
    try { localStorage.setItem(SORT_KEY, sortMode); } catch (e) {}
    global.reRender();
  };

  A.newCat = function () {
    var curP = Store.currentProfile();
    U.modal({
      title: '在「' + curP.name + '」下新增主题', narrow: true,
      body: '<div class="field"><label>主题名</label><input id="cn" placeholder=""></div>' +
        '<div class="hint mt10">主题只属于这个身份；切到别的身份时看不到它。</div>',
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        {
          text: '创建', cls: 'btn-primary', onClick: function (m) {
            var n = U.trim((U.$('#cn', m) || {}).value);
            if (!n) { U.toast('名称不能为空', 'err'); return false; }
            Store.insert('categories', { name: n, dim: 'theme', parentId: '', sort: 99, profileId: curP.id });
            U.toast('已创建', 'ok'); global.reRender();
          }
        }
      ]
    });
  };
  A.setCatColor = function (el, ds) {
    var c = Store.category(ds.id);
    if (!c || !el.value) return;
    Store.update('categories', c.id, { color: el.value });
    U.toast('「' + c.name + '」的主题色已更新', 'ok');
    global.reRender();
  };

  A.renameCat = function (el, ds) {
    var c = Store.category(ds.id);
    U.modal({
      title: '重命名主题', narrow: true,
      body: '<div class="field"><label>主题名</label><input id="cn" value="' + U.esc(c.name) + '"></div>',
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        {
          text: '保存', cls: 'btn-primary', onClick: function (m) {
            var n = U.trim((U.$('#cn', m) || {}).value);
            if (!n) { U.toast('名称不能为空', 'err'); return false; }
            Store.update('categories', c.id, { name: n });
            U.toast('已保存', 'ok'); global.reRender();
          }
        }
      ]
    });
  };
  A.delCat = function (el, ds) {
    var c = Store.category(ds.id);
    var n = Store.deedCountByCategory(c.id);
    if (!n) {
      U.confirm('删除主题「' + c.name + '」？会移入回收站，可还原。', function () {
        Store.removeCategory(c.id, false);
        U.toast('已移入回收站', 'ok'); global.reRender();
      }, '删除');
      return;
    }
    U.modal({
      title: '删除主题', narrow: true,
      body: '<div style="font-size:14px;line-height:1.75;margin-bottom:10px">删除主题「' + U.esc(c.name) + '」，里面有 <b>' + n + '</b> 件事。这些事怎么处理？</div>' +
        '<label class="delcat-opt"><input type="radio" name="delcatMode" value="keep" checked><span><b>保留事项</b><em>解除归类，变成「未归类」，事迹不会丢失</em></span></label>' +
        '<label class="delcat-opt"><input type="radio" name="delcatMode" value="delete"><span><b>一起删除</b><em>主题和这 ' + n + ' 件事一起移入回收站，可还原</em></span></label>',
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        { text: '移入回收站', cls: 'btn-danger', onClick: function (mask) {
          var picked = U.$('input[name="delcatMode"]:checked', mask);
          var mode = picked ? picked.value : 'keep';
          Store.removeCategory(c.id, mode === 'delete');
          U.toast(mode === 'delete' ? '主题和 ' + n + ' 件事已移入回收站' : '主题已移入回收站，' + n + ' 件事已保留为未归类', 'ok');
          global.reRender();
        }}
      ]
    });
  };
  /* ==================== 材料 ==================== */
  /* 材料预览：图片缩略图 / 视频播放器 / 其他占位（供材料库、故事卡片佐证区复用） */
  function assetPreview(a, h) {
    var st = h ? ' style="height:' + h + 'px"' : '';
    if (a.url && a.type === 'image') {
      return '<div class="asset-big"' + st + '><img src="' + U.esc(a.url) + '" alt="' + U.esc(a.name || '') + '" style="width:100%;height:100%;object-fit:cover;border-radius:8px"></div>';
    }
    if (a.url && a.type === 'video') {
      return '<div class="asset-big"' + st + '><video src="' + U.esc(a.url) + '" controls style="width:100%;height:100%;object-fit:cover;border-radius:8px;background:#1a1712"></video></div>';
    }
    var ico = { image: '🖼', video: '🎬', doc: '📄', link: '🔗', audio: '🎙' }[a.type] || '📎';
    return '<div class="asset-big"' + st + '>' + ico + '</div>';
  }
  global.assetPreview = assetPreview;


  /* 选择本地图片/视频：图片读为 dataURL（持久化），视频用 blob URL（会话内预览） */
  A.assetFile = function (el) {
    var f = el.files && el.files[0];
    if (!f) return;
    var isVideo = /^video\//.test(f.type), isImage = /^image\//.test(f.type);
    if (!isVideo && !isImage) { U.toast('请选择图片或视频文件', 'warn'); return; }
    if (isVideo && typeof URL !== 'undefined' && URL.createObjectURL) {
      var blobUrl = URL.createObjectURL(f);
      previewFile(blobUrl, true, f);
      global.__assetPending = { url: blobUrl, type: 'video', name: f.name, persist: false };
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      var url = String(reader.result || '');
      if (url.length > 3200000) { U.toast('图片过大（超过约 2.4MB），请换小图或压缩后再选', 'err'); return; }
      previewFile(url, false, f);
      global.__assetPending = { url: url, type: 'image', name: f.name };
    };
    reader.readAsDataURL(f);
  };
  function previewFile(url, isVideo, f) {
    var box = U.$('#asPreview');
    var html = isVideo
      ? '<video src="' + U.esc(url) + '" controls style="max-width:100%;max-height:130px;border-radius:8px;background:#1a1712"></video>'
      : '<img src="' + U.esc(url) + '" alt="" style="max-width:100%;max-height:130px;border-radius:8px">';
    if (box) box.innerHTML = html + '<div class="muted small mt8">' + U.esc(f.name) + '（' + Math.round(f.size / 1024) + ' KB）</div>';
    var tsel = U.$('select[name="type"]');
    if (tsel) tsel.value = isVideo ? 'video' : 'image';
    var nInput = U.$('input[name="name"]');
    if (nInput && !U.trim(nInput.value)) nInput.value = f.name.replace(/\.[^.]+$/, '');
  }

  /* ==================== 年谱与故事集 ==================== */
  Views.chronicle = function () {
    var db = Store.db();
    var u = global.AppState.ui.tree || (global.AppState.ui.tree = {});
    var persons = db.subjects.filter(function (s) { return s.type === 'person'; });
    /* 兜底：ui.tree.person 可能指向已删除 / 失效的人物（他人时间树残留 id 等），避免 p.name 崩溃 */
    var validId = u.person && u.person !== '__all' && !!Store.subject(u.person);
    var pid = validId ? u.person : (persons[0] && persons[0].id);
    var p = pid ? Store.subject(pid) : null;
    var list = (pid ? Store.deedsOfSubject(pid) : []).filter(function (d) { return d.status !== 'draft'; })
      .sort(function (a, b) { return new Date(a.occurredAt) - new Date(b.occurredAt); });

    if (!p) {
      return '<div class="card"><div class="empty"><span class="ico">📭</span>还没有可生成年谱的人物。' +
        '<br>先到「人物」里添加一位，再回来生成年谱。</div></div>';
    }

    var html = '<div class="grid grid-2 mb14">' +
      global.uiCard('生成年谱 / 大事记', '<div class="small muted mb8">把「' + U.esc(p.name) + '」的 ' + list.length +
        ' 件事按时间排下来，生成一份可打印的年谱。</div>' +
        '<div class="field mb8"><label>选择人物</label><select id="cp">' +
        persons.map(function (s) { return '<option value="' + s.id + '"' + (s.id === pid ? ' selected' : '') + '>' + U.esc(s.name) + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="field mb8"><label>年份范围</label><div style="display:flex;gap:8px;align-items:center">' +
        '<input id="cf" placeholder="" value="' + (list.length ? String(list[0].occurredAt).slice(0, 4) : '') + '" style="width:100px"> — ' +
        '<input id="ct" placeholder="" value="' + (list.length ? String(list[list.length - 1].occurredAt).slice(0, 4) : '') + '" style="width:100px">' +
        '</div></div>' +
        '<div class="field mb8"><label>标题</label><input id="cTitle" value="' + U.esc(p.name) + '生平大事记"></div>' +
        '<div class="field mb8"><label>卷首语（选填）</label><textarea id="cIntro" style="min-height:60px" placeholder=""></textarea></div>' +
        '<div class="btn-row">' +
        '<button class="btn btn-sm btn-primary" data-act="exportChronicleWord">导出 Word</button>' +
        '<button class="btn btn-sm" data-act="exportChroniclePdf">导出 PDF</button>' +
        '<button class="btn btn-sm" data-act="exportChronicleHtml">生成分享页</button>' +
        '</div>') +
      global.uiCard('怎么用年谱', '<div class="small" style="line-height:1.9">' +
        '<div>• <b>Word</b>：交给出版社、单位或子女整理成册，可继续排版。</div>' +
        '<div>• <b>PDF</b>：弹出窗口自选保存位置，可存到桌面或发给家人留档。</div>' +
        '<div>• <b>分享页</b>：一个单独的网页时间线，发微信就能看。</div>' +
        '<div class="muted">草稿状态的事迹不会进入年谱。</div></div>') +
      '</div>';

    /* 故事集 */
    html += '<div class="row-between mb8"><h3 style="font-size:15px">故事集（' + db.topics.length + '）</h3>' +
      '<button class="btn btn-sm btn-primary" data-act="newTopic">＋ 新建故事集</button></div>';
    html += '<div class="grid grid-3">' + db.topics.map(function (t) {
      var ds = Store.deedsOfTopic(t);
      return '<div class="card"><div style="height:5px;background:' + U.esc(t.cover || '#1b58c4') + ';border-radius:10px 10px 0 0"></div>' +
        '<div class="card-bd"><div class="row-between mb8"><span class="strong">' + U.esc(t.name) + '</span>' +
        '<span class="tag">' + ds.length + ' 篇</span></div>' +
        '<div class="small muted" style="min-height:40px">' + U.esc(U.summary(t.intro || '（还没有卷首语）', 70)) + '</div>' +
        '<div class="btn-row mt8">' +
        '<button class="btn btn-sm" data-act="openTopic" data-id="' + t.id + '">编排</button>' +
        '<button class="btn btn-sm" data-act="shareTopic" data-id="' + t.id + '">分享</button>' +
        '<button class="btn btn-sm" data-act="exportTopicWord" data-id="' + t.id + '">导出 Word</button>' +
        '<button class="btn btn-sm btn-ghost" data-act="delTopic" data-id="' + t.id + '">删除</button>' +
        '</div></div></div>';
    }).join('') + '</div>';
    return html;
  };

  function chronicleOpt() {
    var pid = (U.$('#cp') || {}).value || '';
    var p = Store.subject(pid);
    var from = U.trim((U.$('#cf') || {}).value);
    var to = U.trim((U.$('#ct') || {}).value);
    var list = Store.deedsOfSubject(pid).filter(function (d) {
      if (d.status === 'draft') return false;
      var y = String(d.occurredAt).slice(0, 4);
      if (from && y < from) return false;
      if (to && y > to) return false;
      return true;
    });
    var title = U.trim((U.$('#cTitle') || {}).value) || ((p ? p.name : '') + '生平大事记');
    var subtitle = (from && to ? from + ' — ' + to + '　·　' : '') + '共 ' + list.length + ' 件事';
    return { p: p, list: list, title: title, subtitle: subtitle, intro: U.trim((U.$('#cIntro') || {}).value) };
  }

  A.exportChronicleWord = function () {
    var o = chronicleOpt();
    if (!o.list.length) { U.toast('这个范围内没有已写好的事迹', 'warn'); return; }
    U.saveSheet({
      filename: o.title + '.doc', kind: 'Word 文档', icon: '📄', note: '.doc · 可用 Word / WPS 继续编辑',
      build: function () {
        return new Blob(['\ufeff' + Chronicle.build({ title: o.title, subtitle: o.subtitle, intro: o.intro, deeds: o.list })],
          { type: 'application/msword;charset=utf-8' });
      }
    });
  };
  /* 年谱 PDF：弹「保存到电脑」，自选位置 */
  A.exportChroniclePdf = function () {
    var o = chronicleOpt();
    if (!o.list.length) { U.toast('这个范围内没有已写好的事迹', 'warn'); return; }
    U.saveSheet({
      filename: o.title + '.pdf', kind: 'PDF 文档', icon: '📕', note: '.pdf · 单页 · 可打印、可分享',
      build: function () { return chronicleCanvasPdf(o); }
    });
  };
  function chronicleCanvasPdf(o) {
    try {
        var W = 900, PAD = 56, INNER = W - PAD * 2;
        var measure = document.createElement('canvas').getContext('2d');
        var F_TITLE = 'bold 32px "PingFang SC","Microsoft YaHei",sans-serif';
        var F_SUB = '15px "PingFang SC","Microsoft YaHei",sans-serif';
        var F_T = 'bold 18px "PingFang SC","Microsoft YaHei",sans-serif';
        var F_C = '14px "PingFang SC","Microsoft YaHei",sans-serif';
        function wrap(text, font, maxW) {
          measure.font = font;
          var out = [], cur = '', str = String(text || '');
          for (var i = 0; i < str.length; i++) {
            var ch = str.charAt(i);
            if (ch === '\n') { out.push(cur); cur = ''; continue; }
            if (measure.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ch; }
            else cur += ch;
          }
          if (cur) out.push(cur);
          return out;
        }
        var layouts = o.list.map(function (d) {
          var dt = new Date(d.occurredAt);
          var md = dt.getFullYear() + '年' + (dt.getMonth() + 1) + '月' + dt.getDate() + '日';
          var tl = wrap(d.title, F_T, INNER - 40);
          var cl = wrap(d.content, F_C, INNER - 40);
          return { md: md, tl: tl, cl: cl, h: 22 + tl.length * 26 + (cl.length ? 8 + cl.length * 22 : 0) + 22 };
        });
        var H = 40 + 54 + 30 + (o.intro ? wrap(o.intro, F_C, INNER).length * 22 + 16 : 0) + 16;
        layouts.forEach(function (it) { H += it.h + 12; });
        H += 40;
        var cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        var ctx = cv.getContext('2d');
        ctx.fillStyle = '#faf7f1'; ctx.fillRect(0, 0, W, H);
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#b99a6b'; ctx.fillRect(PAD, 34, 56, 3);
        ctx.fillStyle = '#2b2620'; ctx.font = F_TITLE; ctx.fillText(o.title, PAD, 52);
        ctx.fillStyle = '#8a8175'; ctx.font = F_SUB; ctx.fillText(o.subtitle, PAD, 96);
        var y = 140;
        if (o.intro) {
          ctx.fillStyle = '#5c5347'; ctx.font = F_C;
          wrap(o.intro, F_C, INNER).forEach(function (ln) { ctx.fillText(ln, PAD, y); y += 22; });
          y += 16;
        }
        layouts.forEach(function (it) {
          ctx.fillStyle = '#a08a6a'; ctx.font = F_SUB; ctx.fillText(it.md, PAD, y); y += 22;
          ctx.fillStyle = '#2b2620'; ctx.font = F_T;
          it.tl.forEach(function (ln) { ctx.fillText(ln, PAD, y); y += 26; });
          if (it.cl.length) {
            y += 8; ctx.fillStyle = '#5c5347'; ctx.font = F_C;
            it.cl.forEach(function (ln) { ctx.fillText(ln, PAD, y); y += 22; });
          }
          y += 22;
          ctx.strokeStyle = '#e6ded0'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(PAD, y - 10); ctx.lineTo(W - PAD, y - 10); ctx.stroke();
        });
        return U.canvasToPdfBlob(cv);
    } catch (e2) {
      U.toast('PDF 生成失败：' + (e2 && e2.message || e2), 'err');
      return null;
    }
  }
  A.exportChronicleHtml = function () {
    var o = chronicleOpt();
    if (!o.list.length) { U.toast('这个范围内没有已写好的事迹', 'warn'); return; }
    U.saveSheet({
      filename: o.title + '-时间线.html', kind: '网页文件', icon: '🌐', note: '.html · 双击即可在浏览器里看',
      build: function () {
        return new Blob([Chronicle.timelinePage({ title: o.title, subtitle: o.subtitle, intro: o.intro, deeds: o.list })],
          { type: 'text/html;charset=utf-8' });
      }
    });
  };

  A.newTopic = function () {
    U.modal({
      title: '新建故事集', narrow: true,
      body: '<div class="field"><label>名称</label><input id="tn2" placeholder=""></div>' +
        '<div class="field mt8"><label>卷首语</label><textarea id="ti2" style="min-height:70px" placeholder=""></textarea></div>' +
        '<div class="field mt8"><label>封面色</label><div class="chk-row">' +
        ['#1b58c4', '#c0341d', '#137a4d', '#6b3fa0', '#b06a00', '#0f6f7a'].map(function (c, i) {
          return '<label class="chk' + (i === 0 ? ' on' : '') + '"><input type="radio" name="tc" value="' + c + '"' + (i === 0 ? ' checked' : '') + '>' +
            '<span style="display:inline-block;width:22px;height:12px;background:' + c + ';border-radius:3px;vertical-align:middle"></span></label>';
        }).join('') + '</div></div>',
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        {
          text: '创建', cls: 'btn-primary', onClick: function (m) {
            var n = U.trim((U.$('#tn2', m) || {}).value);
            if (!n) { U.toast('名称不能为空', 'err'); return false; }
            var t = Store.insert('topics', {
              name: n, purpose: '故事集', intro: U.trim((U.$('#ti2', m) || {}).value),
              cover: (U.formData(m).tc || '#1b58c4'), filter: {}, deedIds: [], order: [], exports: []
            });
            U.toast('已创建，去收录故事吧', 'ok');
            global.go('#/topic/' + t.id);
          }
        }
      ]
    });
  };

  Views.topic = function (id) {
    var t = Store.topic(id);
    if (!t) return '<div class="card"><div class="empty">故事集不存在</div></div>';
    var list = Store.deedsOfTopic(id);
    var rows = list.length ? list.map(function (d, i) {
      return '<tr><td>' + (i + 1) + '</td>' +
        '<td><span class="strong click" data-act="openDeed" data-id="' + d.id + '">' + U.esc(d.title) + '</span></td>' +
        '<td class="nowrap small">' + U.fmtDate(d.occurredAt) + '</td>' +
        '<td class="nowrap">' +
        '<button class="btn btn-sm btn-ghost" data-act="moveDeed" data-topic="' + t.id + '" data-deed="' + d.id + '" data-dir="-1">↑</button> ' +
        '<button class="btn btn-sm btn-ghost" data-act="moveDeed" data-topic="' + t.id + '" data-deed="' + d.id + '" data-dir="1">↓</button> ' +
        '<button class="btn btn-sm btn-ghost" data-act="removeFromTopic" data-topic="' + t.id + '" data-deed="' + d.id + '">移出</button>' +
        '</td></tr>';
    }).join('') : '';

    return '<div class="card mb14"><div style="height:5px;background:' + U.esc(t.cover || '#1b58c4') + ';border-radius:10px 10px 0 0"></div>' +
      '<div class="card-bd"><div class="row-between">' +
      '<div><div style="font-size:18px;font-weight:700">' + U.esc(t.name) + '</div>' +
      '<div class="small muted">故事集 · 收录 ' + list.length + ' 件</div></div>' +
      '<div class="btn-row"><button class="btn btn-sm" data-act="nav" data-id="chronicle">返回</button>' +
      '<button class="btn btn-sm" data-act="pickDeeds" data-id="' + t.id + '">＋ 收录故事</button>' +
      '<button class="btn btn-sm btn-primary" data-act="exportTopicWord" data-id="' + t.id + '">导出 Word</button>' +
      '<button class="btn btn-sm" data-act="exportTopicExcel" data-id="' + t.id + '">导出清单</button></div></div>' +
      '<div class="small mt8" style="color:var(--text-2);background:var(--panel-2);border-left:3px solid ' + U.esc(t.cover || '#1b58c4') + ';padding:8px 12px;border-radius:6px">' +
      U.esc(t.intro || '（还没有卷首语）') + '</div></div></div>' +
      '<div class="card"><div class="card-hd"><h3>收录的故事（按顺序）</h3></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th style="width:36px">序</th><th>标题</th><th>时间</th><th style="width:150px">排序</th></tr></thead>' +
      '<tbody>' + (rows || '<tr><td colspan="4"><div class="empty">还没有收录故事</div></td></tr>') + '</tbody></table></div></div>';
  };

  A.openTopic = function (el, ds) { global.go('#/topic/' + ds.id); };
  A.delTopic = function (el, ds) {
    var t = Store.topic(ds.id);
    U.confirm('删除故事集「' + t.name + '」？（事迹本身不会删除，可从回收站还原）', function () {
      Store.remove('topics', t.id);
      U.toast('已移入回收站', 'ok'); global.reRender();
    }, '删除');
  };
  A.moveDeed = function (el, ds) {
    var t = Store.topic(ds.topic); if (!t) return;
    var ids = (t.order && t.order.length) ? t.order.slice() : (t.deedIds || []).slice();
    var i = ids.indexOf(ds.deed), j = i + (+ds.dir);
    if (i < 0 || j < 0 || j >= ids.length) return;
    ids[i] = ids[j]; ids[j] = ds.deed;
    t.order = ids; Store.save(); global.reRender();
  };
  A.removeFromTopic = function (el, ds) {
    var t = Store.topic(ds.topic); if (!t) return;
    t.deedIds = (t.deedIds || []).filter(function (x) { return x !== ds.deed; });
    t.order = (t.order || []).filter(function (x) { return x !== ds.deed; });
    Store.save(); global.reRender();
  };
  A.pickDeeds = function (el, ds) {
    var t = Store.topic(ds.id);
    var body = '<div class="chk-row">' + Store.db().deeds.slice().sort(function (a, b) {
      return new Date(a.occurredAt) - new Date(b.occurredAt);
    }).map(function (d) {
      var on = (t.deedIds || []).indexOf(d.id) >= 0;
      return '<label class="chk" style="width:100%;margin-bottom:6px"><input type="checkbox" class="dk" value="' + d.id + '"' + (on ? ' checked' : '') + '>' +
        '<span class="strong small">' + U.esc(d.title) + '</span><span class="muted small"> · ' + String(d.occurredAt).slice(0, 4) + '</span></label>';
    }).join('') + '</div>';
    U.modal({
      title: '收录故事到「' + t.name + '」', body: body, wide: true,
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        {
          text: '保存', cls: 'btn-primary', onClick: function (m) {
            var picks = U.checkedValues(m, '.dk');
            t.deedIds = picks.slice();
            var keep = (t.order || []).filter(function (x) { return picks.indexOf(x) >= 0; });
            picks.forEach(function (p) { if (keep.indexOf(p) < 0) keep.push(p); });
            t.order = keep;
            Store.save();
            U.toast('已收录 ' + picks.length + ' 件', 'ok');
            global.reRender();
          }
        }
      ]
    });
  };
  A.exportTopicWord = function (el, ds) {
    var t = Store.topic(ds.id);
    var list = Store.deedsOfTopic(t);
    if (!list.length) { U.toast('还没有收录故事', 'warn'); return; }
    U.saveSheet({
      filename: t.name + '.doc', kind: 'Word 文档', icon: '📄', note: '.doc · 可用 Word / WPS 继续编辑',
      build: function () {
        return new Blob(['\ufeff' + Chronicle.build({
          title: t.name, subtitle: '故事集 · 共 ' + list.length + ' 件', intro: t.intro, deeds: list
        })], { type: 'application/msword;charset=utf-8' });
      }
    });
  };
  A.exportTopicExcel = function (el, ds) {
    var t = Store.topic(ds.id);
    var list = Store.deedsOfTopic(t);
    if (!list.length) { U.toast('还没有收录故事', 'warn'); return; }
    var rows = [['序号', '标题', '时间', '地点', '主题', '经过', '收获', '出处']];
    list.forEach(function (d, i) {
      rows.push([String(i + 1), d.title, U.fmtDate(d.occurredAt), d.location || '', Store.categoryName(d.categoryId),
      d.content, d.result || '', d.source || '']);
    });
    U.saveSheet({
      filename: t.name + '-清单.csv', kind: '表格文件', icon: '📊', note: '.csv · 可用 Excel / WPS 打开',
      build: function () { return new Blob(['\ufeff' + U.csv(rows)], { type: 'text/csv;charset=utf-8' }); }
    });
  };

  /* ==================== 设置 ==================== */
  /* 账号卡片：账号身份、维护入口；游客只给「去注册 / 登录」 */
  function accountCard(u) {
    var guest = !u || u.id === 'guest';
    var via = global.Auth.VIA_LABEL[(u && u.authType) || 'guest'] || '';
    var rows = guest ? '' :
      '<div class="kv mb8"><span class="k">登录名</span><span>' + U.esc(u.username || '—') + '</span></div>' +
      '<div class="kv mb8"><span class="k">上次进入</span><span>' + U.esc(u.lastLoginAt ? U.fmtDateTime(u.lastLoginAt) : '—') + '</span></div>' +
      '<div class="kv mb8"><span class="k">建档时间</span><span>' + U.esc(u.createdAt ? U.fmtDate(u.createdAt) : '—') + '</span></div>';
    var ops = guest
      ? '<div class="btn-row mt8"><button class="btn btn-sm btn-primary" data-act="guestToLogin">注册 / 登录账号</button></div>' +
        '<div class="hint mt8">现在看的是示例空间，写的东西存在本机示例库里；注册一个账号，才有只属于自己的独立空间。</div>'
      : '<div class="btn-row mt8">' +
        '<button class="btn btn-sm" data-act="editAccount">改昵称</button>' +
        '<button class="btn btn-sm" data-act="changePass">改密码</button>' +
        '<button class="btn btn-sm" data-act="switchAccount">切换账号</button>' +
        '<button class="btn btn-sm btn-ghost" data-act="logout">退出登录</button></div>' +
        '<div class="hint mt8">手机号 + 密码登录，换设备也是同一份云端数据。密码可在这里修改（需填原密码）；忘记密码时可先用「验证码登录」进入查看记录。</div>';
    return global.uiCard('我的账号',
      '<div style="display:flex;gap:12px;align-items:center;margin-bottom:12px">' +
      U.avatarOf(u || { name: '游客' }, 'lg') +
      '<div class="min-w0"><div style="font-size:16px;font-weight:700">' + U.esc(u ? u.name : '游客') + '</div>' +
      '<div class="small muted">' + U.esc(via) + '</div></div></div>' + rows + ops);
  }

  Views.settings = function () {
    var db = Store.db();
    var u = global.Auth.current();
    var meta = db.meta || {};
    var total = db.deeds.length;
    var years = U.uniq(db.deeds.map(function (d) { return String(d.occurredAt).slice(0, 4); }));

    return '<div class="grid grid-2 mb14">' +
      accountCard(u) +
      global.uiCard('我的数据', '<div class="kv mb8"><span class="k">事迹</span><span>' + total + ' 件</span></div>' +
        '<div class="kv mb8"><span class="k">年份</span><span>' + years.length + ' 个（' + (years[0] || '—') + '—' + (years[years.length - 1] || '—') + '）</span></div>' +
        '<div class="kv mb8"><span class="k">人物</span><span>' + db.subjects.length + ' 位</span></div>' +
        '<div class="kv mb8"><span class="k">世界帖</span><span>' + db.posts.length + ' 篇</span></div>' +
        '<div class="kv mb8"><span class="k">故事集</span><span>' + db.topics.length + ' 个</span></div>' +
        '<div class="btn-row mt14">' +
        '<button class="btn btn-sm btn-primary" data-act="exportAll">导出备份（JSON）</button>' +
        '<button class="btn btn-sm" data-act="importJson">从备份恢复</button>' +
        '<button class="btn btn-sm btn-ghost" data-act="resetData">恢复示例数据</button>' +
        '</div>' +
        '<div class="hint mt8">数据保存在云端，多设备自动同步；导出备份可留一份本地存档。</div>') +
      '</div>' +
      global.uiCard('这是什么', '<div class="small" style="line-height:1.9">' +
        '<div>把一辈子的<b>事</b>理清楚：以「主题」为轴（一件事归一类），辅以「人物」「时光」多个角度。</div>' +
        '<div>先把事情一件件写下来（哪怕只有一句话），再慢慢补照片、补细节；写得多了，年谱自然就长出来了。</div>' +
        '<div class="muted">不需要审核、不需要审批，这是写给自己的记录。</div></div>');
  };

  A.exportAll = function () {
    var filename = '时间树备份-' + U.fmtDate(U.now()) + '.json';
    U.saveSheet({
      filename: filename, kind: '数据备份', icon: '🗄️', note: '.json · 可随时从备份恢复',
      build: function () { return new Blob([Store.exportJSON()], { type: 'application/json;charset=utf-8' }); }
    });
  };
  A.importJson = function () {
    U.modal({
      title: '从备份恢复', narrow: true,
      body: '<div class="field"><label>方式</label><select id="imMode"><option value="append">追加（保留现有）</option><option value="replace">覆盖（替换全部）</option></select></div>' +
        '<div class="field mt8"><label>粘贴备份内容</label><textarea id="imTxt" style="min-height:150px"></textarea></div>',
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        {
          text: '恢复', cls: 'btn-primary', onClick: function (m) {
            var txt = U.trim((U.$('#imTxt', m) || {}).value);
            if (!txt) { U.toast('内容不能为空', 'err'); return false; }
            try {
              var r = Store.importJSON(txt, (U.$('#imMode', m) || {}).value);
              U.toast('恢复成功（' + r + '）', 'ok');
              global.reRender();
            } catch (e) { U.toast('恢复失败：' + e.message, 'err'); return false; }
          }
        }
      ]
    });
  };
  A.resetData = function () {
    U.confirm('将清空当前所有内容，恢复为示例数据（周明远的生平）。确定继续？', function () {
      Store.reset();
      U.toast('已恢复示例数据', 'ok');
      global.go('#/tree');
    }, '确认恢复');
  };
})(window);
