/* 通用工具：DOM、转义、提示、弹窗、下载、文本算法 */
(function (global) {
  'use strict';

  var Actions = {};           // 全局动作注册表：视图注册，app.js 统一委托分发
  var U = {};

  U.Actions = Actions;

  /* PDF.js 的 worker 路径在库加载后尽早设置一次（相对文档 URL），避免首次渲染时才初始化导致卡顿 */
  if (global.pdfjsLib && global.pdfjsLib.GlobalWorkerOptions) {
    try { global.pdfjsLib.GlobalWorkerOptions.workerSrc = 'js/vendor/pdf.worker.min.js'; } catch (e) { }
  }

  U.$ = function (sel, root) { return (root || document).querySelector(sel); };
  U.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  U.esc = function (s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  /* 正则特殊字符转义：把人物名当字面量用于 new RegExp 时避免误判 */
  U.escRe = function (s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };

  /* 正文里把出现的人物名加粗高亮（<b class="hl-person">）。
     text 先整体转义防止 XSS，再按名字长度降序替换，避免短名抢先匹配长名。
     names 为人物名数组；opts.nl 为真时把换行转成 <br>。 */
  U.hlPersons = function (text, names, opts) {
    var s = U.esc(text == null ? '' : text);
    var list = (names || []).map(function (n) { return U.trim(n); })
      .filter(function (n, i, a) { return n && a.indexOf(n) === i; })
      .sort(function (a, b) { return b.length - a.length; });
    if (!list.length) return (opts && opts.nl) ? s.replace(/\n+/g, '<br>') : s;
    /* 用占位符替换，避免后续名字的正则命中前面已插入的标签属性 */
    var marks = [];
    list.forEach(function (nm, i) {
      var token = '\u0001HL' + i + '\u0002';
      var safe = U.esc(nm); /* 文本已整体转义，须用转义后的名字去匹配与回填 */
      try {
        var re = new RegExp(U.escRe(safe), 'g');
        s = s.replace(re, token);
        marks.push({ token: token, name: safe });
      } catch (e) {}
    });
    if (opts && opts.nl) s = s.replace(/\n+/g, '<br>');
    marks.forEach(function (m) {
      s = s.split(m.token).join('<b class="hl-person">' + m.name + '</b>');
    });
    return s;
  };

  U.uid = function (p) {
    return (p || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  };

  U.now = function () { return new Date().toISOString(); };

  U.fmtDate = function (iso, withTime) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    var s = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    if (withTime) s += ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    return s;
  };

  U.fmtDateTime = function (iso) { return U.fmtDate(iso, true); };

  U.daysAgo = function (iso) {
    var d = new Date(iso).getTime();
    if (isNaN(d)) return '';
    var diff = Math.floor((Date.now() - d) / 86400000);
    if (diff <= 0) return '今天';
    if (diff === 1) return '昨天';
    if (diff < 30) return diff + ' 天前';
    if (diff < 365) return Math.floor(diff / 30) + ' 个月前';
    return Math.floor(diff / 365) + ' 年前';
  };

  U.avatarColor = function (str) {
    var palette = ['#1b58c4', '#137a4d', '#b06a00', '#6b3fa0', '#0f6f7a', '#c0341d', '#4a5bd0', '#8a5a2b'];
    var h = 0;
    str = String(str || '?');
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    return palette[h % palette.length];
  };

  U.initial = function (name) {
    name = String(name || '?').trim();
    return name.slice(-2);
  };

  U.avatar = function (name, cls) {
    return '<span class="avatar ' + (cls || '') + '" style="background:' + U.avatarColor(name) + '">' +
      U.esc(U.initial(name)) + '</span>';
  };

  /* 我的头像：单一真相源。头像在侧栏上传后由 Auth.setAvatar 同时写入独立 key，
     概览 Hero 与侧栏卡片都通过这里读取，确保两处永远显示同一张。 */
  U.myAvatar = function () {
    var u = (global.Auth && global.Auth.current && global.Auth.current()) ||
      (global.Store && global.Store.currentUser && global.Store.currentUser()) ||
      { name: '我', avatar: '' };
    var name = u.name || '我';
    var av = u.avatar || '';
    try {
      var saved = localStorage.getItem('fs_avatar');   /* '' 表示恢复默认，null 表示没设过 */
      if (saved != null) av = saved;
    } catch (e) {}
    return { name: name, avatar: av };
  };
  U.setMyAvatar = function (val) {
    var v = String(val == null ? '' : val);
    try { localStorage.setItem('fs_avatar', v); } catch (e) {}
  };

  /* 主体头像：支持图片（dataURL / URL）或 emoji/文字，缺省取名称末两字 */
  U.isImgAvatar = function (av) {
    return !!av && (/^(https?:)?\/\//.test(av) || /^data:image\//.test(av));
  };
  U.avatarOf = function (s, cls) {
    var av = s && s.avatar;
    if (U.isImgAvatar(av)) {
      return '<span class="avatar ' + (cls || '') + '" style="background-image:url(' + U.esc(av) +
        ');background-size:cover;background-position:center" title="' + U.esc((s && s.name) || '') + '"></span>';
    }
    var txt = av || U.initial(s && s.name);
    return '<span class="avatar ' + (cls || '') + '" style="background:' + U.avatarColor((s && s.name) || '?') + '">' +
      U.esc(txt) + '</span>';
  };

  /* ---------- toast ---------- */
  U.toast = function (msg, type) {
    var root = U.$('#toastRoot');
    if (!root) return;
    var d = document.createElement('div');
    d.className = 'toast ' + (type || '');
    d.textContent = msg;
    root.appendChild(d);
    setTimeout(function () {
      d.style.transition = 'opacity .2s'; d.style.opacity = '0';
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 220);
    }, 2400);
  };

  /* ---------- modal ---------- */
  var modalStack = [];

  U.modal = function (opt) {
    var root = U.$('#modalRoot');
    var mask = document.createElement('div');
    mask.className = 'modal-mask';
    var widthCls = opt.wide ? ' wide' : (opt.narrow ? ' narrow' : '');
    var btnsHtml = '';
    (opt.buttons || []).forEach(function (b, i) {
      /* b.href：渲染成原生 <a download>，左键直接下载、右键可「链接另存为」自选位置，不弹任何中间页 */
      if (b.href) {
        btnsHtml += '<a class="btn ' + (b.cls || '') + '" href="' + U.esc(b.href) + '"' +
          (b.download ? ' download="' + U.esc(b.download) + '"' : '') +
          ' data-mlink="' + i + '">' + U.esc(b.text) + '</a>';
      } else {
        btnsHtml += '<button class="btn ' + (b.cls || '') + '" data-mbtn="' + i + '">' + U.esc(b.text) + '</button>';
      }
    });
    /* headBtns：渲染在标题行右侧（关闭按钮左边），用于把次要操作放在标题旁而非底部 */
    var headBtnsHtml = '';
    (opt.headBtns || []).forEach(function (b, i) {
      headBtnsHtml += '<button type="button" class="btn ' + (b.cls || 'btn-ghost') + ' btn-sm" data-mhbtn="' + i + '">' + U.esc(b.text) + '</button>';
    });
    mask.innerHTML =
      '<div class="modal' + widthCls + '">' +
      '<div class="modal-hd">' + (opt.title ? '<h3>' + U.esc(opt.title) + '</h3>' : '') +
      (headBtnsHtml ? '<div class="modal-hd-btns">' + headBtnsHtml + '</div>' : '') +
      '<button class="x" data-mclose="1" title="关闭">×</button></div>' +
      '<div class="modal-bd">' + (opt.body || '') + '</div>' +
      (opt.buttons && opt.buttons.length ? '<div class="modal-ft">' + btnsHtml + '</div>' : '') +
      '</div>';
    root.appendChild(mask);
    modalStack.push(mask);

    var close = function () {
      var i = modalStack.indexOf(mask);
      if (i >= 0) modalStack.splice(i, 1);
      if (mask.parentNode) mask.parentNode.removeChild(mask);
    };
    mask.__close = close;

    mask.addEventListener('click', function (e) {
      var x = e.target.closest('[data-mclose]');
      if (x) { close(); return; }
      if (e.target === mask) { close(); return; }
      var hb = e.target.closest('[data-mhbtn]');
      if (hb) {
        var hcfg = opt.headBtns[+hb.getAttribute('data-mhbtn')];
        if (hcfg && typeof hcfg.onClick === 'function') {
          var hkeep = hcfg.onClick(mask);
          if (hkeep !== false) close();
        } else close();
        return;
      }
      var b = e.target.closest('[data-mbtn]');
      if (b) {
        var cfg = opt.buttons[+b.getAttribute('data-mbtn')];
        if (cfg && typeof cfg.onClick === 'function') {
          var keep = cfg.onClick(mask);
          if (keep !== false) close();
        } else close();
        return;
      }
      /* 链接型按钮（<a href download>）：若配置了 onClick，则在用户手势栈内先执行它；
         返回 false 时阻止默认下载，交给回调自己决定保存方式（如弹系统另存为）。
         未配置时保持原生 <a download> 行为（左键下载 / 右键链接另存为）。 */
      var link = e.target.closest('[data-mlink]');
      if (link) {
        var lcfg = opt.buttons[+link.getAttribute('data-mlink')];
        if (lcfg && typeof lcfg.onClick === 'function') {
          var lkeep = lcfg.onClick(mask, e);
          if (lkeep === false) e.preventDefault();
        }
      }
    });
    if (opt.onMount) opt.onMount(mask);
    return mask;
  };

  U.closeModal = function (m) {
    if (m && m.__close) m.__close();
    else if (modalStack.length) {
      var top = modalStack[modalStack.length - 1];
      if (top.__close) top.__close();
    }
  };

  U.confirm = function (msg, onOk, okText) {
    U.modal({
      title: '确认操作', narrow: true,
      body: '<div style="font-size:14px;line-height:1.8">' + U.esc(msg).replace(/\n/g, '<br>') + '</div>',
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        { text: okText || '确定', cls: 'btn-danger', onClick: onOk }
      ]
    });
  };

  /* 表单取值：把 modal 内 [name] 收集为对象 */
  U.formData = function (root) {
    var o = {};
    U.$$('[name]', root).forEach(function (el) {
      var k = el.getAttribute('name');
      if (!k) return;
      if (el.type === 'checkbox') {
        if (el.checked) { o[k] = o[k] || []; if (Array.isArray(o[k])) o[k].push(el.value); }
        else if (el.getAttribute('data-single') === '1') o[k] = false;
      } else if (el.type === 'radio') {
        if (el.checked) o[k] = el.value;
      } else {
        o[k] = el.value;
      }
    });
    return o;
  };
  U.checkedValues = function (root, sel) {
    return U.$$(sel, root).filter(function (e) { return e.checked; }).map(function (e) { return e.value; });
  };

  /* ---------- 保存文件：弹出系统「另存为」窗口，可保存到任意位置 ---------- */
  /* dataURL → Blob（供图片导出用） */
  U.dataUrlToBlob = function (dataUrl) {
    var d = String(dataUrl || ''), comma = d.indexOf(',');
    if (comma < 0) return new Blob([]);
    var mime = (d.slice(0, comma).match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
    var bin = atob(d.slice(comma + 1));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) & 0xff;
    return new Blob([bytes], { type: mime });
  };
  /* 统一另存为入口：在当前页面直接弹出系统「另存为」，自选保存位置和文件名，不跳任何新窗口。
     build: function() -> Blob —— 在拿到保存句柄后才执行，可放耗时的内容生成，不占用用户手势。
     - 顶层窗口 / iframe 都优先用 showSaveFilePicker（iframe 里会尝试顶层窗口的同一 API）。
     - 仅当浏览器根本不支持该 API 时，才降级为默认下载，并明确提示改用系统浏览器。 */
  U.saveAs = function (opt) {
    opt = opt || {};
    var host = opt.host || null;   /* 当前预览弹窗元素：兜底链接就地插进去，不再弹新页面 */
    var filename = opt.filename || '导出文件';
    var mime = opt.mime || 'application/octet-stream';
    var build = typeof opt.build === 'function' ? opt.build : function () { return new Blob([], { type: mime }); };
    var settled = false;

    function fallback(reason) {
      if (settled) return;
      settled = true;
      try {
        var blob = build();
        var url = URL.createObjectURL(blob);
        var kb = Math.max(1, Math.round(blob.size / 1024));
        U.modal({
          title: '保存文件 · 自选位置',
          body:
            '<div class="sv-box">' +
              '<div class="sv-file">文件名：<b>' + U.esc(filename) + '</b><span>约 ' + kb + ' KB</span></div>' +
              '<a class="sv-link" href="' + url + '" download="' + U.esc(filename) + '">保存文件：' + U.esc(filename) + '</a>' +
              '<div class="sv-tip">' +
                '<b>右键点击上方链接 →「链接另存为…」</b>，即可选择电脑上的任意文件夹保存。' +
                '<span>当前预览窗口限制了系统另存为窗口；若右键菜单不可用，可点链接下载到默认位置，' +
                '或把本网站地址复制到电脑版 Chrome / Edge 打开后导出。</span>' +
              '</div>' +
            '</div>',
          buttons: [ { text: '知道了', cls: 'btn-primary' } ]
        });
      } catch (e) { U.toast('导出失败：' + (e && e.message || e), 'err'); }
    }
    function writeTo(handle, blob) {
      return handle.createWritable().then(function (w) {
        return w.write(blob).then(function () { return w.close(); });
      });
    }
    function success() {
      if (settled) return;
      settled = true;
      U.toast('已保存到你选择的位置：' + filename, 'ok');
    }

    /* 依次尝试当前窗口、顶层窗口、父窗口的 showSaveFilePicker——都是“系统另存为”，不跳页面。 */
    var picker = null, scope = null;
    try { if (typeof global.showSaveFilePicker === 'function') { picker = global.showSaveFilePicker; scope = global; } } catch (e) {}
    if (!picker) {
      try { if (global.top && typeof global.top.showSaveFilePicker === 'function') { picker = global.top.showSaveFilePicker; scope = global.top; } } catch (e) {}
    }
    if (!picker) {
      try { if (global.parent && global.parent !== global && typeof global.parent.showSaveFilePicker === 'function') { picker = global.parent.showSaveFilePicker; scope = global.parent; } } catch (e) {}
    }

    if (picker && scope) {
      try {
        /* 必须在用户点击的同步调用栈内触发，才能合法弹出系统窗口 */
        var promise = picker.call(scope, { suggestedName: filename });
        Promise.resolve(promise).then(function (handle) {
          return writeTo(handle, build());
        }).then(success).catch(function (e) {
          var n = String((e && e.name) || e || '');
          if (/abort|cancel/i.test(n)) { settled = true; return; }
          /* 顶层窗口因权限被拒时，回退当前窗口再试一次 */
          if (scope !== global && typeof global.showSaveFilePicker === 'function') {
            try {
              Promise.resolve(global.showSaveFilePicker({ suggestedName: filename })).then(function (h) {
                return writeTo(h, build());
              }).then(success).catch(function (e2) {
                var n2 = String((e2 && e2.name) || e2 || '');
                if (/abort|cancel/i.test(n2)) settled = true;
                else fallback('当前环境阻止了自选保存位置');
              });
              return;
            } catch (_) {}
          }
          fallback('当前环境阻止了自选保存位置，请用电脑版 Chrome / Edge 打开本网站');
        });
        return;
      } catch (e) { /* 同步抛错，落到降级 */ }
    }
    fallback('当前浏览器不支持自选保存位置，请用电脑版 Chrome / Edge 打开本网站后导出');
  };
  /* 同步把 build() 生成的 Blob 变成可点击的下载链接地址。
     用于把「保存到本地」按钮直接渲染成 <a download>：左键按浏览器设置保存，
     右键可直接「链接另存为」自选位置——中间不再弹任何提示页。 */
  U.blobHref = function (build) {
    try {
      var blob = typeof build === 'function' ? build() : build;
      return URL.createObjectURL(blob);
    } catch (e) { return ''; }
  };

  /* 「保存到本地」：在用户点击的同步手势栈内执行，尽最大努力真的把文件写到桌面。
     优先级：① 顶层窗口 showSaveFilePicker（同源预览窗口里也能弹系统另存为、自选桌面）；
             ② 顶层 document 里触发 <a download>（下载归到顶层，更少被 iframe 拦）；
             ③ 当前窗口 <a download>；
             ④ 都不行才如实说明，并给「直接下载」按钮。全程无中间跳转页。 */
  U.saveDirect = function (opt) {
    var filename = opt.filename || 'file';
    var build = typeof opt.build === 'function' ? opt.build : function () { return opt.blob; };
    var settled = false;
    var blob = null;
    try { blob = build(); } catch (e) {}
    if (!blob) { U.toast('文件生成失败，请重试', 'err'); return; }

    function writeTo(handle) {
      return handle.createWritable().then(function (w) { return w.write(blob).then(function () { return w.close(); }); });
    }
    function usePicker(picker, scope) {
      try {
        var pr = picker.call(scope, { suggestedName: filename });
        /* 超时兜底：picker 既不返回也不报错时，1.8 秒后自动降级 */
        var guard = setTimeout(function () { fallback(); }, 1800);
        Promise.resolve(pr).then(function (h) {
          clearTimeout(guard); if (settled) return; return writeTo(h);
        }).then(function () {
          clearTimeout(guard); if (settled) return;
          settled = true; U.toast('已保存到你选择的位置：' + filename, 'ok');
        }).catch(function (e) {
          clearTimeout(guard); if (settled) return;
          var n = String((e && e.name) || e || '');
          if (/abort|cancel/i.test(n)) { settled = true; return; }  /* 用户主动取消 */
          fallback();
        });
        return true;
      } catch (e) { return false; }
    }
    /* 依次尝试：顶层 document 下载 → 当前 document 下载；成功即止 */
    function tryLinkIn(doc) {
      if (settled) return false;
      try {
        var url = URL.createObjectURL(blob);
        var a = doc.createElement('a');
        a.href = url; a.download = filename; a.style.display = 'none';
        (doc.body || doc.documentElement).appendChild(a);
        a.click();
        setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); try { URL.revokeObjectURL(url); } catch (e) {} }, 5000);
        settled = true;
        U.toast('已开始下载「' + filename + '」，请到下载栏查看；可从“下载”文件夹拖到桌面', 'ok');
        return true;
      } catch (e) { return false; }
    }
    function fallback() {
      if (settled) return;
      var topDoc = null;
      try { if (global.top && global.top !== global && global.top.document) topDoc = global.top.document; } catch (e) {}
      if (topDoc && tryLinkIn(topDoc)) return;   /* 借顶层窗口下载 */
      if (tryLinkIn(document)) return;           /* 当前窗口下载 */
      notice();                                  /* 真拦住了才说明 */
    }
    function notice() {
      if (settled) return;
      settled = true;
      var url = '';
      try { url = URL.createObjectURL(blob); } catch (e) {}
      var body = '<div class="save-help">' +
        '<p>这个预览窗口限制了网页保存文件，已为你准备好文件，任选一种方式取走：</p>' +
        '<ol><li>点下面的按钮直接下载，再到“下载”文件夹把它拖到桌面</li>' +
        '<li>或右键下面的链接 →「链接另存为」，可直接选桌面保存</li></ol>' +
        (url ? '<p><a class="btn btn-primary" href="' + url + '" download="' + U.esc(filename) + '">下载 ' + U.esc(filename) + '</a></p>' : '') +
        '<p class="muted small">若下载仍被窗口拦截，把本页网址用电脑版 Chrome / Edge 打开后再导出，即可弹出系统另存为窗口。</p>' +
        '</div>';
      U.modal({ title: '保存到桌面', body: body, buttons: [{ text: '知道了', cls: 'btn-primary' }] });
    }

    /* ① 优先顶层窗口的 picker：同源预览窗口里能真正弹系统另存为、自选桌面 */
    var topWin = null;
    try { if (global.top && global.top !== global) topWin = global.top; } catch (e) {}
    if (topWin) {
      var topPicker = null;
      try { topPicker = topWin.showSaveFilePicker; } catch (e) {}
      if (typeof topPicker === 'function' && usePicker(topPicker, topWin)) return;
    }
    /* ② 顶层 document 下载（同源可访问时） */
    var topDoc = null;
    try { if (topWin && topWin.document) topDoc = topWin.document; } catch (e) {}
    if (topDoc && tryLinkIn(topDoc)) return;
    /* ③ 当前窗口 picker（顶层即当前，或顶层不可用） */
    try {
      if (typeof global.showSaveFilePicker === 'function' && usePicker(global.showSaveFilePicker, global)) return;
    } catch (e) {}
    /* ④ 当前 document 下载 → 说明 */
    fallback();
  };

  /* ---------- 「保存到电脑」：预览 + 命名 + 自选位置，一步存好 ---------- */
  /* opt: { filename, kind, note, icon, preview(html), build()->Blob } */
  U.saveSheet = function (opt) {
    opt = opt || {};
    var filename = String(opt.filename || '未命名文件');
    var dot = filename.lastIndexOf('.');
    var base = dot > 0 ? filename.slice(0, dot) : filename;
    var ext = dot > 0 ? filename.slice(dot) : '';
    var build = typeof opt.build === 'function' ? opt.build : function () { return opt.blob; };
    var cached = null;
    function blob() { if (!cached) cached = build(); return cached; }

    /* 找到能弹系统窗口的浏览器窗口：优先顶层（预览是内嵌 iframe 时顶层才是真浏览器窗口）。
       两类 API 都算：showSaveFilePicker（系统另存为）/ showDirectoryPicker（选文件夹后写入）。 */
    function scopes() {
      var arr = [];
      try { if (global.top && global.top !== global) arr.push(global.top); } catch (e) {}
      arr.push(global);
      return arr;
    }
    function apiCandidates(name) {
      var out = [];
      scopes().forEach(function (w) {
        try { if (typeof w[name] === 'function') out.push({ fn: w[name], scope: w }); } catch (e) {}
      });
      return out;
    }
    var embedded = true;
    try { embedded = !!(global.top && global.top !== global); } catch (e) { embedded = true; }
    var hasPicker = apiCandidates('showSaveFilePicker').length > 0 || apiCandidates('showDirectoryPicker').length > 0;

    var body =
      '<div class="sv2' + (opt.preview ? '' : ' plain') + '">' +
        (opt.preview ? '<div class="sv2-preview">' + opt.preview + '</div>' : '') +
        '<div class="sv2-side">' +
          '<div class="sv2-kind"><span class="sv2-ico">' + U.esc(opt.icon || '📄') + '</span>' +
            '<div class="sv2-kind-t"><b>' + U.esc(opt.kind || '文件') + '</b>' +
            (opt.note ? '<i>' + U.esc(opt.note) + '</i>' : '') + '</div></div>' +
          '<div class="sv2-field"><label for="sv2Name">文件名</label>' +
            '<div class="sv2-name"><input id="sv2Name" value="' + U.esc(base) + '" autocomplete="off" spellcheck="false">' +
            (ext ? '<em>' + U.esc(ext) + '</em>' : '') + '</div>' +
          '</div>' +
          '<p class="sv2-tip">点下方「保存到电脑」，会弹出系统窗口，可以直接选<b>桌面</b>或任意文件夹。</p>' +
          '<button type="button" class="sv2-alt" data-sv2-dl>下载到电脑</button>' +
          '<p class="sv2-setup">想让下载也能自选路径：在 Chrome / Edge「设置 → 下载内容」里打开<b>下载前询问每个文件的保存位置</b>，之后每次保存都会弹系统窗口让你选文件夹。</p>' +
          '<div class="sv2-msg" id="sv2Msg"></div>' +
        '</div>' +
      '</div>';

    var mask = U.modal({
      title: '保存到电脑',
      wide: !!opt.preview,
      body: body,
      buttons: [
        { text: '取消', cls: 'btn-ghost' },
        { text: '保存到电脑', cls: 'btn-primary', onClick: function () { save(); return false; } }
      ]
    });
    var msgEl = U.$('#sv2Msg', mask);

    function setMsg(html, kind) {
      if (!msgEl) return;
      msgEl.className = 'sv2-msg' + (kind ? ' ' + kind : '');
      msgEl.innerHTML = html;
    }
    function currentName() {
      var el = U.$('#sv2Name', mask);
      var v = U.trim((el && el.value) || '') || base;
      v = v.replace(/[\\/:*?"<>|\r\n]/g, '').replace(/[.\s]+$/, '').slice(0, 80) || base;
      return v + ext;
    }
    function done(saved) {
      var bd = U.$('.modal-bd', mask);
      if (bd) {
        bd.innerHTML = '<div class="sv2-done">' +
          '<span class="sv2-tick">✓</span>' +
          '<b>已保存到电脑</b>' +
          '<p class="sv2-done-name">' + U.esc(saved) + '</p>' +
          '<p class="muted small">文件已写入你刚才选择的文件夹，可以直接去桌面 / 文件夹里打开。</p>' +
          '</div>';
      }
      var ft = U.$('.modal-ft', mask);
      if (ft) {
        ft.innerHTML = '<button class="btn btn-primary" data-sv2-ok>完成</button>';
        var ok = U.$('[data-sv2-ok]', ft);
        if (ok) ok.addEventListener('click', function () { U.closeModal(mask); });
      }
      U.toast('已保存：' + saved, 'ok');
    }
    function blocked(reason) {
      setMsg('<b>' + U.esc(reason) + '</b><br>' +
        '可以点「下载到电脑」把文件存到电脑上；开启浏览器「下载前询问每个文件的保存位置」后，' +
        '下载时同样会弹系统窗口让你<b>自己选桌面或任意文件夹</b>。', 'warn');
      var alt = U.$('[data-sv2-dl]', mask);
      if (alt) alt.classList.add('hot');
    }
    function download() {
      var name = currentName(), b;
      try { b = blob(); } catch (e) { setMsg('文件生成失败：' + U.esc(e.message || e), 'err'); return; }
      if (!b) { setMsg('文件内容为空，请重试', 'err'); return; }
      var url = URL.createObjectURL(b);
      var doc = document;
      try { if (global.top && global.top.document) doc = global.top.document; } catch (e) {}
      try {
        var a = doc.createElement('a');
        a.href = url; a.download = name; a.style.display = 'none';
        (doc.body || doc.documentElement).appendChild(a);
        a.click();
        setTimeout(function () {
          if (a.parentNode) a.parentNode.removeChild(a);
          try { URL.revokeObjectURL(url); } catch (e) {}
        }, 5000);
        setMsg('已开始下载「' + U.esc(name) + '」。若浏览器开了「下载前询问每个文件的保存位置」，会弹窗口让你自选桌面或文件夹；否则在「下载」文件夹里。', 'ok');
      } catch (e) {
        setMsg('下载被拦截了，请右键这个链接 →「链接另存为」：<br>' +
          '<a href="' + url + '" download="' + U.esc(name) + '">' + U.esc(name) + '</a>', 'err');
      }
    }
    /* 文件句柄（系统另存为）与文件夹句柄（选文件夹）都支持写入 */
    function writeToHandle(handle, name) {
      var b = blob();
      if (!b) throw new Error('文件内容为空');
      function writeFile(fh) {
        return fh.createWritable().then(function (w) {
          return w.write(b).then(function () { return w.close(); });
        });
      }
      if (typeof handle.createWritable === 'function') {
        return writeFile(handle).then(function () { return handle.name || name; });
      }
      if (typeof handle.getFileHandle === 'function') {
        return handle.getFileHandle(name, { create: true }).then(writeFile)
          .then(function () { return (handle.name || '文件夹') + ' / ' + name; });
      }
      return Promise.reject(new Error('不支持的保存位置'));
    }
    function save() {
      var name = currentName();
      var cands = apiCandidates('showSaveFilePicker').map(function (c) { return { fn: c.fn, scope: c.scope, dir: false }; })
        .concat(apiCandidates('showDirectoryPicker').map(function (c) { return { fn: c.fn, scope: c.scope, dir: true }; }));
      if (!cands.length) { blocked('这个窗口不支持系统保存窗口'); return; }
      setMsg('正在打开系统保存窗口…');
      var settled = false;
      /* 依次尝试候选窗口/API：同步报错就换下一个（仍在点击手势内，仍能弹窗） */
      function attempt(i) {
        if (i >= cands.length) { blocked('系统保存窗口没有打开'); return; }
        var p = cands[i], pr;
        try {
          pr = p.fn.call(p.scope, p.dir ? { mode: 'readwrite' } : { suggestedName: name });
        } catch (e) { attempt(i + 1); return; }
        var hint = setTimeout(function () {
          if (!settled) setMsg('如果没看到系统窗口，说明当前内嵌预览做了限制，请用「下载到电脑」。', 'warn');
        }, 2600);
        Promise.resolve(pr).then(function (handle) {
          settled = true; clearTimeout(hint);
          return writeToHandle(handle, name);
        }).then(function (saved) {
          done(saved);
        }).catch(function (e) {
          clearTimeout(hint);
          var n = String((e && e.name) || e || '');
          if (/abort/i.test(n)) { setMsg('已取消保存。'); return; }
          if (settled) { setMsg('写入失败：' + U.esc((e && e.message) || n), 'err'); return; }
          if (i + 1 < cands.length) { attempt(i + 1); return; }   /* 被权限拦住：换另一个窗口/API 再试 */
          blocked('系统保存窗口被当前页面拦截了');
        });
      }
      attempt(0);
    }

    var alt = U.$('[data-sv2-dl]', mask);
    if (alt) alt.addEventListener('click', download);
    var inp = U.$('#sv2Name', mask);
    if (inp) {
      setTimeout(function () { try { inp.focus(); inp.select(); } catch (e) {} }, 80);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); save(); } });
    }
    /* 内嵌预览里先给一句提醒，避免点了没反应不知道原因 */
    if (embedded && !hasPicker) setMsg('当前是内嵌预览窗口，可能弹不出系统保存窗口；可先用「下载到电脑」。', 'warn');
    return mask;
  };

  U.download = function (filename, content, mime) {
    U.saveAs({
      filename: filename,
      mime: mime || 'text/plain',
      build: function () {
        var t = String(mime || 'text/plain');
        if (t.indexOf(';') < 0) t += ';charset=utf-8';
        return new Blob([content], { type: t });
      }
    });
  };

  /* 把 canvas 封装成单页 PDF 的 Blob（纯前端、无外部库）。
     做法：canvas → JPEG 字节 → 构造一个最小的 PDF（一页，一张图铺满）。
     注意：内容是一张图片，选中文字复制不可用，但保存/打印/分享都正常。 */
  U.canvasToPdfBlob = function (canvas) {
    try {
      var dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      var b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      var bin = atob(b64);
      var jpg = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) jpg[i] = bin.charCodeAt(i) & 0xff;
      var iw = canvas.width, ih = canvas.height;
      /* PDF 页面尺寸用像素的 0.75 倍（96dpi → 72pt）；上限 A4 宽度以内不必强求 */
      var pw = Math.round(iw * 0.75), ph = Math.round(ih * 0.75);

      var parts = [], offsets = [0], len = 0;
      function put(str) {
        var u8 = new Uint8Array(str.length);
        for (var k = 0; k < str.length; k++) u8[k] = str.charCodeAt(k) & 0xff;
        parts.push(u8); len += u8.length;
      }
      function obj(n, body) { offsets[n] = len; put(n + ' 0 obj\n' + body + '\nendobj\n'); }

      put('%PDF-1.4\n');
      obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
      obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
      obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pw + ' ' + ph + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
      offsets[4] = len;
      put('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + iw + ' /Height ' + ih +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n');
      parts.push(jpg); len += jpg.length;
      put('\nendstream\nendobj\n');
      var content = 'q\n' + pw + ' 0 0 ' + ph + ' 0 0 cm\n/Im0 Do\nQ\n';
      obj(5, '<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream');

      var xref = len;
      put('xref\n0 6\n0000000000 65535 f \n');
      for (var n = 1; n <= 5; n++) {
        var s = String(offsets[n]); while (s.length < 10) s = '0' + s;
        put(s + ' 00000 n \n');
      }
      put('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');

      var out = new Uint8Array(len), p = 0;
      parts.forEach(function (u8) { out.set(u8, p); p += u8.length; });
      return new Blob([out], { type: 'application/pdf' });
    } catch (e) {
      U.toast('PDF 生成失败：' + (e && e.message || e), 'err');
      return null;
    }
  };
  /* 兼容旧调用：把 canvas 导出为 PDF，弹出系统「另存为」窗口自选位置 */
  U.downloadCanvasPdf = function (canvas, filename) {
    U.saveAs({
      filename: filename || '导出.pdf', mime: 'application/pdf',
      build: function () { return U.canvasToPdfBlob(canvas); }
    });
  };

  /* 打开附件：在网页内直接预览，不再用新窗口打开 blob: 链接
     （blob 链接不带文件名/扩展名，Windows 会弹「选择打开此链接的应用」） */
  U.openAsset = function (url, name) {
    url = String(url || '');
    name = name || '附件';
    if (!url) { U.toast('文件还没有准备好', 'warn'); return; }

    function extOf(n) {
      var m = String(n || '').match(/\.([A-Za-z0-9]{1,8})$/);
      return m ? m[1].toLowerCase() : '';
    }
    function dataUrlToBytes(u) {
      var comma = u.indexOf(',');
      var meta = u.slice(0, comma);
      var isB64 = /;base64/i.test(meta);
      var raw = u.slice(comma + 1);
      var bin = isB64 ? atob(raw) : decodeURIComponent(raw);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) & 0xff;
      return { bytes: bytes, mime: (meta.match(/^data:([^;]+)/) || [])[1] || 'application/octet-stream' };
    }
    function dataUrlToBlob(u) {
      var d = dataUrlToBytes(u);
      return new Blob([d.bytes], { type: d.mime });
    }
    function downloadBlob(href, fileName) {
      var a = document.createElement('a');
      a.href = href; a.download = fileName;
      document.body.appendChild(a); a.click();
      setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 300);
    }

    function showViewer(blob, directBytes) {
      var mime = (blob.type || '').toLowerCase();
      var ext = extOf(name);
      var objUrl = URL.createObjectURL(blob);
      var openUrl = objUrl;
      var body = '', needText = false, isPdf = false;
      if (mime === 'application/pdf' || ext === 'pdf') {
        /* 用 PDF.js 在网页内把 PDF 渲染成 canvas，不依赖浏览器/系统的 PDF 插件
           （iframe 内嵌 blob PDF 在部分 webview/Edge 里只显示灰底，无法查看）。 */
        isPdf = true;
        if (mime !== 'application/pdf') {
          try { openUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' })); }
          catch (e) { openUrl = objUrl; }
        }
        body = '<div class="pdf-viewer" id="pdfViewer">' +
          '<div class="pdf-bar"><button type="button" class="btn btn-sm" data-pdf="prev">上一页</button>' +
          '<span class="pdf-page" id="pdfPage">第 1 / 1 页</span>' +
          '<button type="button" class="btn btn-sm" data-pdf="next">下一页</button>' +
          '<span class="pdf-zoom"><button type="button" class="btn btn-sm" data-pdf="out">−</button>' +
          '<span id="pdfScale">100%</span>' +
          '<button type="button" class="btn btn-sm" data-pdf="in">+</button></span>' +
          '<button type="button" class="btn btn-sm" data-pdf="full" id="pdfFullBtn" title="全屏查看">⛶ 全屏</button></div>' +
          '<div class="pdf-stage" id="pdfStage"><div class="pdf-loading" id="pdfLoading">正在打开 PDF…</div></div>' +
          '</div>';
      } else if (/^image\//.test(mime)) {
        body = '<div class="asset-view-img"><img src="' + objUrl + '" alt="' + U.esc(name) + '"></div>';
      } else if (/^video\//.test(mime)) {
        body = '<div class="asset-view-img"><video src="' + objUrl + '" controls></video></div>';
      } else if (/^audio\//.test(mime)) {
        body = '<div class="asset-view-audio"><audio src="' + objUrl + '" controls></audio></div>';
      } else if (/^text\//.test(mime) || /^(txt|md|csv|json|log|xml|html|htm|js|css|yaml|yml|ini|py|java|sql|sh|rtf)$/.test(ext)) {
        body = '<pre class="asset-view-text" id="assetViewText">正在读取…</pre>';
        needText = true;
      } else {
        body = '<div class="asset-view-none"><div class="av-ico">📄</div>' +
          '<div class="av-t">浏览器无法直接预览「' + U.esc(name) + '」</div>' +
          '<div class="av-s">点下方「下载文件」保存到本机，即可用 Word / Excel / WPS 等程序打开。</div></div>';
      }
      /* 不再提供「新标签打开」：blob: 链接无文件名，Windows 会弹「选择应用」且页面灰底，
         统一在网页内用 PDF.js 预览（可放大/全屏），或下载文件本机查看。 */
      var buttons = [];
      buttons.push({ text: '下载文件', cls: 'btn-primary', onClick: function () { downloadBlob(openUrl, name); return false; } });
      buttons.push({ text: '关闭', cls: 'btn-ghost' });
      U.modal({
        title: name, wide: true, body: body,
        buttons: buttons,
        onMount: function (mask) {
          if (needText) {
            var pre = U.$('#assetViewText');
            var rd = new FileReader();
            rd.onload = function () { if (pre) pre.textContent = String(rd.result || ''); };
            rd.readAsText(blob);
          }
          if (isPdf) {
            /* 全屏查看：给遮罩容器加 class 撑满视口，退出时移除（按钮文字同步切换） */
            var fullBtn = mask.querySelector('#pdfFullBtn');
            if (fullBtn) {
              fullBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                var on = mask.classList.toggle('pdf-full');
                fullBtn.textContent = on ? '退出全屏' : '⛶ 全屏';
                fullBtn.title = on ? '退出全屏' : '全屏查看';
              });
            }
            renderPdf(mask, blob, directBytes);
          }
        }
      });
      setTimeout(function () { try { URL.revokeObjectURL(objUrl); } catch (e) { } }, 10 * 60 * 1000);
    }

    /* PDF.js 渲染：把 PDF 逐页画到 canvas，支持翻页/缩放，完全脱离浏览器 PDF 插件。
       库文件本地化在 js/vendor/，离线也能用。 */
    function renderPdf(mask, blob, directBytes) {
      var stage = mask.querySelector('#pdfStage');
      var loading = mask.querySelector('#pdfLoading');
      var pageEl = mask.querySelector('#pdfPage');
      var scaleEl = mask.querySelector('#pdfScale');
      if (!global.pdfjsLib) {
        if (loading) loading.textContent = 'PDF 阅读组件未能加载，请点「下载文件」保存到本机查看。';
        return;
      }
      var task = null, rendered = false;
      /* 兜底：若 PDF.js 迟迟没有渲染（个别 webview 里 worker 起不来），给出明确提示，
         用户仍可用弹窗里的「新标签打开」或「下载文件」查看，不会永远卡在"正在打开"。 */
      var guard = setTimeout(function () {
        if (rendered) return;
        var ld = mask.querySelector('#pdfLoading');
        if (ld) ld.innerHTML = 'PDF 预览加载较慢或当前浏览器不支持内嵌渲染。<br>请点下方「下载文件」保存到本机后打开。';
      }, 12000);
      /* 优先用同步解出的字节数组（dataURL 场景）；否则用 FileReader 读 blob。
         两条路径都避免 blob.arrayBuffer()，它在部分 Edge/webview 里会卡住不回调。 */
      var bufPromise = directBytes
        ? Promise.resolve(directBytes)
        : new Promise(function (resolve, reject) {
            try {
              var fr = new FileReader();
              fr.onload = function () { resolve(new Uint8Array(fr.result)); };
              fr.onerror = function () { reject(new Error('读取 PDF 数据失败')); };
              fr.readAsArrayBuffer(blob);
            } catch (e) { reject(e); }
          });
      bufPromise.then(function (bytes) {
        return global.pdfjsLib.getDocument({ data: bytes }).promise;
      }).then(function (pdf) {
        rendered = true;
        clearTimeout(guard);
        var pageNo = 1, scale = 1.3;
        if (loading && loading.parentNode) loading.parentNode.removeChild(loading);
        function draw() {
          if (task) task.cancel();
          pdf.getPage(pageNo).then(function (page) {
            var vp = page.getViewport({ scale: scale });
            var canvas = document.createElement('canvas');
            canvas.className = 'pdf-canvas';
            var ctx = canvas.getContext('2d');
            var dpr = global.devicePixelRatio || 1;
            canvas.width = Math.floor(vp.width * dpr);
            canvas.height = Math.floor(vp.height * dpr);
            canvas.style.width = Math.floor(vp.width) + 'px';
            canvas.style.height = Math.floor(vp.height) + 'px';
            ctx.scale(dpr, dpr);
            if (stage) { stage.innerHTML = ''; stage.appendChild(canvas); }
            task = page.render({ canvasContext: ctx, viewport: vp });
            if (pageEl) pageEl.textContent = '第 ' + pageNo + ' / ' + pdf.numPages + ' 页';
            if (scaleEl) scaleEl.textContent = Math.round(scale * 100) + '%';
          }).catch(function (e) {
            if (stage) stage.innerHTML = '<div class="pdf-loading">这一页渲染失败：' + U.esc(e && e.message || e) + '</div>';
          });
        }
        draw();
        mask.addEventListener('click', function (e) {
          var b = e.target.closest('[data-pdf]');
          if (!b) return;
          var act = b.getAttribute('data-pdf');
          if (act === 'prev' && pageNo > 1) { pageNo--; draw(); }
          else if (act === 'next' && pageNo < pdf.numPages) { pageNo++; draw(); }
          else if (act === 'in' && scale < 3) { scale += 0.2; draw(); }
          else if (act === 'out' && scale > 0.5) { scale -= 0.2; draw(); }
        });
      }).catch(function (e) {
        if (loading) loading.textContent = 'PDF 打开失败：' + (e && e.message || e) + '。请点「下载文件」保存到本机查看。';
      });
    }

    if (/^data:/i.test(url)) {
      try {
        var d = dataUrlToBytes(url);
        showViewer(new Blob([d.bytes], { type: d.mime }), d.bytes);
      } catch (e) { U.toast('文件解析失败：' + e.message, 'err'); }
      return;
    }
    U.toast('正在打开文件…');
    var promise = fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.blob();
    });
    promise.then(function (blob) {
      if (!blob || !blob.size) throw new Error('文件为空');
      showViewer(blob);
    }).catch(function () {
      /* 远程取不到（如跨域）时退回直接打开原地址；仍失败则下载 */
      var w = window.open(url, '_blank', 'noopener');
      if (!w) downloadBlob(url, name);
    });
  };

  /* CSV 转义 */
  U.csvCell = function (v) {
    v = (v === null || v === undefined) ? '' : String(v);
    return '"' + v.replace(/"/g, '""') + '"';
  };
  U.csv = function (rows) {
    return '\ufeff' + rows.map(function (r) { return r.map(U.csvCell).join(','); }).join('\r\n');
  };

  /* ---------- 文本算法（本地规则，模拟 AI 辅助） ---------- */
  var STOP = '的 了 和 与 在 是 为 对 从 到 把 被 并 等 中 于 有 也 就 而 及 其 他 她 它 们 这 那 一 个 不 以 由 将 向 使 给 让 用 上 下 里 后 前 时 我 你 我们 单位 同志 工作'.split(/\s+/);

  U.keywords = function (text, n) {
    var t = String(text || '');
    var freq = {};
    // 中文 2-gram
    var zh = t.replace(/[^\u4e00-\u9fa5]/g, '');
    for (var i = 0; i < zh.length - 1; i++) {
      var w = zh.substr(i, 2);
      if (STOP.indexOf(w) >= 0) continue;
      freq[w] = (freq[w] || 0) + 1;
    }
    // 英文/数字词
    (t.match(/[A-Za-z][A-Za-z0-9\-]{2,}/g) || []).forEach(function (w) {
      freq[w] = (freq[w] || 0) + 1;
    });
    var arr = Object.keys(freq).map(function (k) { return [k, freq[k]]; });
    arr.sort(function (a, b) { return b[1] - a[1]; });
    var out = [], seen = [];
    arr.forEach(function (it) {
      if (out.length >= (n || 6)) return;
      var w = it[0];
      if (seen.some(function (s) { return s.indexOf(w) >= 0 || w.indexOf(s) >= 0; })) return;
      seen.push(w); out.push(w);
    });
    return out;
  };

  U.summary = function (text, len) {
    var t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    // 取前若干句，凑够长度
    var sents = t.split(/([。！？；])/).reduce(function (acc, cur) {
      if (/[。！？；]/.test(cur) && acc.length) acc[acc.length - 1] += cur; else acc.push(cur);
      return acc;
    }, []).filter(Boolean);
    var out = '';
    for (var i = 0; i < sents.length && out.length < (len || 90); i++) out += sents[i];
    if (!out) out = t.slice(0, len || 90);
    return out.length > (len || 90) ? out.slice(0, len || 90) + '…' : out;
  };

  /* 简易相似度：字符 2-gram Jaccard */
  U.similarity = function (a, b) {
    var ga = function (s) {
      var set = {}; s = String(s || '').replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '');
      for (var i = 0; i < s.length - 1; i++) set[s.substr(i, 2)] = 1;
      return set;
    };
    var A = ga(a), B = ga(b);
    var ka = Object.keys(A), kb = Object.keys(B);
    if (!ka.length || !kb.length) return 0;
    var inter = 0;
    ka.forEach(function (k) { if (B[k]) inter++; });
    return inter / (ka.length + kb.length - inter);
  };

  U.trim = function (s) { return String(s === undefined || s === null ? '' : s).trim(); };

  U.pick = function (arr, fn) {
    for (var i = 0; i < arr.length; i++) if (fn(arr[i], i)) return arr[i];
    return null;
  };

  /* 数组去重 / 移动 */
  U.uniq = function (a) { return a.filter(function (v, i) { return a.indexOf(v) === i; }); };
  U.toggle = function (arr, v) {
    var i = arr.indexOf(v);
    if (i >= 0) arr.splice(i, 1); else arr.push(v);
    return arr;
  };

  /* 省级行政区列表：地点录入的省份下拉。省份与城市随勾选框显示。 */
  U.PROVINCES = ['北京', '天津', '河北', '山西', '内蒙古', '辽宁', '吉林', '黑龙江', '上海', '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南', '广东', '广西', '海南', '重庆', '四川', '贵州', '云南', '西藏', '陕西', '甘肃', '青海', '宁夏', '新疆', '中国香港', '中国澳门', '中国台湾'];

  /* 省份 → 下一级行政区划（地级市 / 地区 / 自治州 / 盟；直辖市与特别行政区为市辖区） */
  U.PROVINCE_CITIES = {
    '北京': ['东城', '西城', '朝阳', '丰台', '石景山', '海淀', '门头沟', '房山', '通州', '顺义', '昌平', '大兴', '怀柔', '平谷', '密云', '延庆'],
    '天津': ['和平', '河东', '河西', '南开', '河北', '红桥', '东丽', '西青', '津南', '北辰', '武清', '宝坻', '滨海新区', '宁河', '静海', '蓟州'],
    '河北': ['石家庄', '唐山', '秦皇岛', '邯郸', '邢台', '保定', '张家口', '承德', '沧州', '廊坊', '衡水'],
    '山西': ['太原', '大同', '阳泉', '长治', '晋城', '朔州', '晋中', '运城', '忻州', '临汾', '吕梁'],
    '内蒙古': ['呼和浩特', '包头', '乌海', '赤峰', '通辽', '鄂尔多斯', '呼伦贝尔', '巴彦淖尔', '乌兰察布', '兴安盟', '锡林郭勒盟', '阿拉善盟'],
    '辽宁': ['沈阳', '大连', '鞍山', '抚顺', '本溪', '丹东', '锦州', '营口', '阜新', '辽阳', '盘锦', '铁岭', '朝阳', '葫芦岛'],
    '吉林': ['长春', '吉林', '四平', '辽源', '通化', '白山', '松原', '白城', '延边'],
    '黑龙江': ['哈尔滨', '齐齐哈尔', '鸡西', '鹤岗', '双鸭山', '大庆', '伊春', '佳木斯', '七台河', '牡丹江', '黑河', '绥化', '大兴安岭'],
    '上海': ['黄浦', '徐汇', '长宁', '静安', '普陀', '虹口', '杨浦', '闵行', '宝山', '嘉定', '浦东新区', '金山', '松江', '青浦', '奉贤', '崇明'],
    '江苏': ['南京', '无锡', '徐州', '常州', '苏州', '南通', '连云港', '淮安', '盐城', '扬州', '镇江', '泰州', '宿迁'],
    '浙江': ['杭州', '宁波', '温州', '嘉兴', '湖州', '绍兴', '金华', '衢州', '舟山', '台州', '丽水'],
    '安徽': ['合肥', '芜湖', '蚌埠', '淮南', '马鞍山', '淮北', '铜陵', '安庆', '黄山', '滁州', '阜阳', '宿州', '六安', '亳州', '池州', '宣城'],
    '福建': ['福州', '厦门', '莆田', '三明', '泉州', '漳州', '南平', '龙岩', '宁德'],
    '江西': ['南昌', '景德镇', '萍乡', '九江', '新余', '鹰潭', '赣州', '吉安', '宜春', '抚州', '上饶'],
    '山东': ['济南', '青岛', '淄博', '枣庄', '东营', '烟台', '潍坊', '济宁', '泰安', '威海', '日照', '临沂', '德州', '聊城', '滨州', '菏泽'],
    '河南': ['郑州', '开封', '洛阳', '平顶山', '安阳', '鹤壁', '新乡', '焦作', '濮阳', '许昌', '漯河', '三门峡', '南阳', '商丘', '信阳', '周口', '驻马店'],
    '湖北': ['武汉', '黄石', '十堰', '宜昌', '襄阳', '鄂州', '荆门', '孝感', '荆州', '黄冈', '咸宁', '随州', '恩施', '仙桃', '潜江', '天门', '神农架'],
    '湖南': ['长沙', '株洲', '湘潭', '衡阳', '邵阳', '岳阳', '常德', '张家界', '益阳', '郴州', '永州', '怀化', '娄底', '湘西'],
    '广东': ['广州', '韶关', '深圳', '珠海', '汕头', '佛山', '江门', '湛江', '茂名', '肇庆', '惠州', '梅州', '汕尾', '河源', '阳江', '清远', '东莞', '中山', '潮州', '揭阳', '云浮'],
    '广西': ['南宁', '柳州', '桂林', '梧州', '北海', '防城港', '钦州', '贵港', '玉林', '百色', '贺州', '河池', '来宾', '崇左'],
    '海南': ['海口', '三亚', '三沙', '儋州', '五指山', '琼海', '文昌', '万宁', '东方', '定安', '屯昌', '澄迈', '临高', '白沙', '昌江', '乐东', '陵水', '保亭', '琼中'],
    '重庆': ['渝中', '大渡口', '江北', '沙坪坝', '九龙坡', '南岸', '北碚', '渝北', '巴南', '万州', '涪陵', '黔江', '长寿', '江津', '合川', '永川', '南川', '綦江', '大足', '璧山', '铜梁', '潼南', '荣昌', '开州', '梁平', '武隆', '城口', '丰都', '垫江', '忠县', '云阳', '奉节', '巫山', '巫溪', '石柱', '秀山', '酉阳', '彭水'],
    '四川': ['成都', '自贡', '攀枝花', '泸州', '德阳', '绵阳', '广元', '遂宁', '内江', '乐山', '南充', '眉山', '宜宾', '广安', '达州', '雅安', '巴中', '资阳', '阿坝', '甘孜', '凉山'],
    '贵州': ['贵阳', '六盘水', '遵义', '安顺', '毕节', '铜仁', '黔西南', '黔东南', '黔南'],
    '云南': ['昆明', '曲靖', '玉溪', '保山', '昭通', '丽江', '普洱', '临沧', '楚雄', '红河', '文山', '西双版纳', '大理', '德宏', '怒江', '迪庆'],
    '西藏': ['拉萨', '日喀则', '昌都', '林芝', '山南', '那曲', '阿里'],
    '陕西': ['西安', '铜川', '宝鸡', '咸阳', '渭南', '延安', '汉中', '榆林', '安康', '商洛'],
    '甘肃': ['兰州', '嘉峪关', '金昌', '白银', '天水', '武威', '张掖', '平凉', '酒泉', '庆阳', '定西', '陇南', '临夏', '甘南'],
    '青海': ['西宁', '海东', '海北', '黄南', '海南州', '果洛', '玉树', '海西'],
    '宁夏': ['银川', '石嘴山', '吴忠', '固原', '中卫'],
    '新疆': ['乌鲁木齐', '克拉玛依', '吐鲁番', '哈密', '昌吉', '博尔塔拉', '巴音郭楞', '阿克苏', '克孜勒苏', '喀什', '和田', '伊犁', '塔城', '阿勒泰'],
    '中国香港': ['中西区', '湾仔', '东区', '南区', '油尖旺', '深水埗', '九龙城', '黄大仙', '观塘', '荃湾', '屯门', '元朗', '北区', '大埔', '沙田', '西贡', '葵青', '离岛'],
    '中国澳门': ['花地玛堂区', '圣安多尼堂区', '大堂区', '望德堂区', '风顺堂区', '嘉模堂区', '圣方济各圣堂区'],
    '中国台湾': ['台北', '新北', '桃园', '台中', '台南', '高雄', '基隆', '新竹市', '嘉义市', '新竹县', '苗栗', '彰化', '南投', '云林', '嘉义县', '屏东', '宜兰', '花莲', '台东', '澎湖', '金门', '连江']
  };
  /* 无省份时的城市兜底：全部主要城市去重，仍可自由输入 */
  U.allCities = function () {
    if (U._allCities) return U._allCities;
    var seen = {}, arr = [];
    Object.keys(U.PROVINCE_CITIES).forEach(function (p) {
      U.PROVINCE_CITIES[p].forEach(function (c) { if (!seen[c]) { seen[c] = 1; arr.push(c); } });
    });
    U._allCities = arr;
    return arr;
  };

  /* 国别/地区列表：录入页与时间树显示共用（后者据此剥离地点前的国别前缀） */
  U.COUNTRY_LIST = ['中国', '中国香港', '中国澳门', '中国台湾', '日本', '韩国', '新加坡', '马来西亚', '泰国', '越南', '印度', '美国', '加拿大', '英国', '法国', '德国', '意大利', '西班牙', '澳大利亚', '新西兰', '俄罗斯', '其他'];

  /* 常用地点列表：录入页与智能整理页共用的地点下拉选项（城市 + 知名地点，均为建议值，仍可自由输入任意地点） */
  U.CITY_LIST = [
    '北京', '上海', '广州', '深圳', '杭州', '南京', '苏州', '成都', '重庆', '武汉', '西安', '天津', '青岛', '厦门', '长沙', '郑州', '济南', '合肥', '福州', '昆明',
    '大连', '宁波', '无锡', '东莞', '佛山', '沈阳', '哈尔滨', '长春', '石家庄', '太原', '南昌', '贵阳', '南宁', '海口', '兰州', '西宁', '银川', '乌鲁木齐', '呼和浩特', '拉萨',
    '常州', '南通', '徐州', '温州', '绍兴', '嘉兴', '金华', '台州', '烟台', '潍坊', '淄博', '威海', '洛阳', '开封', '扬州', '镇江', '宜昌', '襄阳', '株洲', '湘潭',
    '香港', '澳门', '台北', '高雄', '台中', '东京', '大阪', '京都', '名古屋', '首尔', '釜山', '新加坡', '曼谷', '吉隆坡', '河内', '纽约', '洛杉矶', '旧金山', '芝加哥', '多伦多',
    '伦敦', '巴黎', '柏林', '罗马', '悉尼', '墨尔本', '奥克兰', '迪拜',
    '北京故宫', '杭州西湖', '上海外滩', '西安兵马俑', '桂林漓江', '西藏布达拉宫', '云南丽江古城', '安徽黄山', '四川九寨沟', '湖南张家界'
  ];

  /* ---------- 轻量 UI 片段（供各视图复用） ---------- */
  U.uiField = function (label, ctrl, req, full) {
    /* req：必填字段，标签前加红色星号（.field label .req 已定义配色） */
    return '<div class="field' + (full ? ' full' : '') + '"><label>' +
      (req ? '<i class="req" title="必填">*</i> ' : '') + U.esc(label) + '</label>' + ctrl + '</div>';
  };
  U.uiCard = function (title, body) {
    return '<div class="card"><div class="card-hd"><h3>' + U.esc(title) + '</h3></div>' +
      '<div class="card-bd">' + body + '</div></div>';
  };
  U.maskOpenid = function (oid) {
    if (!oid) return '—';
    return oid.length > 12 ? (oid.slice(0, 8) + '****' + oid.slice(-4)) : oid;
  };

  /* 线性小图标（说明徽标用，不使用汉字） */
  U.ico = function (name) {
    var P = {
      layers: '<path d="m12 3.2 8.3 4.6L12 12.4 3.7 7.8 12 3.2Z"/><path d="m4.4 12.4 7.6 4.2 7.6-4.2"/><path d="m4.4 16.7 7.6 4.2 7.6-4.2"/>',
      sliders: '<path d="M4.5 7.2h15M4.5 16.8h15"/><circle cx="9.4" cy="7.2" r="2.5"/><circle cx="14.6" cy="16.8" r="2.5"/>',
      spark: '<path d="M12 3c.55 4.1 2.35 5.9 6.5 6.5-4.15.6-5.95 2.4-6.5 6.5-.55-4.1-2.35-5.9-6.5-6.5C9.65 8.9 11.45 7.1 12 3Z"/><path d="M18.6 14.2c.3 2.2 1.25 3.15 3.4 3.45-2.15.3-3.1 1.25-3.4 3.45-.3-2.2-1.25-3.15-3.4-3.45 2.15-.3 3.1-1.25 3.4-3.45Z"/>',
      split: '<path d="M5 5.5c3.8.4 5.6 2 7.2 4.6M5 18.5c3.8-.4 5.6-2 7.2-4.6"/><path d="M13.5 6.5h6v6M13.5 17.5h6v-6"/>',
      search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15.2 15.2 5.3 5.3"/>',
      folder: '<path d="M3.5 6.8a2 2 0 0 1 2-2h4.2l2 2.4h6.8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z"/>',
      clip: '<path d="M20.5 11.5 12 20a5.4 5.4 0 0 1-7.6-7.6l8.2-8.2a3.6 3.6 0 0 1 5.1 5.1l-8.2 8.2a1.8 1.8 0 0 1-2.5-2.5l7.5-7.5"/>',
      image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="8.8" cy="9.6" r="1.7"/><path d="m5.5 18 4.6-4.6a1.7 1.7 0 0 1 2.4 0l5.6 5.4"/><path d="m14.2 15.4 1.7-1.7a1.7 1.7 0 0 1 2.4 0l2.2 2.1"/>',
      book: '<path d="M12 6.6C10.3 5 8.1 4.2 5.2 4.2c-.7 0-1.2.5-1.2 1.2v10.9c0 .7.5 1.2 1.2 1.2 2.9 0 5.1.8 6.8 2.3 1.7-1.5 3.9-2.3 6.8-2.3.7 0 1.2-.5 1.2-1.2V5.4c0-.7-.5-1.2-1.2-1.2-2.9 0-5.1.8-6.8 2.4Z"/><path d="M12 6.6v12.3"/>',
      gear: '<circle cx="12" cy="12" r="3.4"/><circle cx="12" cy="12" r="7.4" stroke-dasharray="3.2 2.7"/>'
    };
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (P[name] || '') + '</svg>';
  };
  /* 说明条目：图案徽标 + 文字 */
  U.stepItem = function (icon, txt) {
    return '<div class="step-item"><span class="step-badge">' + U.ico(icon) +
      '</span><span class="step-txt">' + txt + '</span></div>';
  };
  /* 右栏说明卡（主题页 / 智能整理页共用同一组件，保证两边字体格式一致）
     items: [{icon, head, txt}]，head 加粗独立一行，txt 为说明文字；grid=true 时条目横向自适应平铺 */
  U.guideCard = function (title, items, foot, grid) {
    return global.uiCard(title, '<div class="' + (grid ? 'guide-grid' : 'guide-list') + '">' + items.map(function (it) {
      return '<div class="guide-item"><span class="guide-badge">' + U.ico(it.icon) + '</span>' +
        '<span class="guide-txt"><b>' + it.head + '</b><span>' + it.txt + '</span></span></div>';
    }).join('') + '</div>' +
      (foot ? '<div class="note-strip mt16">' + foot + '</div>' : ''));
  };

  /* 图片压缩：最长边 ≤1280 / JPEG 0.82，迭代降质直至可进 localStorage（限约 2.4MB）。
     小图原样保留；失败或压完仍超限回调 null（由调用方提示）。智能整理 / 写分享上传共用。 */
  U.compressImage = function (dataUrl, cb) {
    var LIMIT = 3200000;
    if (dataUrl.length <= 700000) { cb(dataUrl); return; }
    var img = new Image();
    img.onload = function () {
      try {
        var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        if (!w || !h) { cb(dataUrl.length <= LIMIT ? dataUrl : null); return; }
        var scale = Math.min(1, 1280 / Math.max(w, h));
        var cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(w * scale));
        cv.height = Math.max(1, Math.round(h * scale));
        var ctx = cv.getContext && cv.getContext('2d');
        if (!ctx) { cb(dataUrl.length <= LIMIT ? dataUrl : null); return; }
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
        var q = 0.82, out = cv.toDataURL('image/jpeg', q);
        while (out.length > LIMIT && q > 0.4) { q -= 0.15; out = cv.toDataURL('image/jpeg', q); }
        cb(out.length <= LIMIT ? out : null);
      } catch (e) { cb(dataUrl.length <= LIMIT ? dataUrl : null); }
    };
    img.onerror = function () { cb(dataUrl.length <= LIMIT ? dataUrl : null); };
    img.src = dataUrl;
  };

  global.U = U;
  global.uiField = U.uiField;
  global.uiCard = U.uiCard;
  global.maskOpenid = U.maskOpenid;
})(window);
