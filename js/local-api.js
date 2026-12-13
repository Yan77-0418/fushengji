/* 纯前端模式：把服务端 API 搬进浏览器（IndexedDB 持久化）
   只在 window.__LOCAL_MODE__ 为 true 时接管 fetch，其余场景完全不影响原有后端。
   目的：没有服务器也能完整使用——注册、登录、写事项、上传附件、世界页、管理端。
   数据只存在当前浏览器里，换设备 / 清缓存会丢，所以设置页提供了导出备份。 */
(function (global) {
  'use strict';
  if (!global.__LOCAL_MODE__) return;

  /* file:// 打开时，部分浏览器把 localStorage 判为不可用（opaque origin）。
     这里探一次，不可用就换成内存实现，避免整站因为这个报错而白屏。
     代价只是「刷新后要重新登录」，数据本身走 IndexedDB。 */
  (function guardStorage() {
    try {
      global.localStorage.setItem('__fs_probe__', '1');
      global.localStorage.removeItem('__fs_probe__');
      return;
    } catch (e) { /* 下面兜底 */ }
    var box = {};
    var shim = {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(box, k) ? String(box[k]) : null; },
      setItem: function (k, v) { box[k] = String(v); },
      removeItem: function (k) { delete box[k]; },
      clear: function () { box = {}; },
      key: function (i) { var ks = Object.keys(box); return i < ks.length ? ks[i] : null; }
    };
    Object.defineProperty(shim, 'length', { get: function () { return Object.keys(box).length; } });
    try {
      Object.defineProperty(global, 'localStorage', { configurable: true, value: shim });
    } catch (e2) {
      try { global.localStorage = shim; } catch (e3) { }
    }
  })();

  var DB_NAME = 'fusheng-local';
  var STORE = 'kv';
  var mem = { users: [], posts: [], sessions: {}, data: {}, uploads: {}, codes: {} };
  var ready = null;
  var idb = null;

  /* ---------- IndexedDB：启动时全量读进内存，写入防抖落盘 ---------- */
  function openDB() {
    return new Promise(function (resolve) {
      try {
        var req = global.indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
  }
  function idbGet(key) {
    return new Promise(function (resolve) {
      if (!idb) return resolve(null);
      try {
        var tx = idb.transaction(STORE, 'readonly').objectStore(STORE).get(key);
        tx.onsuccess = function () { resolve(tx.result == null ? null : tx.result); };
        tx.onerror = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
  }
  var pending = null;
  function flush() {
    if (!idb) return;
    try {
      var tx = idb.transaction(STORE, 'readwrite');
      var os = tx.objectStore(STORE);
      os.put(mem.users, 'users');
      os.put(mem.posts, 'posts');
      os.put(mem.sessions, 'sessions');
      os.put(mem.uploads, 'uploads');
      os.put(mem.codes, 'codes');
      Object.keys(mem.data).forEach(function (uid) { os.put(mem.data[uid], 'data:' + uid); });
    } catch (e) { /* 配额满等情况忽略 */ }
  }
  function save() {
    if (pending) return;
    pending = setTimeout(function () {
      pending = null;
      if (idb) flush();
      else {
        try { global.localStorage.setItem('fs_local_db', JSON.stringify(mem)); } catch (e) { }
      }
    }, 250);
  }

  ready = openDB().then(function (db) {
    idb = db;
    if (!idb) {                       /* 没有 IndexedDB 时退回 localStorage */
      try {
        var raw = global.localStorage.getItem('fs_local_db');
        if (raw) mem = JSON.parse(raw);
      } catch (e) { }
      return;
    }
    return Promise.all([idbGet('users'), idbGet('posts'), idbGet('sessions'), idbGet('uploads'), idbGet('codes')])
      .then(function (arr) {
        mem.users = arr[0] || [];
        mem.posts = arr[1] || [];
        mem.sessions = arr[2] || {};
        mem.uploads = arr[3] || {};
        mem.codes = arr[4] || {};
        var uids = mem.users.map(function (u) { return u.id; });
        return Promise.all(uids.map(function (uid) { return idbGet('data:' + uid); }))
          .then(function (ds) {
            uids.forEach(function (uid, i) { if (ds[i]) mem.data[uid] = ds[i]; });
          });
      });
  }).then(function () {
    if (!mem.users.length) seedAdmin();
  });

  /* ---------- 工具 ---------- */
  function nowISO() { return new Date().toISOString().slice(0, 19); }
  function rid(p) {
    var s = '';
    var a = new Uint8Array(8);
    (global.crypto || global.msCrypto).getRandomValues(a);
    for (var i = 0; i < a.length; i++) s += ('0' + a[i].toString(16)).slice(-2);
    return (p || '') + s + String(Date.now() % 100000);
  }
  function saltHex() {
    var a = new Uint8Array(16);
    (global.crypto || global.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function hex(buf) {
    return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  /* PBKDF2-SHA256，10 万次；WebCrypto 不可用时退回简单散列（仅本地演示，强度略低） */
  function hashPass(pass, salt) {
    if (global.crypto && global.crypto.subtle && global.TextEncoder) {
      var enc = new global.TextEncoder();
      return global.crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits'])
        .then(function (key) {
          return global.crypto.subtle.deriveBits(
            { name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' }, key, 256);
        }).then(function (bits) { return 'pbkdf2$' + hex(bits); })
        .catch(function () { return Promise.resolve(weakHash(pass, salt)); });
    }
    return Promise.resolve(weakHash(pass, salt));
  }
  function weakHash(pass, salt) {
    var s = salt + '|' + pass, h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return 'weak$' + h.toString(16);
  }
  function maskPhone(p) {
    p = String(p || '').replace(/\D/g, '');
    return p.length < 7 ? '' : p.slice(0, 3) + '****' + p.slice(-4);
  }
  function publicUser(u) {
    return {
      id: u.id, username: u.username, name: u.name, avatar: u.avatar || '',
      hint: u.hint || '', role: u.role, status: u.status,
      phone: maskPhone(u.phone), hasPhone: !!u.phone,
      createdAt: u.created_at, lastLoginAt: u.last_login_at
    };
  }
  function userByToken(tok) {
    var uid = mem.sessions[tok];
    if (!uid) return null;
    return mem.users.filter(function (u) { return u.id === uid && u.status !== 'deleted'; })[0] || null;
  }
  function adminOrNull(tok) {
    var u = userByToken(tok);
    return (u && u.role === 'admin') ? u : null;
  }
  function miniDb(seed) {
    return seed || {
      version: 3, subjects: [], deeds: [], categories: [], tags: [], topics: [],
      assets: [], posts: [], logs: [], relations: [], profiles: [], meta: {}
    };
  }

  /* 首次使用：预置本地管理员，和服务器版一致 */
  function seedAdmin() {
    var salt = saltHex();
    hashPass('admin123', salt).then(function (h) {
      mem.users.push({
        id: rid('acc'), username: 'admin', name: '管理员', pass_hash: h, salt: salt,
        hint: '初始密码 admin123', avatar: '🛡️', role: 'admin', status: 'active',
        created_at: nowISO(), last_login_at: nowISO(), phone: ''
      });
      save();
    });
  }

  /* ---------- 业务 ---------- */
  function handle(method, path, query, body, tok) {
    var m;
    var u = userByToken(tok);

    /* 账号 */
    if (path === '/api/register' && method === 'POST') {
      var name = (body.name || '').trim();
      var username = (body.username || '').trim() || name;
      var pass = String(body.pass || '');
      var phone = String(body.phone || '').replace(/\D/g, '');
      if (!name) return [400, { ok: false, msg: '请填写昵称' }];
      if (pass.length < 6) return [400, { ok: false, msg: '密码至少 6 位' }];
      if (phone && !/^1\d{10}$/.test(phone)) return [400, { ok: false, msg: '手机号格式不对（11 位，1 开头）' }];
      if (mem.users.some(function (x) { return x.username === username && x.status !== 'deleted'; }))
        return [400, { ok: false, msg: '登录名「' + username + '」已被占用，换一个' }];
      if (phone && mem.users.some(function (x) { return x.phone === phone; }))
        return [400, { ok: false, msg: '这个手机号已经注册过了，可以直接登录' }];
      var salt = saltHex();
      return hashPass(pass, salt).then(function (h) {
        var nu = {
          id: rid('acc'), username: username, name: name, pass_hash: h, salt: salt,
          hint: (body.hint || '').trim(), avatar: (body.avatar || '').trim(),
          role: 'owner', status: 'active', created_at: nowISO(), last_login_at: nowISO(), phone: phone
        };
        mem.users.push(nu);
        mem.data[nu.id] = miniDb(null);
        var token = rid('tk');
        mem.sessions[token] = nu.id;
        save();
        return [200, { ok: true, token: token, user: publicUser(nu) }];
      });
    }

    if (path === '/api/login' && method === 'POST') {
      var acct = String(body.username || '').trim();
      var digits = acct.replace(/\D/g, '');
      var found = /^1\d{10}$/.test(digits)
        ? mem.users.filter(function (x) { return x.phone === digits; })[0]
        : null;
      if (!found) found = mem.users.filter(function (x) { return x.username === acct; })[0];
      if (!found || found.status === 'deleted') return [401, { ok: false, msg: '没有这个账号，或该手机号还没绑定账号' }];
      if (found.status !== 'active') return [403, { ok: false, msg: '该账号已被停用或注销' }];
      return hashPass(String(body.pass || ''), found.salt).then(function (h) {
        if (h !== found.pass_hash) return [401, { ok: false, msg: '密码不对' }];
        found.last_login_at = nowISO();
        var token = rid('tk');
        mem.sessions[token] = found.id;
        save();
        return [200, { ok: true, token: token, user: publicUser(found) }];
      });
    }

    /* 本地版验证码登录：验证码由 auth.js 本地生成并写入 mem.codes，这里校验后签发会话 */
    if (path === '/api/code-login' && method === 'POST') {
      var cp = String(body.phone || '').replace(/\D/g, '');
      var cc = String(body.code || '').replace(/\D/g, '');
      if (!/^1\d{10}$/.test(cp) || !/^\d{6}$/.test(cc)) return [400, { ok: false, msg: '参数不正确' }];
      var saved = mem.codes[cp];
      if (!saved || saved.code !== cc || Date.now() > (saved.exp || 0))
        return [400, { ok: false, msg: '验证码不对或已过期，请重新获取' }];
      var cu = mem.users.filter(function (x) { return x.phone === cp && x.status === 'active'; })[0];
      if (!cu) return [404, { ok: false, msg: '该手机号尚未注册，请先注册' }];
      delete mem.codes[cp];
      cu.last_login_at = nowISO();
      var ctk = rid('tk');
      mem.sessions[ctk] = cu.id;
      save();
      return [200, { ok: true, token: ctk, user: publicUser(cu) }];
    }

    /* 把 auth.js 本地生成的验证码写入后端，供 code-login / forgot/reset 校验 */
    if (path === '/api/code-set' && method === 'POST') {
      var sp = String(body.phone || '').replace(/\D/g, '');
      var sc = String(body.code || '').replace(/\D/g, '');
      if (!/^1\d{10}$/.test(sp) || !/^\d{6}$/.test(sc)) return [400, { ok: false, msg: '参数不正确' }];
      mem.codes[sp] = { code: sc, exp: Date.now() + 10 * 60 * 1000 };
      save();
      return [200, { ok: true }];
    }

    /* 重设密码时，用本地验证码覆盖后端 reset_code */
    if (path === '/api/forgot/reset-sync' && method === 'POST') {
      var rp2 = String(body.phone || '').replace(/\D/g, '');
      var rc2 = String(body.code || '').replace(/\D/g, '');
      var ru2 = mem.users.filter(function (x) { return x.phone === rp2; })[0];
      if (ru2) { ru2.reset_code = rc2; ru2.reset_exp = Date.now() + 10 * 60 * 1000; save(); }
      return [200, { ok: true }];
    }

    if (path === '/api/logout') { if (tok) delete mem.sessions[tok]; save(); return [200, { ok: true }]; }
    if (path === '/api/me') return u ? [200, { ok: true, user: publicUser(u) }] : [401, { ok: false, msg: '未登录' }];

    if (path === '/api/change-pass' && method === 'POST') {
      if (!u) return [401, { ok: false, msg: '未登录' }];
      if (String(body.newPass || '').length < 6) return [400, { ok: false, msg: '新密码至少 6 位' }];
      return hashPass(String(body.oldPass || ''), u.salt).then(function (h) {
        if (h !== u.pass_hash) return [400, { ok: false, msg: '原密码不对' }];
        var salt = saltHex();
        return hashPass(String(body.newPass), salt).then(function (nh) {
          u.pass_hash = nh; u.salt = salt; save();
          return [200, { ok: true }];
        });
      });
    }

    if (path === '/api/update-profile' && method === 'POST') {
      if (!u) return [401, { ok: false, msg: '未登录' }];
      ['name', 'avatar', 'hint'].forEach(function (k) {
        if (body[k] != null && String(body[k]).trim() !== '') u[k] = String(body[k]).trim();
      });
      save();
      return [200, { ok: true, user: publicUser(u) }];
    }

    if (path === '/api/delete-account' && method === 'POST') {
      if (!u) return [401, { ok: false, msg: '未登录' }];
      u.status = 'deleted';
      delete mem.data[u.id];
      mem.posts = mem.posts.filter(function (p) { return p.owner_id !== u.id; });
      save();
      return [200, { ok: true }];
    }

    /* 找回密码：本地版直接把验证码回显（没有短信通道） */
    if (path === '/api/forgot/start' && method === 'POST') {
      var fp = String(body.phone || '').replace(/\D/g, '');
      if (!/^1\d{10}$/.test(fp)) return [400, { ok: false, msg: '请输入 11 位手机号' }];
      var fu = mem.users.filter(function (x) { return x.phone === fp && x.status !== 'deleted'; })[0];
      if (!fu) return [404, { ok: false, msg: '这个手机号还没有绑定账号' }];
      var code = String(Math.floor(100000 + Math.random() * 900000));
      fu.reset_code = code;
      fu.reset_exp = Date.now() + 10 * 60 * 1000;
      save();
      return [200, {
        ok: true, devCode: code, ttl: 600, phone: maskPhone(fp),
        msg: '验证码已生成（纯前端版没有短信通道，直接显示）'
      }];
    }
    if (path === '/api/forgot/reset' && method === 'POST') {
      var rp = String(body.phone || '').replace(/\D/g, '');
      var rc = String(body.code || '').replace(/\D/g, '');
      if (String(body.pass || '').length < 6) return [400, { ok: false, msg: '新密码至少 6 位' }];
      var ru = mem.users.filter(function (x) { return x.phone === rp; })[0];
      if (!ru) return [404, { ok: false, msg: '这个手机号还没有绑定账号' }];
      if (!ru.reset_code) return [400, { ok: false, msg: '请先获取验证码' }];
      if (Date.now() > (ru.reset_exp || 0)) return [400, { ok: false, msg: '验证码已过期，请重新获取' }];
      if (rc !== ru.reset_code) return [400, { ok: false, msg: '验证码不对' }];
      var ns = saltHex();
      return hashPass(String(body.pass), ns).then(function (nh) {
        ru.pass_hash = nh; ru.salt = ns; ru.reset_code = null; ru.reset_exp = null;
        save();
        return [200, { ok: true, msg: '密码已重设，可以用新密码登录了' }];
      });
    }

    /* 我的数据 */
    if (path === '/api/data') {
      if (!u) return [401, { ok: false, msg: '未登录' }];
      if (method === 'GET') return [200, { ok: true, db: mem.data[u.id] || miniDb(null) }];
      if (method === 'PUT') {
        var db = body.db;
        if (!db || typeof db !== 'object') return [400, { ok: false, msg: '数据格式不正确' }];
        var keys = ['version', 'subjects', 'deeds', 'categories', 'tags', 'topics',
                    'assets', 'posts', 'logs', 'profiles', 'relations', 'meta'];
        var clean = {};
        keys.forEach(function (k) {
          clean[k] = (k === 'version' || k === 'meta') ? (db[k] || {}) : (db[k] || []);
        });
        mem.data[u.id] = clean;
        save();
        return [200, { ok: true }];
      }
    }

    /* 上传：转 dataURL 直接存本地（纯前端版没有文件服务） */
    if (path === '/api/upload' && method === 'POST') {
      if (!u) return [401, { ok: false, msg: '请先登录再上传文件' }];
      var data = String(body.data || '');
      if (!data) return [400, { ok: false, msg: '文件内容为空' }];
      /* 有 IndexedDB 时可放宽到 2MB；退回 localStorage（约 5MB 上限）时收紧到 600KB */
      var maxLen = idb ? 2.6 * 1024 * 1024 : 0.6 * 1024 * 1024;
      if (data.length > maxLen) {
        return [400, {
          ok: false,
          msg: idb ? '纯前端版单个附件请控制在 2MB 以内' : '当前浏览器存储受限，附件请控制在 600KB 以内'
        }];
      }
      var fid = rid('f');
      var mime = body.mime || 'application/octet-stream';
      /* 前端传过来的是裸 base64，这里补回 data URL，<img src> 才能直接用 */
      var url = data.indexOf('data:') === 0
        ? data
        : 'data:' + mime + ';base64,' + data.replace(/\s/g, '');
      mem.uploads[fid] = url;
      save();
      return [200, {
        ok: true, file: {
          id: fid, name: body.name || 'file', url: url,
          size: Math.round(url.length * 0.75), mime: mime
        }
      }];
    }

    /* 世界 */
    if (path === '/api/posts' && method === 'GET') {
      var page = Math.max(1, parseInt(query.page || '1', 10) || 1);
      var per = 12;
      var owner = query.owner || '';
      var status = query.status || '';
      var list = mem.posts.filter(function (p) {
        if (owner === 'me' && (!u || p.owner_id !== u.id)) return false;
        if (status && p.status !== status) return false;
        return p.status !== 'deleted';
      }).sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
      return [200, {
        ok: true, total: list.length, page: page, per: per,
        posts: list.slice((page - 1) * per, page * per).map(postPublic)
      }];
    }
    if (path === '/api/posts' && method === 'POST') {
      if (!u) return [401, { ok: false, msg: '请先登录再发布' }];
      var title = (body.title || '').trim(), content = (body.content || '').trim();
      if (!title && !content) return [400, { ok: false, msg: '标题或正文至少填一项' }];
      var np = {
        id: rid('post'), owner_id: u.id, owner_name: u.name, title: title, content: content,
        images: Array.isArray(body.images) ? body.images : [], status: 'published',
        likes: 0, liked_by: [], comments: [], shared_by: [], fav_by: [],
        created_at: nowISO()
      };
      mem.posts.push(np); save();
      return [200, { ok: true, post: postPublic(np) }];
    }
    if ((m = path.match(/^\/api\/posts\/([\w]+)$/))) {
      var pid = m[1];
      var post = mem.posts.filter(function (x) { return x.id === pid; })[0];
      if (!post) return [404, { ok: false, msg: '帖子不存在' }];
      if (method === 'GET') return [200, { ok: true, post: postPublic(post) }];
      if (method === 'DELETE') {
        if (!u) return [401, { ok: false, msg: '未登录' }];
        if (post.owner_id !== u.id && u.role !== 'admin') return [403, { ok: false, msg: '只能删除自己的帖子' }];
        mem.posts = mem.posts.filter(function (x) { return x.id !== pid; });
        save();
        return [200, { ok: true }];
      }
    }
    if ((m = path.match(/^\/api\/posts\/([\w]+)\/(like|comment|fav|share)$/))) {
      if (!u) return [401, { ok: false, msg: '未登录' }];
      var p2 = mem.posts.filter(function (x) { return x.id === m[1]; })[0];
      if (!p2) return [404, { ok: false, msg: '帖子不存在' }];
      var kind = m[2];
      if (kind === 'comment') {
        var txt = (body.content || '').trim();
        if (!txt) return [400, { ok: false, msg: '评论内容不能为空' }];
        p2.comments = p2.comments || [];
        p2.comments.push({ id: rid('cm'), name: u.name, content: txt, at: nowISO() });
        save();
        return [200, { ok: true, comments: p2.comments }];
      }
      var arrName = kind === 'like' ? 'liked_by' : (kind === 'fav' ? 'fav_by' : 'shared_by');
      var arr = p2[arrName] || [];
      var on = arr.indexOf(u.id) < 0;
      arr = on ? arr.concat([u.id]) : arr.filter(function (x) { return x !== u.id; });
      p2[arrName] = arr;
      if (kind === 'like') p2.likes = arr.length;
      save();
      if (kind === 'like') return [200, { ok: true, likes: arr.length, liked: on }];
      if (kind === 'fav') return [200, { ok: true, favs: arr.length, faved: on }];
      return [200, { ok: true, shares: arr.length, shared: on }];
    }

    /* 管理端 */
    if (path === '/api/admin/stats') {
      if (!adminOrNull(tok)) return [403, { ok: false, msg: '需要管理员权限' }];
      var alive = mem.users.filter(function (x) { return x.status !== 'deleted'; });
      var deeds = 0;
      Object.keys(mem.data).forEach(function (k) { deeds += (mem.data[k].deeds || []).length; });
      return [200, {
        ok: true, stats: {
          users: alive.length,
          admins: alive.filter(function (x) { return x.role === 'admin'; }).length,
          disabled: alive.filter(function (x) { return x.status === 'disabled'; }).length,
          deeds: deeds, posts: mem.posts.length,
          removedPosts: mem.posts.filter(function (x) { return x.status === 'removed'; }).length,
          likes: mem.posts.reduce(function (s, x) { return s + (x.likes || 0); }, 0)
        }
      }];
    }
    if (path === '/api/admin/users' && method === 'GET') {
      if (!adminOrNull(tok)) return [403, { ok: false, msg: '需要管理员权限' }];
      var q = String(query.q || '').toLowerCase();
      var rows = mem.users.filter(function (x) {
        if (x.status === 'deleted') return false;
        if (!q) return true;
        return (x.username + ' ' + x.name + ' ' + (x.phone || '') + ' ' + x.role).toLowerCase().indexOf(q) >= 0;
      }).map(function (x) {
        var d = mem.data[x.id] || {};
        return {
          id: x.id, username: x.username, name: x.name, avatar: x.avatar || '',
          role: x.role, status: x.status, createdAt: x.created_at, lastLoginAt: x.last_login_at,
          deedCount: (d.deeds || []).length,
          postCount: mem.posts.filter(function (p) { return p.owner_id === x.id; }).length,
          phone: maskPhone(x.phone), hasPhone: !!x.phone
        };
      });
      return [200, { ok: true, users: rows }];
    }
    if ((m = path.match(/^\/api\/admin\/users\/([\w]+)\/(disable|role|phone|reset-pass)$/))) {
      if (!adminOrNull(tok)) return [403, { ok: false, msg: '需要管理员权限' }];
      var tu = mem.users.filter(function (x) { return x.id === m[1]; })[0];
      if (!tu || tu.status === 'deleted') return [404, { ok: false, msg: '用户不存在' }];
      var act = m[2];
      if (act === 'disable') {
        if (tu.role === 'admin' && body.status === 'disabled' &&
            mem.users.filter(function (x) { return x.role === 'admin' && x.status === 'active'; }).length <= 1)
          return [400, { ok: false, msg: '至少保留一个激活的管理员' }];
        tu.status = body.status === 'active' ? 'active' : 'disabled';
        save();
        return [200, { ok: true }];
      }
      if (act === 'role') {
        var role = body.role;
        if (role !== 'admin' && role !== 'owner') return [400, { ok: false, msg: '角色不合法' }];
        if (tu.role === 'admin' && role !== 'admin' &&
            mem.users.filter(function (x) { return x.role === 'admin' && x.status === 'active'; }).length <= 1)
          return [400, { ok: false, msg: '至少保留一个管理员' }];
        tu.role = role; save();
        return [200, { ok: true, role: role }];
      }
      if (act === 'phone') {
        var np2 = String(body.phone || '').replace(/\D/g, '');
        if (np2 && !/^1\d{10}$/.test(np2)) return [400, { ok: false, msg: '手机号格式不对（11 位，1 开头）' }];
        if (np2 && mem.users.some(function (x) { return x.phone === np2 && x.id !== tu.id; }))
          return [400, { ok: false, msg: '这个手机号已经绑在另一个账号上' }];
        tu.phone = np2 || ''; save();
        return [200, { ok: true, phone: maskPhone(np2) }];
      }
      if (act === 'reset-pass') {
        var pwd = String(body.pass || '').trim();
        if (pwd && pwd.length < 6) return [400, { ok: false, msg: '密码至少 6 位' }];
        if (!pwd) {
          var pool = 'abcdefghjkmnpqrstuvwxyz23456789';
          pwd = '';
          for (var i = 0; i < 8; i++) pwd += pool[Math.floor(Math.random() * pool.length)];
        }
        var s2 = saltHex();
        return hashPass(pwd, s2).then(function (h2) {
          tu.pass_hash = h2; tu.salt = s2; tu.reset_code = null; tu.reset_exp = null;
          save();
          return [200, { ok: true, pass: pwd, msg: '密码已重置' }];
        });
      }
    }
    if ((m = path.match(/^\/api\/admin\/users\/([\w]+)$/)) && method === 'DELETE') {
      if (!adminOrNull(tok)) return [403, { ok: false, msg: '需要管理员权限' }];
      var du = mem.users.filter(function (x) { return x.id === m[1]; })[0];
      if (!du) return [404, { ok: false, msg: '用户不存在' }];
      if (du.role === 'admin' &&
          mem.users.filter(function (x) { return x.role === 'admin' && x.status !== 'deleted'; }).length <= 1)
        return [400, { ok: false, msg: '至少保留一个管理员账号' }];
      du.status = 'deleted';
      delete mem.data[du.id];
      mem.posts = mem.posts.filter(function (p) { return p.owner_id !== du.id; });
      save();
      return [200, { ok: true }];
    }
    if (path === '/api/admin/posts' && method === 'GET') {
      if (!adminOrNull(tok)) return [403, { ok: false, msg: '需要管理员权限' }];
      var st = query.status || '';
      var ps = mem.posts.filter(function (p) { return p.status !== 'deleted' && (!st || p.status === st); });
      return [200, { ok: true, total: ps.length, posts: ps.map(postPublic) }];
    }
    if ((m = path.match(/^\/api\/admin\/posts\/([\w]+)(?:\/moderate)?$/))) {
      if (!adminOrNull(tok)) return [403, { ok: false, msg: '需要管理员权限' }];
      var pp = mem.posts.filter(function (x) { return x.id === m[1]; })[0];
      if (!pp) return [404, { ok: false, msg: '帖子不存在' }];
      if (method === 'DELETE') {
        mem.posts = mem.posts.filter(function (x) { return x.id !== m[1]; });
      } else {
        pp.status = body.status === 'removed' ? 'removed' : 'published';
      }
      save();
      return [200, { ok: true }];
    }

    return [404, { ok: false, msg: '接口不存在（纯前端版未实现：' + path + '）' }];
  }

  function postPublic(p) {
    var liked = p.liked_by || [], shared = p.shared_by || [], faved = p.fav_by || [];
    return {
      id: p.id, ownerId: p.owner_id, ownerName: p.owner_name,
      title: p.title, content: p.content, images: p.images || [], status: p.status,
      likes: p.likes || liked.length, likedBy: liked,
      shares: shared.length, sharedBy: shared,
      favs: faved.length, favBy: faved,
      comments: p.comments || [], createdAt: p.created_at
    };
  }

  /* ---------- 接管 fetch ---------- */
  var realFetch = global.fetch ? global.fetch.bind(global) : null;
  global.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var path = url, search = '';
    var qi = url.indexOf('?');
    if (qi >= 0) { path = url.slice(0, qi); search = url.slice(qi + 1); }
    if (path.indexOf('/api/') !== 0) {             /* 非接口请求走原逻辑（静态资源等） */
      return realFetch ? realFetch(input, init) : Promise.reject(new Error('no fetch'));
    }
    var method = ((init && init.method) || 'GET').toUpperCase();
    var body = {};
    var tok = '';
    try {
      if (init && init.body) body = JSON.parse(init.body);
    } catch (e) { body = {}; }
    var ah = (init && init.headers && (init.headers.Authorization || init.headers.authorization)) || '';
    if (String(ah).indexOf('Bearer ') === 0) tok = String(ah).slice(7);

    var query = {};
    search.split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('=');
      var k = decodeURIComponent(i < 0 ? kv : kv.slice(0, i));
      query[k] = i < 0 ? '' : decodeURIComponent(kv.slice(i + 1));
    });

    return ready.then(function () {
      var out = handle(method, path, query, body, tok);
      return out && out.then ? out : out;
    }).then(function (res) {
      var status = res[0], payload = res[1];
      return {
        status: status, ok: status >= 200 && status < 300,
        json: function () { return Promise.resolve(payload); },
        text: function () { return Promise.resolve(JSON.stringify(payload)); }
      };
    });
  };

  /* 供设置页显示「数据仅存于本浏览器」等提示 */
  global.LocalMode = {
    on: true,
    exportAll: function () {
      return {
        users: mem.users, posts: mem.posts, data: mem.data, exportedAt: nowISO()
      };
    },
    stats: function () {
      return { users: mem.users.length, posts: mem.posts.length, keys: Object.keys(mem.data).length };
    }
  };
})(window);
