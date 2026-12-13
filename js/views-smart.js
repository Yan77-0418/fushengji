/* 智能整理：一股脑的文字 / 图片 / 视频 → 本地规则自动拆分、提取、归类为事迹草稿 */
(function (global) {
  'use strict';
  var Views = global.Views || (global.Views = {});
  var A = U.Actions;

  /* 主题关键词库（本地规则归类的依据；与 seed 的 7 个主题对应） */
  var THEME_KEYS = {
    '求学成长': ['上学', '入学', '考', '学校', '毕业', '自学', '文凭', '学历', '同学', '录取', '读书', '教育', '培训'],
    '职业生涯': ['入职', '上班', '班组', '班长', '岗位', '抢修', '保电', '退休', '单位', '同事', '所里', '现场', '工区', '变电', '检修', '值守', '送电', '复电'],
    '技术钻研': ['专利', '工具', '创新', '改造', '数据', '系统', '无人机', '巡检', '模型', '研发', '装置', '图纸', '效率', '平台', '数字化'],
    '家庭生活': ['结婚', '女儿', '儿子', '母亲', '父亲', '妈妈', '爸爸', '生日', '寿', '家里', '孩子', '请假', '婚房', '团圆'],
    '荣誉时刻': ['奖', '劳模', '称号', '标兵', '能手', '表彰', '先进', '上台', '领奖', '荣誉', '证书', '案例', '标杆', '评选'],
    '公益服务': ['志愿', '帮扶', '助学', '捐助', '捐款', '公益', '服务队', '结对', '资助', '山区'],
    '健康与转折': ['病', '住院', '医院', '去世', '慢下来', '转折', '康复', '遗物', '辞世']
  };

  function smart() { return global.AppState.ui.smart || (global.AppState.ui.smart = { text: '', files: [], candidates: null }); }

  Views.smart = function () {
    var s = smart();
    /* 上下堆叠版式：输入卡在上，说明卡在下，单栏自适应任意屏宽；卡片间 16px 留白与主题页一致 */
    var html = '<div class="mb16">' +
      global.uiCard('把材料一股脑地丢进来',
      '<div class="small muted mb8">零碎的记录、聊天记录式的段落、想到哪写到哪的流水账，都可以整段粘贴进来；' +
      '照片、视频、Word、PDF 等文件也可以一起选上。文字和文件一起粘贴 / 拖进来时会自动分开：文字留在上面文本框、文件进下面附件区。' +
      '系统会按时间和语义自动拆成一条条事迹、归到相应主题，你确认后一键导入。</div>' +
      '<div class="field"><label>文字材料（整段粘贴）</label>' +
      '<textarea id="smText" data-input="smartText" style="min-height:150px" placeholder="">' + U.esc(s.text || '') + '</textarea></div>' +
      '<div class="field"><label>附件（图片 / 视频 / 文档，可多选）</label>' +
      '<label class="dropzone" for="smFiles">' +
        '<span class="dz-ico" aria-hidden="true">' + U.ico('clip') + '</span>' +
        '<span class="dz-txt"><b>点击选择文件</b><span>图片、视频、Word、PDF 等均可；支持多选、可拖拽进来</span></span>' +
        '<span class="dz-go">浏览文件 ›</span>' +
      '</label>' +
      '<input type="file" id="smFiles" class="visually-hidden" multiple>' +
      '<div id="smFileList" class="mt8">' + fileChips(s.files) + '</div></div>' +
      '<div class="btn-row mt16 sm-act-row"><button class="btn btn-primary" data-act="smartAnalyze">✨ 开始识别拆分</button>' +
      (s.candidates ? '<button class="btn btn-ghost" data-act="smartReset">清空重来</button>' : '') + '</div>' +
      '<div class="note-strip mt16">识别全部在本机完成：按段落 / 序号 / 年份拆分，按关键词归主题、按姓名认人物；导入后为「草稿」状态，概览里带「草稿」标，随时点开补充。</div>') +
      '</div>';

    if (s.candidates) html += candidatesHtml(s);

    html += '<div class="mb14">' +
      global.U.guideCard('它能做什么', [
        { icon: 'split', head: '自动拆分', txt: '一大段按换行、序号（一、/ 1.）、年份拆成多条事迹。' },
        { icon: 'search', head: '提取信息', txt: '每条提取发生时间、地点、相关人物。' },
        { icon: 'folder', head: '归入主题', txt: '按内容关键词归到人生主题（求学 / 职业 / 技术 / 家庭 / 荣誉 / 公益 / 转折）。' },
        { icon: 'clip', head: '登记材料', txt: '上传的图片 / 视频 / Word、PDF 等文档都登记为材料，可勾选挂到对应事迹上。' }
      ], '', true) + '</div>';
    return html;
  };

  /* 混合粘贴/拖放：从剪贴板或 dataTransfer 里取出文件（含 items 里的截图/图片） */
  function dataFiles(dt) {
    var arr = [];
    try {
      if (dt && dt.files && dt.files.length) arr = Array.prototype.slice.call(dt.files);
      if (!arr.length && dt && dt.items && dt.items.length) {
        for (var i = 0; i < dt.items.length; i++) {
          var it = dt.items[i];
          if (it && it.kind === 'file') {
            var f = typeof it.getAsFile === 'function' ? it.getAsFile() : null;
            if (f) arr.push(f);
          }
        }
      }
    } catch (e) { }
    /* 剪贴板截图常无文件名，补一个带扩展名的默认名，保证能识别类型并正常显示 */
    arr.forEach(function (f, i) {
      if (!f.name) {
        var ext = (f.type || '').split('/')[1] || ('file' + i);
        try { Object.defineProperty(f, 'name', { value: '粘贴材料_' + Date.now() + '_' + i + '.' + ext, configurable: true }); } catch (e) { }
      }
    });
    return arr;
  }
  /* 把文字插入文本框当前光标处并同步状态（handleFiles 会 reRender，状态先存好才不丢） */
  function insertIntoText(text, atCursor) {
    if (!text) return;
    var s = smart();
    var ta = U.$('#smText');
    if (!ta) { s.text = (s.text || '') + text; return; }
    var v = ta.value || '';
    if (atCursor) {
      var st = ta.selectionStart == null ? v.length : ta.selectionStart;
      var en = ta.selectionEnd == null ? st : ta.selectionEnd;
      ta.value = v.slice(0, st) + text + v.slice(en);
      try { ta.setSelectionRange(st + text.length, st + text.length); } catch (e) { }
    } else {
      ta.value = (v ? v + '\n' : '') + text;
      try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) { }
    }
    s.text = ta.value;
  }

  /* 渲染后直连事件（不依赖全局委托，双保险）＋ 拖放支持 */
  Views.smart.mount = function (view) {
    var inp = view.querySelector('#smFiles');
    if (inp) {
      inp.addEventListener('change', function () { A.smartFiles(inp, inp.dataset); });
    }
    /* 文本框：混合粘贴/拖放时，文字留在框里，文件分到附件区 */
    var ta = view.querySelector('#smText');
    if (ta) {
      ta.addEventListener('paste', function (e) {
        var files = dataFiles(e.clipboardData);
        if (!files.length) return;               // 纯文字交给浏览器默认粘贴，不改变光标行为
        e.preventDefault();
        insertIntoText(e.clipboardData.getData ? e.clipboardData.getData('text/plain') : '', true);
        handleFiles(files);
      });
      ta.addEventListener('dragover', function (e) { e.preventDefault(); });
      ta.addEventListener('drop', function (e) {
        e.preventDefault();
        insertIntoText(e.dataTransfer && e.dataTransfer.getData ? e.dataTransfer.getData('text/plain') : '', true);
        var files = dataFiles(e.dataTransfer);
        if (files.length) handleFiles(files);
      });
    }
    var dz = view.querySelector('.dropzone');
    if (dz) {
      ['dragenter', 'dragover'].forEach(function (ev) {
        dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('drag'); });
      });
      dz.addEventListener('dragleave', function () { dz.classList.remove('drag'); });
      dz.addEventListener('drop', function (e) {
        e.preventDefault();
        dz.classList.remove('drag');
        /* 往附件区丢图文混排时，文字也归到文本框、文件留在附件区 */
        insertIntoText(e.dataTransfer && e.dataTransfer.getData ? e.dataTransfer.getData('text/plain') : '', false);
        var files = dataFiles(e.dataTransfer);
        if (files.length) handleFiles(files);
      });
    }
  };

  /* 扩展名徽章：pdf→PDF、docx→DOCX；无扩展名或过长显示「文件」 */
  function docExt(name) {
    var m = String(name || '').match(/\.([A-Za-z0-9]{1,6})$/);
    var e = m ? m[1].toUpperCase() : '';
    return (e && e.length <= 6) ? e : '文件';
  }
  function fmtSize(n) {
    if (n == null || isNaN(n)) return '';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }

  function fileChips(files) {
    if (!files.length) return '<span class="muted small dz-empty">尚未选择文件，选好后会以缩略卡片列在这里</span>';
    /* 预览卡片：图片缩略图、视频内嵌播放器（blob URL 会话内有效）、文档出扩展名徽章卡（点击下载/打开） */
    return '<div class="sm-files">' + files.map(function (f, i) {
      var prev;
      if (f.type === 'image' || f.type === 'video') {
        prev = global.assetPreview
          ? global.assetPreview({ type: f.type, url: f.url, name: f.name }, f.type === 'video' ? 112 : 92)
          : '<div class="asset-big" style="height:92px">' + (f.type === 'video' ? '🎬' : '🖼') + '</div>';
      } else {
        prev = '<span class="asset-big sm-doc click" style="height:92px" data-act="smartOpenFile" data-i="' + i + '" title="点击查看 / 打开文件">' +
          '<span class="sm-doc-badge">' + docExt(f.name) + '</span>' +
          '<span class="sm-doc-size">' + fmtSize(f.size) + '</span>' +
          '</span>';
      }
      var canOpen = !!f.url && f.type !== 'image' && f.type !== 'video';
      return '<div class="sm-file">' +
        '<span class="sm-file-x click" data-act="smartDelFile" data-i="' + i + '" title="移除">×</span>' +
        prev +
        (canOpen
          ? '<span class="sm-file-name click" data-act="smartOpenFile" data-i="' + i + '" title="点击查看：' + U.esc(f.name) + '">' + U.esc(f.name) + '</span>'
          : '<span class="sm-file-name" title="' + U.esc(f.name) + '">' + U.esc(f.name) + '</span>') +
        '</div>';
    }).join('') + '</div>';
  }

  function candidatesHtml(s) {
    var list = s.candidates;
    var head = '<datalist id="smartCityList">' + U.CITY_LIST.map(function (c) {
      return '<option value="' + U.esc(c) + '"></option>';
    }).join('') + '</datalist>' +
      '<div class="card mb14"><div class="card-hd"><h3>识别出 ' + list.length + ' 条候选</h3>' +
      '<span class="muted small">逐条确认或修改后，导入为事迹草稿</span></div><div class="card-bd">';
    var items = list.map(function (c, i) {
      return '<div class="cand-item">' +
        '<div class="row-between mb8"><span class="cand-no">' + (i + 1) + '</span>' +
        '<input class="cand-title" value="' + U.esc(c.title) + '" data-input="candField" data-idx="' + i + '" data-key="title" placeholder="">' +
        '<span class="tag" style="flex:none">' + U.esc(c.categoryName || '未归类') + (c.confidence ? '' : '？') + '</span></div>' +
        '<div class="cand-grid">' +
        '<label>时间<input type="date" value="' + U.esc(c.date || '') + '" data-input="candField" data-idx="' + i + '" data-key="date"></label>' +
        '<label>地点<input list="smartCityList" value="' + U.esc(c.location || '') + '" data-input="candField" data-idx="' + i + '" data-key="location" placeholder=""></label>' +
        '<label>主题<select data-change="candTheme" data-idx="' + i + '">' +
        '<option value="">未归类</option>' +
        Store.view().categories.map(function (ct) {
          return '<option value="' + ct.id + '"' + (c.categoryId === ct.id ? ' selected' : '') + '>' + U.esc(ct.name) + '</option>';
        }).join('') + '</select></label>' +
        '</div>' +
        '<textarea class="cand-body" data-input="candField" data-idx="' + i + '" data-key="content">' + U.esc(c.content) + '</textarea>' +
        (s.files.length
          ? '<div class="cand-assets">' + s.files.map(function (f, fi) {
            var on = (c.assetIdx || []).indexOf(fi) >= 0;
            var thumb = (f.type === 'image' && f.url)
              ? '<img src="' + U.esc(f.url) + '" style="width:18px;height:18px;object-fit:cover;border-radius:3px;vertical-align:middle">'
              : (f.type === 'video' ? '🎬' : '📄');
            return '<span class="tag click' + (on ? ' on' : '') + '" data-act="candAsset" data-idx="' + i + '" data-fid="' + fi + '">' +
              thumb + ' ' + U.esc(f.name.slice(0, 10)) + '</span>';
          }).join('') + '</div>'
          : '') +
        '<div class="small muted mt8">识别到人物：' + (c.subjectIds && c.subjectIds.length
          ? c.subjectIds.map(Store.subjectName).join('、')
          : '（未识别到，导入后可在编辑里补）') + '</div>' +
        '</div>';
    }).join('');
    return head + items +
      '<div class="btn-row mt14"><button class="btn btn-primary" data-act="importCandidates">导入 ' + list.length + ' 条为草稿</button>' +
      '<button class="btn btn-ghost" data-act="smartReset">丢弃</button></div></div></div>';
  }

  /* ---------- 识别引擎（本地规则） ---------- */
  function splitParas(text) {
    var t = String(text || '').replace(/\r/g, '');
    var blocks = t.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean);
    var out = [];
    blocks.forEach(function (b) {
      /* 序号前缀：一、二、/ 1. 2. / ① ② */
      var parts = b.split(/(?=(?:^|[。；!?！？]\s*)(?:\d{1,2}[、.．]|[一二三四五六七八九十]{1,2}、|①|②|③|④))/)
        .map(function (x) { return x.trim(); }).filter(Boolean);
      if (parts.length > 1) { parts.forEach(function (p) { out.push(p); }); return; }
      /* 长流水账：按年份边界切（每段至少留一些内容） */
      if (b.length > 60) {
        var re = /(?=\d{4}\s*年)/g, idx = [], m;
        while ((m = re.exec(b)) !== null) { if (m.index > 0) idx.push(m.index); }
        if (idx.length > 1) {
          var prev = 0;
          idx.forEach(function (p) { var seg = b.slice(prev, p).trim(); if (seg) out.push(seg); prev = p; });
          var last = b.slice(prev).trim(); if (last) out.push(last);
          return;
        }
      }
      out.push(b);
    });
    return out;
  }

  function p2(n) { return (n < 10 ? '0' : '') + n; }

  function extractTime(t) {
    var m = t.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?/);
    if (m) return { date: m[1] + '-' + p2(m[2]) + '-' + p2(m[3]), score: 3 };
    m = t.match(/(\d{4})\s*年\s*(\d{1,2})\s*月/);
    if (m) return { date: m[1] + '-' + p2(m[2]) + '-01', score: 2 };
    m = t.match(/(\d{4})\s*年/);
    if (m) return { date: m[1] + '-01-01', score: 1 };
    return { date: '', score: 0 };
  }

  function extractLocation(t) {
    var m = t.match(/在([\u4e00-\u9fa5A-Za-z0-9]{2,12}?)(?:的|，|。|、|；|里|上|中|$)/);
    if (m) {
      var loc = m[1];
      if (!/^(我|他|她|这|那|家|单位|所|班|那里|这里)/.test(loc)) return loc;
    }
    return '';
  }

  function guessTheme(t) {
    var best = '', bestScore = 0, second = 0;
    Object.keys(THEME_KEYS).forEach(function (th) {
      var sc = 0;
      THEME_KEYS[th].forEach(function (k) { if (t.indexOf(k) >= 0) sc += (k.length >= 2 ? 2 : 1); });
      if (sc > bestScore) { second = bestScore; bestScore = sc; best = th; }
      else if (sc > second) { second = sc; }
    });
    return { theme: best, score: bestScore, conf: bestScore >= 3 };
  }

  function firstSentence(t, len) {
    var s = t.replace(/\s+/g, ' ').trim();
    var m = s.match(/^(.{4,26}?[。！？；,.!?])/);
    var head = m ? m[1] : s.slice(0, len || 26);
    return head.replace(/[。！？；,，.]+$/, '') || s.slice(0, len || 26);
  }

  function extractAll(text) {
    var db = Store.view();
    var cands = splitParas(text).map(function (p) {
      var t = extractTime(p);
      var g = guessTheme(p);
      var cat = g.theme ? U.pick(db.categories, function (c) { return c.name === g.theme; }) : null;
      var subs = db.subjects.filter(function (s) {
        if (p.indexOf(s.name) >= 0) return true;
        var t = (s.title || '').split(/[\s·（(]/)[0];
        return !!(t && t.length >= 2 && p.indexOf(t) >= 0);
      }).map(function (s) { return s.id; });
      return {
        title: firstSentence(p, 26), date: t.date, location: extractLocation(p),
        categoryId: cat ? cat.id : '', categoryName: cat ? cat.name : '未归类',
        confidence: g.conf, content: p, subjectIds: subs, assetIdx: []
      };
    }).filter(function (c) { return c.content.length >= 6; });
    return cands;
  }

  /* ---------- 交互 ---------- */
  A.smartText = function () { smart().text = (U.$('#smText') || {}).value || ''; };

  /* 图片压缩已移至 U.compressImage（utils），供智能整理 / 写分享上传共用 */

  /* 统一入口：文件选择（点击/拖拽）都走这里。任意类型均可：
     图片→canvas 压缩持久化；视频→blob 会话内预览；文档等其他→小文件 dataURL 持久化，过大退化为会话内 blob */
  function handleFiles(list) {
    var s = smart();
    var files = Array.prototype.slice.call(list || []);
    if (!files.length) return;
    U.toast('已选择 ' + files.length + ' 个文件，正在处理…', 'ok');
    files.forEach(function (f) {
      var ft = f.type || '';
      if (/^video\//.test(ft) && URL.createObjectURL) {
        s.files.push({ name: f.name, type: 'video', size: f.size, url: URL.createObjectURL(f), persist: false });
        global.reRender();
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        var raw = String(reader.result || '');
        if (/^image\//.test(ft)) {
          U.compressImage(raw, function (out) {
            if (!out) { U.toast('「' + f.name + '」太大，压缩后仍无法保存，已跳过', 'warn'); }
            else {
              s.files.push({ name: f.name, type: 'image', size: f.size, url: out, persist: true });
              U.toast('已添加「' + f.name + '」', 'ok');
            }
            global.reRender();
          });
          return;
        }
        /* Word / PDF 等文档及其他文件 */
        if (raw.length <= 3200000) {
          s.files.push({ name: f.name, type: 'doc', size: f.size, url: raw, persist: true });
          U.toast('已添加「' + f.name + '」', 'ok');
        } else if (URL.createObjectURL) {
          s.files.push({ name: f.name, type: 'doc', size: f.size, url: URL.createObjectURL(f), persist: false });
          U.toast('「' + f.name + '」较大，本次浏览内可预览/下载，刷新后需重选', 'warn');
        } else {
          U.toast('「' + f.name + '」过大已跳过', 'warn');
        }
        global.reRender();
      };
      reader.onerror = function () { U.toast('「' + f.name + '」读取失败，已跳过', 'warn'); };
      reader.readAsDataURL(f);
    });
    global.reRender();
  }

  A.smartFiles = function (el) { handleFiles(el && el.files); };
  /* 查看附件：dataURL 走 U.openAsset 转 blob URL 打开，避免浏览器拦截 data: 顶层导航 */
  A.smartOpenFile = function (el, ds) {
    var s = smart();
    var f = s.files[+ds.i];
    if (f && f.url) U.openAsset(f.url, f.name);
    else U.toast('文件还没有准备好', 'warn');
  };
  A.smartDelFile = function (el, ds) {
    var s = smart();
    var i = +ds.i;
    s.files.splice(i, 1);
    (s.candidates || []).forEach(function (c) {
      c.assetIdx = (c.assetIdx || []).filter(function (x) { return x !== i; }).map(function (x) { return x > i ? x - 1 : x; });
    });
    global.reRender();
  };
  A.smartAnalyze = function () {
    var s = smart();
    var text = (U.$('#smText') || {}).value || s.text || '';
    if (!U.trim(text) && !s.files.length) { U.toast('先粘贴一些文字，或选几张图片', 'warn'); return; }
    var cands = U.trim(text) ? extractAll(text) : [];
    if (!cands.length) { U.toast('没能从这段文字里拆出事迹，试试按换行分开写', 'warn'); return; }
    s.candidates = cands;
    s.text = text;
    U.toast('识别出 ' + cands.length + ' 条候选', 'ok');
    global.reRender();
  };
  A.smartReset = function () {
    var s = smart();
    s.candidates = null; s.files = []; s.text = '';
    global.reRender();
  };
  A.candField = function (el, ds) {
    var s = smart();
    var c = s.candidates && s.candidates[+ds.idx];
    if (c) c[ds.key] = el.value;
  };
  A.candTheme = function (el, ds) {
    var s = smart();
    var c = s.candidates && s.candidates[+ds.idx];
    if (!c) return;
    c.categoryId = el.value;
    var cat = Store.category(el.value);
    c.categoryName = cat ? cat.name : '未归类';
    global.reRender();
  };
  A.candAsset = function (el, ds) {
    var s = smart();
    var c = s.candidates && s.candidates[+ds.idx];
    if (!c) return;
    var fi = +ds.fid;
    c.assetIdx = c.assetIdx || [];
    var i = c.assetIdx.indexOf(fi);
    if (i >= 0) { c.assetIdx.splice(i, 1); } else { c.assetIdx.push(fi); }
    global.reRender();
  };
  A.importCandidates = function () {
    var s = smart();
    var list = s.candidates || [];
    if (!list.length) { U.toast('没有可导入的候选', 'warn'); return; }
    /* 1. 先登记被勾选的材料（一个文件只建一条，多事迹共享） */
    var assetMap = {}, usedIdx = {};
    list.forEach(function (c) { (c.assetIdx || []).forEach(function (fi) { usedIdx[fi] = 1; }); });
    Object.keys(usedIdx).forEach(function (fi) {
      var f = s.files[+fi];
      if (!f) return;
      var a = Store.insert('assets', {
        name: f.name, type: f.type, note: '智能整理导入',
        source: '本机文件', uploader: Store.currentUser().name,
        url: f.persist === false ? '' : (f.url || ''), deedIds: []
      });
      assetMap[fi] = a.id;
    });
    /* 2. 逐条导入事迹草稿，并回填材料关联 */
    var n = 0;
    list.forEach(function (c) {
      if (!U.trim(c.title) || !U.trim(c.content)) return;
      var o = Store.insert('deeds', {
        title: U.trim(c.title),
        occurredAt: c.date ? new Date(c.date + 'T09:00:00').toISOString() : U.now(),
        location: U.trim(c.location || ''),
        categoryId: c.categoryId || '',
        content: U.trim(c.content),
        result: '', keywords: [], source: '智能整理导入',
        status: 'draft',
        subjectIds: c.subjectIds || [],
        attachmentIds: (c.assetIdx || []).map(function (fi) { return assetMap[fi]; }).filter(Boolean)
      });
      (o.attachmentIds || []).forEach(function (aid) {
        var a = U.pick(Store.db().assets, function (x) { return x.id === aid; });
        if (a) { a.deedIds = a.deedIds || []; if (a.deedIds.indexOf(o.id) < 0) { a.deedIds.push(o.id); } }
      });
      n++;
    });
    Store.save();
    s.candidates = null; s.files = []; s.text = '';
    U.toast('已导入 ' + n + ' 条草稿，可在概览里继续完善', 'ok');
    global.go('#/overview');
  };
})(window);
