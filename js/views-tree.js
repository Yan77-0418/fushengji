/* 时间树：主视图（按年 → 事迹叶片）+ 人物自定义下拉 + 录入表单 */
(function (global) {
  'use strict';
  var Views = global.Views || (global.Views = {});
  var A = U.Actions;

  /* 地点录入：勾选框决定是否按「省份 + 城市」填写；两者选填，自定义地点框始终显示且必填。
     最终拼成「省份 · 城市 · 自定义地点」存进 location，兼容旧数据。 */
  var PROVINCES = U.PROVINCES;
  var PROVINCE_CITIES = U.PROVINCE_CITIES;

  /* 把已有 location 拆成 省份 / 城市 / 自定义 三段（兼容旧的「国别 · 地点」与纯文本） */
  function splitLocation(loc) {
    var s = U.trim(loc || '');
    var out = { province: '', city: '', custom: s };
    if (!s) return out;
    var parts = s.split(/\s*[·•、,，\/-]\s*/).filter(Boolean);
    if (parts.length && PROVINCES.indexOf(parts[0]) >= 0) out.province = parts.shift();
    if (parts.length) {
      var pool = out.province ? (PROVINCE_CITIES[out.province] || []) : null;
      if (pool && pool.indexOf(parts[0]) >= 0) out.city = parts.shift();
      else if (!out.province && U.allCities().indexOf(parts[0]) >= 0) out.city = parts.shift();
    }
    out.custom = parts.join(' · ');
    return out;
  }

  function locSelect(kind, name, value, ph) {
    return '<div class="loc-sel" data-loc-sel="' + kind + '">' +
      '<input type="hidden" name="' + name + '" value="' + U.esc(value || '') + '">' +
      '<button type="button" class="loc-sel-btn" data-loc-btn aria-haspopup="listbox" aria-expanded="false">' +
        '<span class="loc-sel-val' + (value ? '' : ' ph') + '">' + U.esc(value || ph) + '</span>' +
        '<svg class="loc-sel-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>' +
      '</button></div>';
  }

  function locationField(loc) {
    var cur = splitLocation(loc);
    var useRegion = !!(cur.province || cur.city);
    return '<div class="loc-field" data-loc-field>' +
      '<label class="loc-toggle"><input type="checkbox" name="locUseRegion" data-single="1"' + (useRegion ? ' checked' : '') + '><span>按省份 / 城市填写</span></label>' +
      '<div class="loc-row" data-loc-region' + (useRegion ? '' : ' hidden') + '>' +
        locSelect('province', 'locProvince', cur.province, '省份') +
        locSelect('city', 'locCitySel', cur.city, '城市') +
      '</div>' +
      '<input name="locCustom" class="loc-custom" value="' + U.esc(cur.custom) + '" placeholder="自定义地点">' +
    '</div>';
  }

  /* 自定义下拉：始终朝下弹出、限高、可搜索。原生 select 在页面下方会朝上展开且列表过长，
     这里把面板挂到 body 上并固定定位，避免被弹窗 / 卡片的 overflow 裁剪。 */
  var LOC_POP = null, LOC_BOX = null;
  function closeLocPop() {
    if (LOC_POP && LOC_POP.parentNode) LOC_POP.parentNode.removeChild(LOC_POP);
    if (LOC_BOX) {
      LOC_BOX.classList.remove('open');
      var b = LOC_BOX.querySelector('[data-loc-btn]');
      if (b) b.setAttribute('aria-expanded', 'false');
    }
    LOC_POP = null; LOC_BOX = null;
    document.removeEventListener('mousedown', onLocOutside, true);
    document.removeEventListener('scroll', onLocScroll, true);
    document.removeEventListener('keydown', onLocKey, true);
    window.removeEventListener('resize', closeLocPop);
  }
  function onLocOutside(e) {
    if (!LOC_POP) return;
    if (LOC_POP.contains(e.target)) return;
    if (LOC_BOX && LOC_BOX.contains(e.target)) return;
    closeLocPop();
  }
  function onLocScroll(e) {
    if (LOC_POP && !LOC_POP.contains(e.target)) closeLocPop();
  }
  function onLocKey(e) { if (e.key === 'Escape') closeLocPop(); }

  function setLocValue(box, v, ph) {
    var h = box.querySelector('input[type="hidden"]');
    var t = box.querySelector('.loc-sel-val');
    if (h) h.value = v || '';
    if (t) {
      t.textContent = v || ph;
      t.classList.toggle('ph', !v);
    }
  }

  /* 省份→城市联动 + 勾选框显隐：表单挂载后调用一次 */
  function bindLoc(m) {
    var toggle = U.$('[name="locUseRegion"]', m);
    var region = U.$('[data-loc-region]', m);
    var provBox = U.$('[data-loc-sel="province"]', m);
    var cityBox = U.$('[data-loc-sel="city"]', m);
    if (!toggle || !region || !provBox || !cityBox) return;
    var provHidden = provBox.querySelector('input[type="hidden"]');

    function pool(kind) {
      if (kind === 'province') return PROVINCES.slice();
      var p = provHidden ? provHidden.value : '';
      return p ? (PROVINCE_CITIES[p] || []).slice() : U.allCities();
    }
    function open(box, kind) {
      if (LOC_BOX === box) { closeLocPop(); return; }
      closeLocPop();
      var btn = box.querySelector('[data-loc-btn]');
      var hidden = box.querySelector('input[type="hidden"]');
      var ph = kind === 'province' ? '省份' : '城市';
      var pop = document.createElement('div');
      pop.className = 'loc-pop';
      pop.innerHTML = '<input class="loc-pop-search" placeholder="搜索' + ph + '" autocomplete="off">' +
        '<div class="loc-pop-list" role="listbox"></div>';
      document.body.appendChild(pop);
      LOC_POP = pop; LOC_BOX = box;
      box.classList.add('open');
      btn.setAttribute('aria-expanded', 'true');
      var r = btn.getBoundingClientRect();
      pop.style.left = r.left + 'px';
      pop.style.top = (r.bottom + 6) + 'px';
      pop.style.width = Math.max(r.width, 190) + 'px';
      /* 朝下不变，最多 6 行左右；下方空间不足时再收一点 */
      pop.style.maxHeight = Math.max(150, Math.min(268, window.innerHeight - r.bottom - 18)) + 'px';

      var list = pop.querySelector('.loc-pop-list');
      var search = pop.querySelector('.loc-pop-search');
      function render(q) {
        q = U.trim(q || '');
        var arr = pool(kind).filter(function (v) { return !q || v.indexOf(q) >= 0; });
        var html = '<button type="button" class="loc-pop-opt' + (hidden.value ? '' : ' on') + '" data-v="">' +
          '<span>不选择' + ph + '</span>' + (hidden.value ? '' : '<em>✓</em>') + '</button>';
        html += arr.map(function (v) {
          return '<button type="button" class="loc-pop-opt' + (v === hidden.value ? ' on' : '') + '" data-v="' + U.esc(v) + '">' +
            '<span>' + U.esc(v) + '</span>' + (v === hidden.value ? '<em>✓</em>' : '') + '</button>';
        }).join('');
        list.innerHTML = html || '<div class="loc-pop-empty">没有匹配的' + ph + '</div>';
      }
      render('');
      search.addEventListener('input', function () { render(search.value); });
      search.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { closeLocPop(); return; }
        if (e.key === 'Enter') {
          var first = list.querySelector('.loc-pop-opt[data-v]:not([data-v=""])');
          if (first) first.click();
        }
      });
      list.addEventListener('click', function (e) {
        var opt = e.target.closest ? e.target.closest('.loc-pop-opt') : null;
        if (!opt) return;
        var v = opt.getAttribute('data-v') || '';
        setLocValue(box, v, ph);
        if (kind === 'province') setLocValue(cityBox, '', '城市');  /* 换省份后城市失效 */
        closeLocPop();
      });
      document.addEventListener('mousedown', onLocOutside, true);
      document.addEventListener('scroll', onLocScroll, true);
      document.addEventListener('keydown', onLocKey, true);
      window.addEventListener('resize', closeLocPop);
      setTimeout(function () { try { search.focus(); } catch (e2) {} }, 20);
    }

    [provBox, cityBox].forEach(function (box) {
      var kind = box.getAttribute('data-loc-sel');
      var btn = box.querySelector('[data-loc-btn]');
      if (btn) btn.addEventListener('click', function (e) { e.stopPropagation(); open(box, kind); });
    });
    toggle.addEventListener('change', function () {
      closeLocPop();
      region.hidden = !toggle.checked;
    });
  }

  /* 录入表单内「＋ 新增人物」：只建姓名，随后把勾选框就地追加并自动勾上，
     不重渲染表单（避免丢失正在填写的内容）。高亮基于姓名文本，新建后立即生效。 */
  A.dfAddPerson = function (el) {
    U.modal({
      title: '新增人物',
      body: '<div class="field"><label>姓名</label><input id="dfNewPersonName" placeholder="" maxlength="24" autocomplete="off"></div>' +
        '<div class="small muted mt8">建好后会自动勾选，并在事迹内容里把出现的这个名字加粗标出。</div>',
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        {
          text: '添加', cls: 'btn-primary', onClick: function (m) {
            var name = U.trim((U.$('#dfNewPersonName', m) || {}).value || '');
            if (!name) { U.toast('请填写姓名', 'warn'); return false; }
            var dup = (Store.db().subjects || []).some(function (s) { return s.name === name; });
            if (dup) { U.toast('这个名字已存在', 'warn'); return false; }
            var rec = Store.insert('subjects', { name: name, type: 'person', status: 'active' });
            /* 找到触发按钮所在表单的人物勾选区，就地追加一个已勾选的选项 */
            var btn = el && el.closest ? el : null;
            var field = btn ? btn.closest('.field') : null;
            var row = field ? field.querySelector('.chk-row') : null;
            if (row) {
              var lab = document.createElement('label');
              lab.className = 'chk on';
              var cb = document.createElement('input');
              cb.type = 'checkbox'; cb.className = 'sbx'; cb.value = rec.id; cb.checked = true;
              lab.appendChild(cb);
              lab.appendChild(document.createTextNode(name));
              row.appendChild(lab);
              /* 复选框状态切换时同步高亮样式 */
              cb.addEventListener('change', function () { lab.classList.toggle('on', !!cb.checked); });
            }
            U.toast('已添加人物：' + name, 'ok');
            U.closeModal();
            return false;
          }
        }
      ]
    });
    setTimeout(function () { var i = U.$('#dfNewPersonName'); if (i) i.focus(); }, 30);
  };

  function ui() {
    /* 兜底合并：ui.tree 可能由其他入口（如 A.gotoTree）以空对象创建，缺 collapsed/density/q 字段，
       直接读 u.collapsed[y] 会抛 "Cannot read properties of undefined (reading '2018')" */
    var u = global.AppState.ui.tree || (global.AppState.ui.tree = {});
    if (!u.collapsed) u.collapsed = {};
    if (!u.density) u.density = 'year';
    if (u.q === undefined || u.q === null) u.q = '';
    if (u.cselOpen === undefined) u.cselOpen = false;
    return u;
  }

  function currentPerson() {
    var u = ui();
    /* 若已记录的 id 指向已删除 / 失效的人物，回落到第一位有效人物 */
    if (u.person && u.person !== '__all' && !Store.subject(u.person)) u.person = '';
    if (!u.person) {
      var db = Store.db();
      var me = U.pick(db.subjects, function (s) { return s.type === 'person'; });
      u.person = me ? me.id : '';
    }
    return u.person;
  }

  function filtered() {
    var u = ui();
    var list = Store.view().deeds.slice();   /* 只看当前身份的事迹 */
    if (u.person && u.person !== '__all') {
      list = list.filter(function (d) { return (d.subjectIds || []).indexOf(u.person) >= 0; });
    }
    if (u.q) {
      var q = u.q.toLowerCase();
      list = list.filter(function (d) {
        return [d.title, d.content, d.result, (d.keywords || []).join(' '), d.location,
        Store.categoryName(d.categoryId)]
          .join(' ').toLowerCase().indexOf(q) >= 0;
      });
    }
    list.sort(function (a, b) { return new Date(a.occurredAt) - new Date(b.occurredAt); });
    return list;
  }

  Views.tree = function () {
    var db = Store.view();
    var u = ui();
    var list = filtered();
    var person = Store.subject(currentPerson());

    /* 顶部工具条：自定义人物下拉（头像 + 姓名 + 称谓） */
    var persons = db.subjects.filter(function (s) { return s.type === 'person'; });
    var cur = currentPerson();
    var curOpt = cur === '__all' ? null : Store.subject(cur);
    var curAva = (cur === '__all' || !curOpt)
      ? '<span class="csel-ava all">👥</span>'
      : U.avatarOf(curOpt, 'sm');
    var curLabel = (cur === '__all' || !curOpt) ? '所有人的事迹'
      : curOpt.name + (curOpt.title ? '（' + curOpt.title + '）' : '');
    var html = '<div class="tree-bar">' +
      '<div class="csel" id="tpWrap">' +
        '<button type="button" class="csel-btn" data-act="cselToggle" aria-haspopup="listbox" aria-expanded="' + (u.cselOpen ? 'true' : 'false') + '">' +
          curAva +
          '<span class="csel-name">' + U.esc(curLabel) + '</span>' +
          '<svg class="csel-arrow' + (u.cselOpen ? ' up' : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>' +
        '</button>' +
        '<div class="csel-panel"' + (u.cselOpen ? '' : ' hidden') + '>' +
          persons.map(function (s) {
            var on = cur === s.id;
            return '<button type="button" class="csel-opt' + (on ? ' on' : '') + '" data-act="cselPick" data-id="' + s.id + '">' +
              U.avatarOf(s, 'sm') +
              '<span class="csel-opt-txt"><b>' + U.esc(s.name) + '</b>' + (s.title ? '<i>' + U.esc(s.title) + '</i>' : '') + '</span>' +
              (on ? '<span class="csel-tick">✓</span>' : '') + '</button>';
          }).join('') +
          (persons.length ? '<div class="csel-div"></div>' : '') +
          '<button type="button" class="csel-opt' + (cur === '__all' ? ' on' : '') + '" data-act="cselPick" data-id="__all">' +
            '<span class="csel-ava all">👥</span><span class="csel-opt-txt"><b>所有人的事迹</b></span>' +
            (cur === '__all' ? '<span class="csel-tick">✓</span>' : '') + '</button>' +
        '</div>' +
      '</div>' +
      '<input id="tq" placeholder="" value="' + U.esc(u.q || '') + '" data-input="treeSearch">' +
      '<span class="spacer"></span>' +
      '<span class="muted small">' + list.length + ' 件事 · 跨度 ' + spanText(list) + '</span>' +
      '<button class="btn btn-primary btn-sm" data-act="newDeed">＋ 添加一件事</button>' +
      '</div>';

    if (!list.length) {
      return html + '<div class="card"><div class="empty"><span class="ico">🌱</span>这段时间还没有记录。<br>' +
        '<button class="btn btn-sm btn-primary mt8" data-act="newDeed">写下第一件事</button></div></div>';
    }

    /* 按年份分段：年份做大标题 + 一条渐隐横线，事件以卡片平铺在下。
       不再画竖轴和年份刻度尺——两者信息与年份标题重复，还会在左右各留一条空白。 */
    var years = U.uniq(list.map(function (d) { return String(d.occurredAt).slice(0, 4); }));
    html += '<div class="yt">';
    years.forEach(function (y) {
      var inYear = list.filter(function (d) { return String(d.occurredAt).slice(0, 4) === y; });
      var collapsed = !!u.collapsed[y];
      html += '<section class="yt-sec' + (collapsed ? ' collapsed' : '') + '" id="y' + y + '">' +
        '<header class="yt-hd" data-act="toggleYear" data-y="' + y + '" title="' + (collapsed ? '展开' : '收起') + y + ' 年">' +
          '<span class="yt-yr">' + y + '</span>' +
          '<span class="yt-cnt">' + inYear.length + ' 件</span>' +
          '<span class="yt-rule"></span>' +
          '<span class="yt-fold">' + (collapsed ? '展开' : '收起') + '</span>' +
          '<button class="btn btn-sm btn-ghost yt-add" data-act="newDeedAt" data-y="' + y + '">＋ 补一件</button>' +
        '</header>' +
        (collapsed ? '' : '<div class="yt-grid">' + inYear.map(leafCard).join('') + '</div>') +
        '</section>';
    });
    html += '</div>';

    /* 人物小档 */
    if (person) {
      html = '<div class="card mb14"><div class="card-bd">' +
        '<div class="row-between"><div style="display:flex;gap:12px;align-items:center">' +
        U.avatarOf(person, 'lg') +
        '<div><div style="font-size:17px;font-weight:700">' + U.esc(person.name) + '</div>' +
        '<div class="small muted">' + U.esc(person.title || '') + ' · ' + U.esc(person.org || '') + '</div>' +
        '<div class="small" style="margin-top:4px;color:var(--text-2)">' + U.esc(person.intro || '') + '</div>' +
        '</div></div>' +
        '<div class="btn-row"><button class="btn btn-sm" data-act="nav" data-id="people">人物管理</button>' +
        '<button class="btn btn-sm btn-ghost" data-act="editIntro" data-id="' + person.id + '">✏️ 编辑简介</button>' +
        '<button class="btn btn-sm" data-act="nav" data-id="chronicle">生成年谱</button></div>' +
        '</div></div></div>' + html;
    }
    return html;
  };

  function spanText(list) {
    if (!list.length) return '—';
    var a = new Date(list[0].occurredAt).getFullYear();
    var b = new Date(list[list.length - 1].occurredAt).getFullYear();
    return (b - a + 1) + ' 年';
  }

  var WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  /* 单条事迹卡：左侧日期块，右侧标题 / 摘要 / 标签，卡片左边一道主题色 */
  function leafCard(d) {
    var dt = new Date(d.occurredAt);
    var m = dt.getMonth() + 1, day = dt.getDate();
    var assets = (d.attachmentIds || []).length;
    var cat = Store.category(d.categoryId);
    var col = cat ? themeColor(cat.name) : '#5a6781';
    return '<article class="yt-card click" data-act="openDeed" data-id="' + d.id + '" style="--tc:' + col + '">' +
      '<div class="yt-date"><b>' + m + '.' + day + '</b><i>' + WEEK[dt.getDay()] + '</i></div>' +
      '<div class="yt-body">' +
        '<h4 class="yt-title">' + U.esc(d.title) + (d.status === 'draft' ? ' <span class="tag warn">草稿</span>' : '') + '</h4>' +
        '<p class="yt-sum">' + U.esc(U.summary(d.content, 64)) + '</p>' +
        '<div class="yt-meta">' +
          (cat ? '<span class="tag" style="background:' + col + '1f;border-color:' + col + '55;color:' + col + '">' + U.esc(cat.name) + '</span>' : '') +
          (d.location ? '<span class="yt-dot">·</span><span class="muted small">' + U.esc(d.location) + '</span>' : '') +
          (assets ? '<span class="yt-dot">·</span><span class="muted small">📎 ' + assets + '</span>' : '') +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function themeColor(name) {
    /* 优先用主题里自定义的颜色（categories[].color），否则回落到默认配色 */
    try {
      var db = global.Store.db();
      var c = db.categories.filter(function (x) { return x.name === name; })[0];
      if (c && c.color) return c.color;
    } catch (err) { /* Store 未就绪时走默认 */ }
    var map = {
      '求学成长': '#1b58c4', '职业生涯': '#0f6f7a', '技术钻研': '#6b3fa0',
      '家庭生活': '#137a4d', '荣誉时刻': '#b06a00', '公益服务': '#c0341d', '健康与转折': '#5a6781'
    };
    return map[name] || '#5a6781';
  }
  global.themeColor = themeColor;

  /* ---------- 交互 ---------- */
  A.cselToggle = function () {
    var u = ui();
    u.cselOpen = !u.cselOpen;
    global.reRender();
    if (u.cselOpen) {
      /* 点面板外自动收起 */
      setTimeout(function () {
        document.addEventListener('click', function h(e) {
          document.removeEventListener('click', h);
          var wrap = U.$('#tpWrap');
          if (wrap && !wrap.contains(e.target) && ui().cselOpen) { ui().cselOpen = false; global.reRender(); }
        });
      }, 0);
    }
  };
  A.cselPick = function (el, ds) {
    ui().person = ds.id;
    ui().cselOpen = false;
    global.reRender();
  };
  A.treeSearch = function () {
    ui().q = U.trim((U.$('#tq') || {}).value);
    global.reRender();
    var i = U.$('#tq'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  };
  A.toggleYear = function (el, ds) {
    var u = ui();
    u.collapsed[ds.y] = !u.collapsed[ds.y];
    global.reRender();
  };
  A.jumpYear = function (el, ds) {
    var n = document.getElementById('y' + ds.y);
    if (n && n.scrollIntoView) { try { n.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { } }
  };
  A.newDeedAt = function (el, ds) {
    rememberBack();
    global.go('#/deed/new/year:' + ds.y);
  };

  /* 编辑时间树人物小档的简介 */
  A.editIntro = function (el, ds) {
    var p = Store.subject(ds.id);
    if (!p) return;
    var m = U.modal({
      title: '编辑简介', narrow: true,
      body: '<div class="field"><label>一句话介绍（显示在时间树人物小档）</label>' +
        '<textarea id="introInput" style="min-height:90px">' + U.esc(p.intro || '') + '</textarea></div>',
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        {
          text: '保存', cls: 'btn-primary', onClick: function (mm) {
            var v = U.trim((U.$('#introInput', mm) || {}).value);
            Store.update('subjects', p.id, { intro: v });
            U.toast('简介已更新', 'ok');
            global.reRender();
          }
        }
      ]
    });
    setTimeout(function () { var t = U.$('#introInput', m); if (t) t.focus(); }, 60);
  };

  /* 打开材料库附件：按 id 取 url，dataURL 交给 U.openAsset 转 blob 后查看 */
  A.openAssetById = function (el, ds) {
    var a = U.pick(Store.db().assets, function (x) { return x.id === ds.id; });
    if (!a || !a.url) { U.toast('文件不存在或没有地址', 'warn'); return; }
    U.openAsset(a.url, a.name);
  };

  /* ---------- 故事卡片 ---------- */
  A.openDeed = function (el, ds) {
    var d = Store.deed(ds.id);
    if (!d) return;
    var assets = (d.attachmentIds || []).map(function (i) { return U.pick(Store.db().assets, function (a) { return a.id === i; }); }).filter(Boolean);
    var cat = Store.category(d.categoryId);
    var photos = '<div class="dcard-assets">' + (assets.length ? assets.map(function (a) {
      var box;
      if (a.url && (a.type === 'image' || a.type === 'video')) {
        box = '<div class="asset-ph" style="width:150px">' + global.assetPreview(a, 90) +
          '<span class="small">' + U.esc(a.name) + '</span></div>';
      } else {
        var ico = { image: '🖼', video: '🎬', doc: '📄', link: '🔗', audio: '🔊' }[a.type] || '📎';
        box = '<div class="asset-ph" title="' + U.esc(a.note || a.name || '') + '"><span>' + ico + '</span>' +
          '<span class="small">' + U.esc(a.name) + '</span></div>';
      }
      /* 任何附件都可点开：dataURL / blob 走 U.openAsset 转换，http/相对路径直接打开 */
      return a.url
        ? '<span class="asset-link click" data-act="openAssetById" data-id="' + U.esc(a.id) + '" title="打开：' + U.esc(a.name) + '">' + box + '</span>'
        : box;
    }).join('') : '<div class="muted small">还没有佐证材料，可以点「编辑」补照片、视频或任何文件</div>') + '</div>';

    /* 相关链接：名称 + 网址，仅允许 http/https，避免 javascript: 等危险协议 */
    var safeLinks = (d.links || []).filter(function (l) {
      return l && /^https?:\/\//i.test(U.trim(l.url || ''));
    });
    var linksHtml = safeLinks.length
      ? '<div class="doc-h mt14">相关链接</div><div class="dcard-links">' + safeLinks.map(function (l) {
          var url = U.trim(l.url);
          var nm = U.trim(l.name) || url;
          return '<a class="dcard-link" href="' + U.esc(url) + '" target="_blank" rel="noopener noreferrer">' +
            '<span class="dcard-link-ico">🔗</span><span class="dcard-link-name">' + U.esc(nm) + '</span>' +
            '<span class="dcard-link-url">' + U.esc(url.replace(/^https?:\/\//i, '')) + '</span></a>';
        }).join('') + '</div>'
      : '';

    var whenText = U.fmtDate(d.occurredAt).replace(/-/g, '.');
    if (d.startedAt) whenText = U.fmtDate(d.startedAt).replace(/-/g, '.') + ' → ' + whenText;
    var body = '<div class="dcard">' +
      '<div class="dcard-when">' + whenText +
      (d.location ? '　·　' + U.esc(d.location) : '') + '</div>' +
      '<h2 class="dcard-title">' + U.esc(d.title) + '</h2>' +
      (cat ? '<span class="tag" style="background:' + themeColor(cat.name) + '22;border-color:' + themeColor(cat.name) + '55;color:' + themeColor(cat.name) + '">' + U.esc(cat.name) + '</span> ' : '') +
      '<div class="dcard-text mt14">' + U.hlPersons(d.content, (d.subjectIds || []).map(Store.subjectName), { nl: true }) + '</div>' +
      (d.result ? '<div class="dcard-res mt14"><b>收获</b><div>' + U.esc(d.result).replace(/\n+/g, '<br>') + '</div></div>' : '') +
      linksHtml +
      '<div class="doc-h mt14">佐证材料</div>' + photos +
      '<div class="small muted mt14">人物：' + (d.subjectIds || []).map(Store.subjectName).join('、') +
      (d.source ? '　|　出处：' + U.esc(d.source) : '') + '</div>' +
      '</div>';

    /* 刚种到时间树上时：底部按钮为 删除 / 分享 / 完成（关闭卡片）；
       平时打开的详情卡仍为 删除 / 分享 / 编辑 */
    var just = !!(ds && ds.justPlanted);
    var footButtons = [
      { text: '删除', cls: 'btn-ghost', onClick: function () { delDeed(d.id); } },
      { text: '分享', cls: 'btn-ghost', onClick: function () { setTimeout(function () { global.shareDeed(d.id); }, 60); } }
    ];
    if (just) footButtons.push({ text: '完成', cls: 'btn-primary' });
    else footButtons.push({
      text: '编辑', cls: 'btn-primary', onClick: function () {
        U.closeModal();
        setTimeout(function () { A.editDeed(null, { id: d.id }); }, 60);
      }
    });

    U.modal({
      title: '', body: body,
      buttons: footButtons
    });
  };

  function delDeed(id) {
    var d = Store.deed(id);
    U.confirm('确定删除「' + d.title + '」？删除后会移入回收站，可以随时还原。', function () {
      Store.removeDeed(id);
      U.toast('已移入回收站', 'ok');
      global.reRender();
    }, '删除');
  }

  /* ---------- 录入 / 编辑 ---------- */
  function rememberBack() {
    var h = location.hash || '#/overview';
    global.deedBackHash = (h.indexOf('#/deed') === 0) ? '#/overview' : h;
  }

  /* 添加/编辑走独立页面，不再用弹窗：主题详情页带 categoryId，概览页不带。 */
  A.newDeed = function (el, ds) {
    var cat = (ds && ds.categoryId) ? ds.categoryId : '';
    rememberBack();
    global.go(cat ? ('#/deed/new/' + encodeURIComponent(cat)) : '#/deed/new');
  };
  A.editDeed = function (el, ds) {
    rememberBack();
    global.go('#/deed/edit/' + encodeURIComponent(ds.id));
  };

  function deedForm(d, presetYear, presetCategoryId, opts) {
    opts = opts || {};
    var isNew = !d;
    var isPage = !!opts.page;
    var pageRoot = opts.root || null;
    var db = Store.view();   /* 主题下拉只列当前身份的主题 */
    var dateVal = isNew
      ? (presetYear ? presetYear + '-01-01' : U.now().slice(0, 10))
      : String(d.occurredAt).slice(0, 10);
    var startVal = isNew ? '' : (d.startedAt ? String(d.startedAt).slice(0, 10) : '');
    d = d || {
      title: '', subjectIds: [currentPerson()], occurredAt: '', startedAt: '', location: '',
      categoryId: presetCategoryId || '',
      content: '', result: '', keywords: [], source: '', status: 'done', attachmentIds: [], links: []
    };

    /* 链接：编辑时回填已有链接；名称 + 网址成对，可增删行 */
    var links = (d.links || []).map(function (l) { return { name: l.name || '', url: l.url || '' }; });

    /* 附件：编辑时载入已有材料；新增时从空开始。上传即落盘服务器，取消录入不会留下脏数据 */
    var files = (d.attachmentIds || []).map(function (id) {
      var a = U.pick(db.assets, function (x) { return x.id === id; });
      if (!a) return null;
      return {
        assetId: a.id, name: a.name, size: a.size || 0, mime: a.mime || '',
        url: a.url || '', type: a.type || 'doc', state: 'done'
      };
    }).filter(Boolean);
    var busy = false;

    var upField = '<div class="field full"><label>附件</label>' +
      '<div class="up-zone" id="dfUpZone">' +
        '<input type="file" id="dfUpInput" multiple style="display:none">' +
        '<div class="up-zone-in">' +
          '<span class="up-ico">⇪</span>' +
          '<span class="up-txt"><b>点击选择文件</b><span class="up-or">或把文件拖到这里</span></span>' +
          '<span class="up-sub">任意格式 · 可多选 · 单文件 ≤ 30MB</span>' +
        '</div>' +
      '</div>' +
      '<div class="up-list" id="dfUpList"></div>' +
      '</div>';

    /* 链接：一行「链接名称 + 具体链接」，可增删 */
    var linkField = '<div class="field full"><label>链接</label>' +
      '<div class="lk-list" id="dfLinkList"></div>' +
      '<button type="button" class="lk-add" id="dfLinkAdd">＋ 新增链接</button>' +
      '</div>';

    var body = '<div class="form-grid">' +
      global.uiField('事件', '<input name="title" value="' + U.esc(d.title) + '" placeholder="">', true, true) +
      global.uiField('时间', '<input type="date" name="occurredAt" value="' + U.esc(dateVal) + '">', true) +
      global.uiField('起始时间', '<input type="date" name="startedAt" value="' + U.esc(startVal) + '">') +
      global.uiField('地点', locationField(d.location)) +
      global.uiField('人物', '<div class="chk-row">' + db.subjects.map(function (s) {
        var on = (d.subjectIds || []).indexOf(s.id) >= 0;
        return '<label class="chk' + (on ? ' on' : '') + '"><input type="checkbox" class="sbx" value="' + s.id + '"' + (on ? ' checked' : '') + '>' + U.esc(s.name) + '</label>';
      }).join('') + '</div>' +
        '<button type="button" class="btn btn-sm btn-ghost df-add-person" data-act="dfAddPerson">＋ 新增人物</button>', false, true) +
      global.uiField('主题', '<select name="categoryId"><option value="">未归类</option>' +
        db.categories.map(function (c) { return '<option value="' + c.id + '"' + (d.categoryId === c.id ? ' selected' : '') + '>' + U.esc(c.name) + '</option>'; }).join('') + '</select>', true) +
      global.uiField('内容', '<textarea name="content" id="dfContent" style="min-height:140px" placeholder="">' + U.esc(d.content) + '</textarea>', true, true) +
      global.uiField('收获', '<textarea name="result" style="min-height:70px" placeholder="">' + U.esc(d.result) + '</textarea>', false, true) +
      linkField +
      upField +
      '</div>';

    var m;
    if (isPage && pageRoot) {
      /* 独立页面：核心录入不再挤在弹窗里，表单区更宽、留白更舒展 */
      pageRoot.innerHTML = '<div class="deed-page">' +
        '<div class="deed-page-head">' +
          '<div class="deed-page-heading">' +
            '<h2>' + (isNew ? '添加一件事' : '编辑这件事') + '</h2>' +
            '<p>把一件事写清楚：起因、经过、结果，哪怕只有一句话，以后也能顺着它想起当年。</p>' +
          '</div>' +
          '<button type="button" class="btn btn-sm deed-back" data-act="deedBack"><span class="bk-txt">返回</span></button>' +
        '</div>' +
        '<div class="deed-page-card">' + body +
          '<div class="deed-page-foot">' +
            '<button type="button" class="btn btn-ghost" id="deedCancel">取消</button>' +
            '<button type="button" class="btn btn-primary" id="deedSave">' + (isNew ? '种到时间树上' : '保存这件事') + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
      m = pageRoot;
      var cancelBtn = U.$('#deedCancel', m), saveBtn = U.$('#deedSave', m);
      if (cancelBtn) cancelBtn.addEventListener('click', function () { global.go(opts.back || '#/overview'); });
      if (saveBtn) saveBtn.addEventListener('click', function () { save(m); });
      setTimeout(function () { var t = U.$('[name="title"]', m); if (t) t.focus(); }, 30);
    } else {
      m = U.modal({
        title: isNew ? '添加一件事' : '编辑这件事',
        body: body, wide: true,
        buttons: [
          { text: '取消', cls: 'btn-ghost' },
          {
            text: isNew ? '种到时间树上' : '保存', cls: 'btn-primary', onClick: function (mm) { return save(mm); }
          }
        ]
      });
    }

    /* ---------- 地点：省市联动 + 勾选显隐 ---------- */
    bindLoc(m);

    /* ---------- 链接：名称 + 网址，可增删 ---------- */
    var linkList = U.$('#dfLinkList', m), linkAdd = U.$('#dfLinkAdd', m);

    function renderLinks() {
      if (!linkList) return;
      linkList.innerHTML = links.map(function (l, i) {
        return '<div class="lk-row" data-lk-row="' + i + '">' +
          '<input type="text" class="lk-name" data-lk="name" data-i="' + i + '" value="' + U.esc(l.name) + '" placeholder="链接名称">' +
          '<input type="text" class="lk-url" data-lk="url" data-i="' + i + '" value="' + U.esc(l.url) + '" placeholder="https://…">' +
          '<span class="lk-del" data-lkdel="' + i + '" title="移除这条链接">×</span>' +
          '</div>';
      }).join('');
    }
    if (linkList) {
      if (!links.length) links.push({ name: '', url: '' });
      renderLinks();
      linkList.addEventListener('input', function (e) {
        var el = e.target;
        if (!el.getAttribute || !el.getAttribute('data-lk')) return;
        var i = parseInt(el.getAttribute('data-i'), 10);
        if (!links[i]) return;
        links[i][el.getAttribute('data-lk')] = el.value;
      });
      linkList.addEventListener('click', function (e) {
        var del = e.target.closest('[data-lkdel]');
        if (!del) return;
        links.splice(parseInt(del.getAttribute('data-lkdel'), 10), 1);
        if (!links.length) links.push({ name: '', url: '' });
        renderLinks();
      });
      if (linkAdd) linkAdd.addEventListener('click', function () {
        links.push({ name: '', url: '' });
        renderLinks();
        var rows = U.$$('.lk-name', linkList);
        if (rows.length) rows[rows.length - 1].focus();
      });
    }

    /* ---------- 上传区交互 ---------- */
    var zone = U.$('#dfUpZone', m), input = U.$('#dfUpInput', m), list = U.$('#dfUpList', m);

    function icoOf(type) { return { image: '🖼', video: '🎬', audio: '🎙', doc: '📄' }[type] || '📎'; }

    function renderFiles() {
      list.innerHTML = files.map(function (f, i) {
        var thumb = (f.state === 'done' && f.type === 'image' && f.url)
          ? '<img src="' + U.esc(f.url) + '" alt="">'
          : '<span class="up-file-ico">' + icoOf(f.type) + '</span>';
        var st = f.state === 'up' || f.state === 'wait'
          ? '<span class="up-st">上传中…</span>'
          : f.state === 'err'
            ? '<span class="up-st err" title="' + U.esc(f.msg || '') + '">上传失败</span>'
            : '<span class="up-st">' + Store.fmtSize(f.size) + '</span>';
        var open = (f.state === 'done' && /^\/|^https?:/i.test(f.url || ''))
          ? '<a class="up-open" href="' + U.esc(f.url) + '" target="_blank" rel="noopener">打开</a>' : '';
        return '<div class="up-item' + (f.state === 'err' ? ' bad' : '') + '">' +
          '<span class="up-thumb">' + thumb + '</span>' +
          '<span class="up-nm" title="' + U.esc(f.name) + '">' + U.esc(f.name) + '</span>' +
          st + open +
          '<span class="up-del" data-updel="' + i + '" title="移除">×</span>' +
          '</div>';
      }).join('');
      if (zone.classList) zone.classList.toggle('has', files.length > 0);
    }

    function pump() {
      if (busy) return;
      var it = U.pick(files, function (x) { return x.state === 'wait'; });
      if (!it) return;
      busy = true; it.state = 'up'; renderFiles();
      Store.uploadFile(it.file).then(function (r) {
        busy = false;
        if (r.ok) {
          it.state = 'done';
          it.url = r.file.url;
          it.mime = r.file.mime || it.mime;
          it.type = Store.assetFromUpload({ name: it.name, mime: it.mime }).type;
          it.upl = r.file;
        } else {
          it.state = 'err'; it.msg = r.msg || '上传失败';
        }
        renderFiles(); pump();
      });
    }

    function addFiles(fl) {
      var list2 = Array.prototype.slice.call(fl || []);
      if (!list2.length) return;
      if (!global.Auth.isLoggedIn()) { U.toast('游客不能上传文件，请先登录', 'warn'); return; }
      list2.forEach(function (f) {
        files.push({ name: f.name, size: f.size, mime: f.type || '', type: '', url: '', state: 'wait', file: f });
      });
      renderFiles(); pump();
    }

    if (zone && input && list) {
      zone.addEventListener('click', function () { input.click(); });
      input.addEventListener('change', function () { addFiles(input.files); input.value = ''; });
      ['dragenter', 'dragover'].forEach(function (ev) {
        zone.addEventListener(ev, function (e) {
          e.preventDefault(); if (zone.classList) zone.classList.add('over');
        });
      });
      ['dragleave', 'drop'].forEach(function (ev) {
        zone.addEventListener(ev, function (e) {
          e.preventDefault();
          if (zone.classList) zone.classList.remove('over');
        });
      });
      zone.addEventListener('drop', function (e) {
        if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files);
      });
      list.addEventListener('click', function (e) {
        var del = e.target.closest('[data-updel]');
        if (!del) return;
        e.stopPropagation();
        files.splice(parseInt(del.getAttribute('data-updel'), 10), 1);
        renderFiles();
      });
      renderFiles();
    }

    function save(mm) {
      var fd = U.formData(mm);
      if (files.some(function (f) { return f.state === 'wait' || f.state === 'up'; })) {
        U.toast('文件还在上传，稍等一下再保存', 'warn'); return false;
      }
      if (files.some(function (f) { return f.state === 'err'; })) {
        U.toast('有文件上传失败，请移除后重新上传', 'err'); return false;
      }
      /* 上传成功的文件登记为材料（assets），拿到材料 id 挂到事迹上 */
      var attIds = files.map(function (f) {
        if (f.assetId) return f.assetId;
        var a = Store.assetFromUpload({ id: f.upl && f.upl.id, name: f.name, url: f.url, mime: f.mime, size: f.size });
        if (f.type) a.type = f.type;
        var saved = Store.insert('assets', a);
        f.assetId = saved ? saved.id : '';
        return f.assetId;
      }).filter(Boolean);

      /* 地点：自定义必填；勾选后把省份、城市一并合成，兼容旧版 name=location 单框 */
      var locCustom = U.trim(fd.locCustom || U.trim(fd.location || ''));
      if (!locCustom) { U.toast('请填写自定义地点', 'err'); return false; }
      var useRegion = fd.locUseRegion === true || (Array.isArray(fd.locUseRegion) && fd.locUseRegion.length > 0);
      var locProvince = useRegion ? U.trim(fd.locProvince || '') : '';
      var locCitySel = useRegion ? U.trim(fd.locCitySel || '') : '';
      var fullLocation = [locProvince, locCitySel, locCustom].filter(Boolean).join(' · ');

      /* 链接：过滤空行；填了名称但没网址要提示；网址自动补 https:// */
      var cleanLinks = [];
      for (var li = 0; li < links.length; li++) {
        var nm = U.trim(links[li].name), url = U.trim(links[li].url);
        if (!nm && !url) continue;
        if (!url) { U.toast('第 ' + (li + 1) + ' 条链接还没填网址', 'err'); return false; }
        if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
        cleanLinks.push({ name: nm || url, url: url });
      }

      var payload = {
        title: U.trim(fd.title),
        occurredAt: fd.occurredAt ? new Date(fd.occurredAt + 'T09:00:00').toISOString() : U.now(),
        startedAt: fd.startedAt ? new Date(fd.startedAt + 'T09:00:00').toISOString() : '',
        location: fullLocation,
        categoryId: fd.categoryId || '',
        profileId: (d && d.profileId) || Store.currentProfileId(),
        content: U.trim(fd.content),
        result: U.trim(fd.result),
        keywords: (d && d.keywords) || [],
        source: (d && d.source) || '本人回忆',
        status: (d && d.status) || 'done',
        subjectIds: U.checkedValues(mm, '.sbx'),
        attachmentIds: attIds,
        links: cleanLinks
      };
      if (!payload.title) { U.toast('先写清这是一件什么事', 'err'); return false; }
      if (!payload.occurredAt) { U.toast('请选择发生时间', 'err'); return false; }
      if (!payload.categoryId) { U.toast('请选择一个主题', 'err'); return false; }
      if (!payload.content) { U.toast('写下事情的经过', 'err'); return false; }
      var deedId;
      if (isNew) {
        var o = Store.insert('deeds', payload);
        deedId = o.id;
        U.toast('已种到时间树上', 'ok');
      } else {
        deedId = d.id;
        Store.snapshot(d.id, '编辑前留档');
        Store.update('deeds', d.id, payload);
        U.toast('已保存', 'ok');
      }
      syncAssetLinks(deedId, payload.attachmentIds);
      if (isPage) {
        /* 独立页保存后回到来处（主题详情 / 概览 / 时间树），不弹详情窗打断流程 */
        global.go(opts.back || '#/overview');
      } else if (isNew) {
        global.reRender();
        A.openDeed(null, { id: o.id, justPlanted: true });
      } else {
        global.reRender();
      }
    }
    function syncAssetLinks(deedId, attIds) {
      if (!deedId) return;
      Store.db().assets.forEach(function (a) {
        if (attIds.indexOf(a.id) >= 0) a.deedIds = U.uniq((a.deedIds || []).concat(deedId));
        else a.deedIds = (a.deedIds || []).filter(function (x) { return x !== deedId; });
      });
      Store.save();
    }
  }
  global.deedForm = deedForm;
})(window);
