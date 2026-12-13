/* 数据层：服务端驱动 + 本地内存缓存（同步读 facade）
   登录用户：数据在服务器，登录后拉取到内存缓存 DB，写操作改缓存后异步 PUT 回服务器；
   游客：只读内置示例（SeedData.build()），不可写。
   分享帖（世界）：全局存在于服务器（Store.posts），与账号数据分离，便于管理端审核。 */
(function (global) {
  'use strict';

  var S = {};
  var DB = null;                 /* 当前账号的内存缓存 */
  var CUR = '';
  var FALLBACK = null;            /* 未登录只读示例 */
  var POSTS = [];                 /* 全局分享帖缓存（后端） */
  var POST_TOTAL = 0;
  var DEMO_POSTS = null;          /* 内置示例帖（只读，不进后端） */
  var COLLAB = null;              /* 协作会话：{token, permission, ownerName, profileId} */

  /* ---------- 常量字典 ---------- */
  S.SUBJECT_TYPES = [
    { id: 'person', name: '个人' }, { id: 'team', name: '团队' },
    { id: 'org', name: '单位/组织' }, { id: 'project', name: '项目' }
  ];
  S.DEED_STATUS = [
    { id: 'draft', name: '草稿', cls: 'muted' }, { id: 'pending', name: '待审核', cls: 'warn' },
    { id: 'approved', name: '已通过', cls: 'success' }, { id: 'rejected', name: '已退回', cls: 'danger' },
    { id: 'archived', name: '已归档', cls: 'muted' }
  ];
  S.SECRET_LEVELS = [
    { id: 'public', name: '公开', cls: 'success' }, { id: 'internal', name: '内部', cls: 'primary' },
    { id: 'confidential', name: '秘密', cls: 'danger' }
  ];
  S.ASSET_TYPES = [
    { id: 'image', name: '图片' }, { id: 'video', name: '视频' },
    { id: 'doc', name: '文件/证明' }, { id: 'link', name: '报道链接' }, { id: 'audio', name: '录音' }
  ];
  S.SOURCE_TYPES = ['本人报送', '组织推荐', '媒体公开报道', '档案/史料', '现场采集', '上级移交', '群众推荐'];
  S.ROLES = [
    { id: 'admin', name: '管理员', desc: '全部权限：用户管理、内容审核、数据导出' },
    { id: 'owner', name: '账号所有者', desc: '管理自己的全部记录' },
    { id: 'viewer', name: '游客', desc: '仅浏览示例' }
  ];
  S.CATEGORY_DIMS = [{ id: 'theme', name: '人生主题' }];

  /* ---------- 游客本地草稿：游客也可编辑示例，改动存在浏览器本地，刷新不丢 ---------- */
  var GUEST_KEY = 'fs_guest_data';
  function loadGuestDraft() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(GUEST_KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      return d && typeof d === 'object' ? d : null;
    } catch (e) { return null; }
  }
  function saveGuestDraft(db) {
    try { global.localStorage && global.localStorage.setItem(GUEST_KEY, JSON.stringify(db)); } catch (e) { }
  }

  /* ---------- 本地缓存 ---------- */
  function normalize(db) {
    if (!db) db = {};
    if (!Array.isArray(db.subjects)) db.subjects = [];
    if (!Array.isArray(db.deeds)) db.deeds = [];
    if (!Array.isArray(db.categories) || !db.categories.length) db.categories = (global.SeedData.build().categories);
    if (!Array.isArray(db.tags)) db.tags = [];
    if (!Array.isArray(db.topics)) db.topics = [];
    if (!Array.isArray(db.assets)) db.assets = [];
    if (!Array.isArray(db.posts)) db.posts = [];
    if (!Array.isArray(db.logs)) db.logs = [];
    if (!Array.isArray(db.relations)) db.relations = [];   /* 人物之间手动标注的关系 */
    if (!db.meta) db.meta = { appName: '浮生记' };

    /* ---- 身份（一个身份 = 一套独立的主题体系，对应一段任职 / 一个单位 / 一种角色） ---- */
    if (!Array.isArray(db.profiles) || !db.profiles.length) {
      db.profiles = [{ id: 'pf_default', name: '默认身份', org: '', note: '', sort: 1 }];
    }
    db.profiles.forEach(function (p, i) {
      if (!p.id) p.id = 'pf_' + i;
      if (p.sort == null) p.sort = i + 1;
      if (p.name == null) p.name = '身份 ' + (i + 1);
    });
    var defPid = db.profiles[0].id;
    var catById = {};
    db.categories.forEach(function (c) {
      catById[c.id] = c;
      if (!c.profileId) c.profileId = defPid;   /* 老数据：主题归到第一个身份 */
    });
    db.deeds.forEach(function (d) {
      if (!d.profileId) {
        var c = catById[d.categoryId];
        d.profileId = (c && c.profileId) || defPid;
      }
    });
    if (!db.meta.profileId || !db.profiles.some(function (p) { return p.id === db.meta.profileId; })) {
      db.meta.profileId = defPid;
    }
    return db;
  }
  function fallback() {
    if (!FALLBACK) FALLBACK = normalize(loadGuestDraft() || global.SeedData.build());
    return FALLBACK;
  }

  /* 同步读 facade：登录/游客都先确保内存里有数据 */
  S.load = function () {
    var uid = S.currentUserId();
    if (uid && DB && CUR === uid) return DB;
    if (!uid) return fallback();
    if (DB && CUR === uid) return DB;
    return fallback();
  };
  S.db = function () { return DB || S.load(); };
  S.currentUserId = function () {
    return (global.Auth && global.Auth.currentUserId) ? global.Auth.currentUserId() : '';
  };

  /* ---------- 身份：一个身份一套主题 ---------- */
  S.profiles = function () { return (S.load().profiles || []).slice(); };
  S.currentProfile = function () {
    var db = S.load();
    var pid = db.meta && db.meta.profileId;
    return U.pick(db.profiles, function (p) { return p.id === pid; }) || db.profiles[0];
  };
  S.currentProfileId = function () { return S.currentProfile().id; };
  S.setProfile = function (id) {
    var db = S.load();
    if (!U.pick(db.profiles, function (p) { return p.id === id; })) return false;
    db.meta.profileId = id;
    S.persist();
    return true;
  };
  S.addProfile = function (p) {
    var db = S.load();
    var item = {
      id: U.uid('pf'), name: U.trim(p.name) || '新身份',
      org: U.trim(p.org || ''), note: U.trim(p.note || ''),
      sort: (db.profiles.length || 0) + 1
    };
    db.profiles.push(item);
    db.meta.profileId = item.id;
    S.persist();
    return item;
  };
  S.updateProfile = function (id, patch) {
    var db = S.load();
    var p = U.pick(db.profiles, function (x) { return x.id === id; });
    if (!p) return null;
    ['name', 'org', 'note'].forEach(function (k) {
      if (patch[k] != null) p[k] = U.trim(patch[k]);
    });
    S.persist();
    return p;
  };
  /* 按给定 id 顺序重排身份；排第一的即为默认身份（下次进入默认选中它） */
  S.reorderProfiles = function (ids) {
    var db = S.load();
    var map = {};
    db.profiles.forEach(function (p) { map[p.id] = p; });
    var next = [];
    (ids || []).forEach(function (id) { if (map[id]) { next.push(map[id]); delete map[id]; } });
    Object.keys(map).forEach(function (id) { next.push(map[id]); });
    next.forEach(function (p, i) { p.sort = i + 1; });
    db.profiles = next;
    if (next.length) {
      db.meta = db.meta || {};
      db.meta.profileId = next[0].id;   /* 第一个即为默认身份 */
    }
    S.persist();
    return next;
  };
  S.removeProfile = function (id) {
    var db = S.load();
    if (db.profiles.length <= 1) return { ok: false, msg: '至少要保留一个身份' };
    var n = db.categories.filter(function (c) { return c.profileId === id; }).length;
    var m = db.deeds.filter(function (d) { return d.profileId === id; }).length;
    if (n || m) return { ok: false, msg: '这个身份下还有 ' + n + ' 个主题、' + m + ' 件事，先清空再删除' };
    db.profiles = db.profiles.filter(function (p) { return p.id !== id; });
    if (db.meta.profileId === id) db.meta.profileId = db.profiles[0].id;
    S.persist();
    return { ok: true };
  };

  /* 当前身份下的数据视图：把 deeds / categories 换成该身份的子集，
     其它字段（subjects / assets / profiles）保持全量，页面代码几乎不用改。 */
  S.view = function () {
    var db = S.load();
    var pid = S.currentProfileId();
    var v = {};
    Object.keys(db).forEach(function (k) { v[k] = db[k]; });
    v.deeds = db.deeds.filter(function (d) { return (d.profileId || pid) === pid; });
    v.categories = db.categories.filter(function (c) { return (c.profileId || pid) === pid; });
    return v;
  };
  S.persistProfile = function () { S.persist(); };

  /* 人物关系（手动标注，与自动共现一起画进关系网） */
  S.addRelation = function (r) {
    var db = S.load();
    if (!Array.isArray(db.relations)) db.relations = [];
    var item = {
      id: U.uid('rel'), from: r.from, to: r.to,
      label: U.trim(r.label || '') || '关系', note: U.trim(r.note || '')
    };
    db.relations.push(item);
    S.persist();
    return item;
  };
  S.removeRelation = function (id) {
    var db = S.load();
    db.relations = (db.relations || []).filter(function (r) { return r.id !== id; });
    S.persist();
  };

  /* 登录后从服务器拉取我的数据到缓存 */
  S.fetchData = function () {
    if (global.Auth.isGuest()) { DB = normalize(loadGuestDraft() || global.SeedData.build()); CUR = 'guest'; return Promise.resolve(DB); }
    if (!global.Auth.isLoggedIn()) { DB = fallback(); CUR = ''; return Promise.resolve(DB); }
    return global.Auth.api('GET', '/api/data', null, true).then(function (res) {
      if (res.status === 200 && res.body.ok) { DB = normalize(res.body.db); }
      else { DB = normalize(global.SeedData.blank(global.Auth.current().name)); }
      CUR = S.currentUserId();
      return DB;
    }).catch(function () { DB = normalize(global.SeedData.blank(global.Auth.current().name)); CUR = S.currentUserId(); return DB; });
  };

  /* 注册 / 初始化时：用本地构造的初始数据覆盖并保存到服务器 */
  S.setLocal = function (db) {
    DB = normalize(db); CUR = S.currentUserId();
    S.persist();
    return DB;
  };

  /* 写操作后异步保存（不阻塞界面；失败仅提示） */
  S.persist = function () {
    if (!global.Auth.isLoggedIn()) {                /* 游客：改动存浏览器本地，刷新仍在 */
      if (global.Auth.isGuest() && DB) saveGuestDraft(DB);
      return;
    }
    var snapshot = DB;
    /* 协作模式：把共享身份的数据合并回主人文档（仅 edit 权限可写，服务端校验） */
    if (COLLAB) {
      if (COLLAB.permission !== 'edit') { U.toast('你是只读权限，不能修改', 'warn'); return; }
      var prof = U.pick(snapshot.profiles, function (p) { return p.id === COLLAB.profileId; }) || null;
      var cats = (snapshot.categories || []).filter(function (c) { return c.profileId === COLLAB.profileId; });
      var deeds = (snapshot.deeds || []).filter(function (d) { return d.profileId === COLLAB.profileId; });
      global.Auth.api('POST', '/api/share/data', {
        token: COLLAB.token, profile: prof, categories: cats, deeds: deeds, action: '协作修改'
      }, true).then(function (res) {
        if (!res.body.ok) U.toast(res.body.msg || '协作保存失败', 'err');
      }).catch(function () { U.toast('网络异常，协作改动未保存', 'err'); });
      return;
    }
    global.Auth.api('PUT', '/api/data', { db: snapshot }, true).then(function (res) {
      if (!res.body.ok) U.toast('保存失败，请重试', 'err');
    }).catch(function () { U.toast('网络异常，未保存到服务器', 'err'); });
  };
  S.save = function () { S.persist(); };

  /* ---------- 文件上传（任意格式） ---------- */
  /* 本地文件 → base64 → POST /api/upload；返回 {ok, file:{id,name,url,size,mime}} */
  S.UPLOAD_MAX = 30 * 1024 * 1024;
  S.uploadFile = function (file, onState) {
    if (!global.Auth.isLoggedIn()) return Promise.resolve({ ok: false, msg: '游客不能上传，请先登录' });
    if (!file) return Promise.resolve({ ok: false, msg: '没有选择文件' });
    if (file.size > S.UPLOAD_MAX) {
      return Promise.resolve({ ok: false, msg: '「' + file.name + '」超过 ' + (S.UPLOAD_MAX / 1048576) + 'MB' });
    }
    if (onState) onState('reading');
    return new Promise(function (resolve) {
      var fr = new FileReader();
      fr.onerror = function () { resolve({ ok: false, msg: '读取本地文件失败' }); };
      fr.onload = function () {
        var s = String(fr.result || '');
        var base = s.indexOf(',') >= 0 ? s.slice(s.indexOf(',') + 1) : s;
        if (onState) onState('uploading');
        global.Auth.api('POST', '/api/upload', {
          name: file.name, mime: file.type || '', data: base
        }, true).then(function (res) {
          if (res.body && res.body.ok) resolve({ ok: true, file: res.body.file });
          else resolve({ ok: false, msg: (res.body && res.body.msg) || ('上传失败（' + res.status + '）') });
        }).catch(function () { resolve({ ok: false, msg: '网络异常，上传失败' }); });
      };
      fr.readAsDataURL(file);
    });
  };

  /* 上传结果 → 本地材料记录（assets），保存事迹时再建立关联 */
  S.assetFromUpload = function (f) {
    var m = String(f.mime || '').toLowerCase();
    var n = String(f.name || '').toLowerCase();
    var type = 'doc';
    if (/^image\//.test(m) || /\.(png|jpe?g|gif|webp|bmp|svg|heic|avif)$/.test(n)) type = 'image';
    else if (/^video\//.test(m) || /\.(mp4|mov|avi|mkv|webm|m4v|wmv|flv)$/.test(n)) type = 'video';
    else if (/^audio\//.test(m) || /\.(mp3|wav|m4a|aac|ogg|flac|amr)$/.test(n)) type = 'audio';
    return {
      id: U.uid('ast'), name: f.name, type: type, url: f.url, note: '',
      deedIds: [], size: f.size, mime: f.mime, uploadId: f.id
    };
  };

  S.fmtSize = function (n) {
    n = Number(n) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1048576) return Math.round(n / 1024) + ' KB';
    if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
    return (n / 1073741824).toFixed(2) + ' GB';
  };

  /* 切换账号：登录流程会重新 fetch，这里只清缓存 */
  S.switchTo = function () { DB = null; CUR = ''; };
  S.reset = function () {
    DB = normalize(global.SeedData.build());
    DB.meta = DB.meta || {}; DB.meta.demo = true;
    S.persist(); return DB;
  };

  /* ---------- 权限 ---------- */
  S.currentUser = function () {
    var u = global.Auth && global.Auth.current ? global.Auth.current() : null;
    return u || { id: 'guest', name: '游客', role: 'viewer', dept: '', authType: 'guest', avatar: '📖' };
  };
  S.setRole = function () { };
  S.isStaff = function () { return !!(global.Auth && global.Auth.isLoggedIn()); };
  S.can = function (perm) {
    if (!global.Auth.isLoggedIn()) return perm === 'view';
    return true;
  };
  S.canEditDeed = function () { return S.isStaff(); };

  /* ---------- 日志 ---------- */
  S.log = function (action, target, detail) {
    var db = S.db();
    db.logs.unshift({
      id: U.uid('log'), at: U.now(), user: S.currentUser().name,
      action: action, target: target || '', detail: detail || ''
    });
    if (db.logs.length > 500) db.logs.length = 500;
  };

  /* ---------- 基础查询 ---------- */
  S.byId = function (col, id) { return U.pick(S.db()[col], function (x) { return x.id === id; }) || null; };
  S.subject = function (id) { return S.byId('subjects', id); };
  S.deed = function (id) { return S.byId('deeds', id); };
  S.category = function (id) { return S.byId('categories', id); };
  S.topic = function (id) { return S.byId('topics', id); };
  S.post = function (id) { return U.pick(POSTS, function (x) { return x.id === id; }) || null; };

  S.subjectName = function (id) { var s = S.subject(id); return s ? s.name : '（已删除主体）'; };
  S.categoryName = function (id) { var c = S.category(id); if (!c) return '未分类'; var p = c.parentId ? S.category(c.parentId) : null; return (p ? p.name + ' / ' : '') + c.name; };
  S.statusMeta = function (id) { return U.pick(S.DEED_STATUS, function (x) { return x.id === id; }) || S.DEED_STATUS[0]; };
  S.secretMeta = function (id) { return U.pick(S.SECRET_LEVELS, function (x) { return x.id === id; }) || S.SECRET_LEVELS[0]; };
  S.typeName = function (col, id) { var dict = { subjects: S.SUBJECT_TYPES, deeds: null, assets: S.ASSET_TYPES }; var arr = dict[col] || []; var it = U.pick(arr, function (x) { return x.id === id; }); return it ? it.name : id; };

  S.catTree = function (dim) {
    var all = S.db().categories.filter(function (c) { return !dim || c.dim === dim; });
    var roots = all.filter(function (c) { return !c.parentId; }).sort(function (a, b) { return a.sort - b.sort; });
    return roots.map(function (r) {
      return { node: r, children: all.filter(function (c) { return c.parentId === r.id; }).sort(function (a, b) { return a.sort - b.sort; }) };
    });
  };
  S.catPath = function (id) {
    var c = S.category(id); if (!c) return ['未分类'];
    var path = [c.name]; var p = c.parentId;
    while (p) { var pc = S.category(p); if (!pc) break; path.unshift(pc.name); p = pc.parentId; }
    return path;
  };
  S.deedCountByCategory = function (catId) { return S.db().deeds.filter(function (d) { return d.categoryId === catId; }).length; };
  S.deedsOfTopic = function (topic) {
    var db = S.db();
    var ids = topic.deedIds || [];
    var list = ids.map(function (id) { return S.deed(id); }).filter(Boolean);
    if (topic.order && topic.order.length) {
      list.sort(function (a, b) {
        var ia = topic.order.indexOf(a.id), ib = topic.order.indexOf(b.id);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      });
    }
    return list;
  };
  S.deedsOfSubject = function (subId) { return S.db().deeds.filter(function (d) { return (d.subjectIds || []).indexOf(subId) >= 0; }); };
  S.assetsOfDeed = function (deedId) { return S.db().assets.filter(function (a) { return (a.deedIds || []).indexOf(deedId) >= 0; }); };

  /* ---------- 写入 ---------- */
  function insert(col, obj) {
    var db = S.db();
    obj.id = obj.id || U.uid(col.slice(0, 3));
    obj.createdAt = obj.createdAt || U.now();
    obj.updatedAt = obj.updatedAt || U.now();
    db[col].unshift(obj);
    S.persist();
    return obj;
  }
  S.insert = insert;
  S.update = function (col, id, patch, logAction) {
    var db = S.db();
    var it = S.byId(col, id);
    if (!it) return null;
    Object.keys(patch).forEach(function (k) { it[k] = patch[k]; });
    it.updatedAt = U.now();
    S.persist();
    if (logAction) S.log(logAction.action, logAction.target, logAction.detail);
    return it;
  };
  /* ==================== 回收站 ====================
     一次删除 = 一个回收站项：保存被删对象完整快照 + 被改动对象的字段前值。
     还原 = 放回对象并重放字段；彻底删除 = 只丢掉这个快照。 */
  var TRASH_META = {
    deeds: { label: '事迹', icon: '📜' }, categories: { label: '主题', icon: '📚' },
    subjects: { label: '人物', icon: '👤' }, topics: { label: '故事集', icon: '📖' },
    assets: { label: '材料', icon: '📎' }
  };
  function cloneObj(o) { return JSON.parse(JSON.stringify(o)); }
  function objName(o) { return (o && (o.name || o.title || o.label)) || '未命名'; }
  function refBefore(db, col, id, fields) {
    var o = U.pick(db[col], function (x) { return x.id === id; });
    if (!o) return null;
    var before = {};
    fields.forEach(function (f) { before[f] = cloneObj(o[f]); });
    return { col: col, id: id, before: before };
  }
  function addRef(refs, r) {
    if (!r) return;
    if (U.pick(refs, function (x) { return x.col === r.col && x.id === r.id; })) return;
    refs.push(r);
  }
  S.trashPush = function (kind, label, detail, items, refs) {
    var db = S.db();
    if (!Array.isArray(db.trash)) db.trash = [];
    db.trash.unshift({
      id: U.uid('tr'), kind: kind, label: label, detail: detail || '',
      at: U.now(), by: (S.currentUser() || {}).name || '我',
      items: items || [], refs: refs || []
    });
    if (db.trash.length > 100) db.trash.length = 100;   /* 只留最近 100 项，避免无限膨胀 */
  };
  S.trashList = function () { return (S.db().trash || []).slice(); };
  S.restoreTrash = function (tid) {
    var db = S.db();
    var t = U.pick(db.trash || [], function (x) { return x.id === tid; });
    if (!t) return false;
    (t.items || []).forEach(function (it) {
      if (!Array.isArray(db[it.col])) db[it.col] = [];
      if (!U.pick(db[it.col], function (x) { return x.id === it.data.id; })) db[it.col].push(cloneObj(it.data));
    });
    (t.refs || []).forEach(function (r) {
      var o = U.pick(db[r.col], function (x) { return x.id === r.id; });
      if (o && r.before) Object.keys(r.before).forEach(function (f) { o[f] = cloneObj(r.before[f]); });
    });
    db.trash = (db.trash || []).filter(function (x) { return x.id !== tid; });
    S.persist();
    S.log('回收站还原', t.label, '从回收站还原');
    return true;
  };
  S.purgeTrash = function (tid) {
    var db = S.db();
    db.trash = (db.trash || []).filter(function (x) { return x.id !== tid; });
    S.persist(); return true;
  };
  S.emptyTrash = function () {
    var db = S.db();
    var n = (db.trash || []).length;
    db.trash = []; S.persist(); return n;
  };

  S.remove = function (col, id, skipTrash) {
    var db = S.db();
    var i = db[col].findIndex(function (x) { return x.id === id; });
    if (i >= 0) {
      if (!skipTrash) {
        var o = db[col][i], meta = TRASH_META[col] || { label: col, icon: '📦' };
        S.trashPush(col, meta.icon + ' ' + objName(o), '删除了一个' + meta.label,
          [{ col: col, data: cloneObj(o) }], []);
      }
      db[col].splice(i, 1); S.persist(); return true;
    }
    return false;
  };
  S.removeDeed = function (id) {
    var db = S.db();
    var d = U.pick(db.deeds, function (x) { return x.id === id; });
    if (!d) return false;
    var refs = [];
    db.topics.forEach(function (t) {
      if (((t.deedIds || []).indexOf(id) >= 0) || ((t.order || []).indexOf(id) >= 0)) addRef(refs, refBefore(db, 'topics', t.id, ['deedIds', 'order']));
    });
    db.assets.forEach(function (a) {
      if ((a.deedIds || []).indexOf(id) >= 0) addRef(refs, refBefore(db, 'assets', a.id, ['deedIds']));
    });
    db.topics.forEach(function (t) { t.deedIds = (t.deedIds || []).filter(function (x) { return x !== id; }); t.order = (t.order || []).filter(function (x) { return x !== id; }); });
    db.assets.forEach(function (a) { a.deedIds = (a.deedIds || []).filter(function (x) { return x !== id; }); });
    S.trashPush('deeds', '📜 ' + d.title, '一份事迹', [{ col: 'deeds', data: cloneObj(d) }], refs);
    return S.remove('deeds', id, true);
  };
  S.removeSubject = function (id) {
    var db = S.db();
    var s = U.pick(db.subjects, function (x) { return x.id === id; });
    if (!s) return false;
    var refs = [];
    db.deeds.forEach(function (d) {
      if ((d.subjectIds || []).indexOf(id) >= 0) addRef(refs, refBefore(db, 'deeds', d.id, ['subjectIds']));
    });
    db.deeds.forEach(function (d) { d.subjectIds = (d.subjectIds || []).filter(function (x) { return x !== id; }); });
    S.trashPush('subjects', '👤 ' + s.name, '一位人物', [{ col: 'subjects', data: cloneObj(s) }], refs);
    return S.remove('subjects', id, true);
  };
  S.removeCategory = function (id, alsoDeleteDeeds) {
    var db = S.db();
    var c = U.pick(db.categories, function (x) { return x.id === id; });
    if (!c) return;
    var items = [{ col: 'categories', data: cloneObj(c) }];
    var refs = [];
    var doomed = db.deeds.filter(function (d) { return d.categoryId === id; });
    if (alsoDeleteDeeds) {
      doomed.forEach(function (d) {
        items.push({ col: 'deeds', data: cloneObj(d) });
        db.topics.forEach(function (t) {
          if (((t.deedIds || []).indexOf(d.id) >= 0) || ((t.order || []).indexOf(d.id) >= 0)) addRef(refs, refBefore(db, 'topics', t.id, ['deedIds', 'order']));
        });
        db.assets.forEach(function (a) {
          if ((a.deedIds || []).indexOf(d.id) >= 0) addRef(refs, refBefore(db, 'assets', a.id, ['deedIds']));
        });
      });
      doomed.forEach(function (d) {
        db.topics.forEach(function (t) { t.deedIds = (t.deedIds || []).filter(function (x) { return x !== d.id; }); t.order = (t.order || []).filter(function (x) { return x !== d.id; }); });
        db.assets.forEach(function (a) { a.deedIds = (a.deedIds || []).filter(function (x) { return x !== d.id; }); });
      });
      db.deeds = db.deeds.filter(function (d) { return doomed.indexOf(d) < 0; });
    } else {
      db.deeds.forEach(function (d) {
        if (d.categoryId === id) { addRef(refs, refBefore(db, 'deeds', d.id, ['categoryId'])); d.categoryId = ''; }
      });
    }
    db.categories.filter(function (x) { return x.parentId === id; }).forEach(function (sub) { items.push({ col: 'categories', data: cloneObj(sub) }); });
    db.categories = db.categories.filter(function (x) { return x.id !== id && x.parentId !== id; });
    S.trashPush('categories', '📚 ' + c.name,
      alsoDeleteDeeds ? ('主题及其中 ' + doomed.length + ' 件事') : '主题（事项已保留为未归类）', items, refs);
    S.persist();
  };
  S.snapshot = function (deedId, note) {
    var d = S.deed(deedId); if (!d) return null;
    var snap = JSON.parse(JSON.stringify(d)); delete snap.versions;
    d.versions = d.versions || [];
    d.versions.unshift({ id: U.uid('ver'), at: U.now(), by: S.currentUser().name, note: note || '编辑保存', data: snap });
    if (d.versions.length > 20) d.versions.length = 20;
    S.persist();
    return d.versions[0];
  };
  S.rollback = function (deedId, versionId) {
    var d = S.deed(deedId); if (!d) return false;
    var v = U.pick(d.versions || [], function (x) { return x.id === versionId; });
    if (!v) return false;
    S.snapshot(deedId, '回滚前自动留档');
    var data = JSON.parse(JSON.stringify(v.data)); delete data.versions;
    Object.keys(data).forEach(function (k) { d[k] = data[k]; });
    d.updatedAt = U.now();
    S.persist();
    S.log('版本回滚', d.title, '回滚到 ' + U.fmtDateTime(v.at) + ' 的版本');
    return true;
  };

  /* ---------- 去重与合并 ---------- */
  S.duplicatePairs = function () {
    var db = S.db(), out = [], seen = {};
    for (var i = 0; i < db.deeds.length; i++) {
      for (var j = i + 1; j < db.deeds.length; j++) {
        var a = db.deeds[i], b = db.deeds[j];
        if (a.status === 'archived' || b.status === 'archived') continue;
        var key = a.id + '|' + b.id;
        if (seen[key]) continue;
        var sim = U.similarity(a.title, b.title);
        var sameSubject = (a.subjectIds || []).some(function (x) { return (b.subjectIds || []).indexOf(x) >= 0; });
        var sameDate = String(a.occurredAt).slice(0, 10) === String(b.occurredAt).slice(0, 10);
        var score = sim, reason = [];
        if (sim > 0.45) reason.push('标题高度相似');
        if (sameSubject && sameDate) { score += 0.25; reason.push('同一主体同一天'); }
        if (sameSubject && U.similarity(a.content, b.content) > 0.5) { score += 0.2; reason.push('正文相近'); }
        if (score >= 0.45 && reason.length) { seen[key] = 1; out.push({ a: a, b: b, score: Math.min(score, 0.99), reason: reason.join('；') }); }
      }
    }
    out.sort(function (x, y) { return y.score - x.score; });
    return out;
  };
  S.mergeDeeds = function (keepId, mergeIds, opt) {
    opt = opt || {}; var main = S.deed(keepId); if (!main) return 0;
    var n = 0;
    mergeIds.forEach(function (id) {
      if (id === keepId) return; var d = S.deed(id); if (!d) return;
      main.subjectIds = U.uniq((main.subjectIds || []).concat(d.subjectIds || []));
      main.attachmentIds = U.uniq((main.attachmentIds || []).concat(d.attachmentIds || []));
      main.keywords = U.uniq((main.keywords || []).concat(d.keywords || []));
      if (opt.appendContent !== false) {
        main.content = (main.content ? main.content + '\n' : '') + '（合并自：' + d.title + '，' + U.fmtDate(d.occurredAt) + '）' + (d.content || '');
        if (d.result) main.result = (main.result ? main.result + '\n' : '') + '（合并补充）' + d.result;
      }
      if (!main.categoryId && d.categoryId) main.categoryId = d.categoryId;
      S.db().topics.forEach(function (t) {
        if ((t.deedIds || []).indexOf(d.id) >= 0) { t.deedIds = U.uniq(t.deedIds.map(function (x) { return x === d.id ? keepId : x; })); t.order = U.uniq(t.order || []).map(function (x) { return x === d.id ? keepId : x; }); }
      });
      S.db().assets.forEach(function (a) { if ((a.deedIds || []).indexOf(d.id) >= 0) a.deedIds = U.uniq(a.deedIds.map(function (x) { return x === d.id ? keepId : x; })); });
      d.status = 'archived'; d.mergedInto = keepId; d.updatedAt = U.now();
      d.auditTrail = d.auditTrail || [];
      d.auditTrail.unshift({ id: U.uid('adt'), at: U.now(), by: S.currentUser().name, action: 'merge', from: d.status, to: 'archived', opinion: '已合并至「' + main.title + '」，原卡片归档留痕' });
      n++;
    });
    main.updatedAt = U.now();
    S.persist();
    S.log('合并事迹', main.title, n + ' 条重复卡片已归档');
    return n;
  };

  /* ---------- 审核（个人版保留语义，账号所有者即可操作自己数据） ---------- */
  S.audit = function (deedId, action, opinion) {
    var d = S.deed(deedId); if (!d) return;
    var from = d.status;
    var to = action === 'approve' ? 'approved' : (action === 'reject' ? 'rejected' : 'archived');
    d.status = to; d.updatedAt = U.now();
    d.auditTrail = d.auditTrail || [];
    d.auditTrail.unshift({ id: U.uid('adt'), at: U.now(), by: S.currentUser().name, action: action, from: from, to: to, opinion: opinion || '' });
    S.persist();
    S.log('审核：' + S.statusMeta(to).name, d.title, opinion || '');
  };

  /* ---------- 统计 ---------- */
  S.stats = function () {
    var db = S.db();
    var st = { subject: db.subjects.length, deed: db.deeds.length, pending: 0, approved: 0, rejected: 0, draft: 0, archived: 0, topic: db.topics.length, asset: db.assets.length, withAsset: 0 };
    db.deeds.forEach(function (d) { if (st[d.status] !== undefined) st[d.status]++; if ((d.attachmentIds || []).length) st.withAsset++; });
    st.assetLinked = db.assets.filter(function (a) { return (a.deedIds || []).length; }).length;
    return st;
  };

  /* ---------- 导入导出（仅我的数据） ---------- */
  S.exportJSON = function () {
    var db = S.db();
    return JSON.stringify({ version: 1, exportedAt: U.now(), subjects: db.subjects, deeds: db.deeds, categories: db.categories, tags: db.tags, topics: db.topics, assets: db.assets }, null, 2);
  };
  S.importJSON = function (txt, mode) {
    var data = JSON.parse(txt); var db = S.db(); var n = 0;
    ['subjects', 'deeds', 'categories', 'tags', 'topics', 'assets'].forEach(function (col) {
      if (!Array.isArray(data[col])) return;
      if (mode === 'replace') db[col] = data[col];
      else { var existing = {}; db[col].forEach(function (x) { existing[x.id] = 1; }); data[col].forEach(function (x) { if (!existing[x.id]) { db[col].push(x); n++; } }); }
    });
    S.persist();
    return mode === 'replace' ? '覆盖' : ('新增 ' + n + ' 条');
  };

  /* ==================== 全局分享帖（世界） ==================== */
  /* 后端真实帖缓存 */
  S.posts = function () { return POSTS; };
  S.postTotal = function () { return POST_TOTAL; };
  S.postLikedByMe = function (p) {
    var id = S.currentUserId();
    return !!(p.likedBy && id && p.likedBy.indexOf(id) >= 0);
  };
  S.postIsMine = function (p) { return p.ownerId === S.currentUserId(); };

  /* 拉取分享帖（分页）；mine=true 仅我的 */
  S.fetchPosts = function (opt) {
    opt = opt || {};
    var page = opt.page || 1;
    var q = '?page=' + page + (opt.mine ? '&owner=me' : '') + (opt.status ? '&status=' + opt.status : '');
    return global.Auth.api('GET', '/api/posts' + q, null, global.Auth.isLoggedIn()).then(function (res) {
      if (res.status === 200 && res.body.ok) { POSTS = res.body.posts; POST_TOTAL = res.body.total; }
      else { POSTS = []; POST_TOTAL = 0; }
      return { posts: POSTS, total: POST_TOTAL };
    }).catch(function () { POSTS = []; POST_TOTAL = 0; return { posts: [], total: 0 }; });
  };
  /* 内置示例帖：只读，不进后端、不被审核（产品演示内容） */
  S.demoPosts = function () {
    if (!DEMO_POSTS) {
      DEMO_POSTS = (global.SeedData.build().posts || []).map(function (p) {
        return {
          id: 'demo_' + p.id, ownerId: '', ownerName: p.authorName || '周明远',
          title: p.title, content: p.content, images: [], status: 'published',
          likes: p.likes || 0, likedBy: [], comments: (p.comments || []).map(function (c) {
            return { id: c.id || U.uid('cm'), name: c.by || '访客', content: c.text || '', at: c.at || U.now() };
          }), createdAt: p.createdAt, isDemo: true
        };
      });
    }
    return DEMO_POSTS;
  };

  /* 发布帖：登录用户才允许 */
  S.publishPost = function (post) {
    if (!global.Auth.isLoggedIn()) { U.toast('请先登录再发布', 'warn'); return Promise.resolve({ ok: false, msg: '未登录' }); }
    return global.Auth.api('POST', '/api/posts', post, true).then(function (res) {
      if (res.body.ok) { POSTS.unshift(res.body.post); POST_TOTAL += 1; }
      return res.body;
    });
  };
  S.deletePost = function (id) {
    return global.Auth.api('DELETE', '/api/posts/' + id, null, true).then(function (res) {
      if (res.body.ok) { POSTS = POSTS.filter(function (p) { return p.id !== id; }); POST_TOTAL = Math.max(0, POST_TOTAL - 1); }
      return res.body;
    });
  };
  S.likePost = function (id) {
    return global.Auth.api('POST', '/api/posts/' + id + '/like', {}, true).then(function (res) {
      if (res.body.ok) {
        var p = U.pick(POSTS, function (x) { return x.id === id; });
        if (p) { p.likes = res.body.likes; p.likedBy = p.likedBy || []; var me = S.currentUserId(); if (res.body.liked) { if (me && p.likedBy.indexOf(me) < 0) p.likedBy.push(me); } else { p.likedBy = p.likedBy.filter(function (x) { return x !== me; }); } }
      }
      return res.body;
    });
  };
  S.commentPost = function (id, content) {
    if (!global.Auth.isLoggedIn()) { U.toast('请先登录再评论', 'warn'); return Promise.resolve({ ok: false }); }
    return global.Auth.api('POST', '/api/posts/' + id + '/comment', { content: content }, true).then(function (res) {
      if (res.body.ok) { var p = U.pick(POSTS, function (x) { return x.id === id; }); if (p) p.comments = res.body.comments; }
      return res.body;
    });
  };
  /* 收藏 / 转发：与服务端互斥切换，返回 {favs|shares, faved|shared} */
  function toggleFlag(id, flag) {
    if (!global.Auth.isLoggedIn()) { U.toast('请先登录', 'warn'); return Promise.resolve({ ok: false }); }
    return global.Auth.api('POST', '/api/posts/' + id + '/' + flag, {}, true).then(function (res) {
      if (res.body.ok) {
        var p = U.pick(POSTS, function (x) { return x.id === id; });
        if (p) {
          var me = S.currentUserId();
          var arrName = flag === 'fav' ? 'favBy' : 'sharedBy';
          var cntName = flag === 'fav' ? 'favs' : 'shares';
          var on = flag === 'fav' ? res.body.faved : res.body.shared;
          p[cntName] = flag === 'fav' ? res.body.favs : res.body.shares;
          p[arrName] = p[arrName] || [];
          if (on) { if (me && p[arrName].indexOf(me) < 0) p[arrName].push(me); }
          else { p[arrName] = p[arrName].filter(function (x) { return x !== me; }); }
        }
      }
      return res.body;
    });
  }
  S.favPost = function (id) { return toggleFlag(id, 'fav'); };
  S.sharePost = function (id) { return toggleFlag(id, 'share'); };
  S.postFavedByMe = function (p) {
    var me = S.currentUserId();
    return !!(p && me && (p.favBy || []).indexOf(me) >= 0);
  };
  S.postSharedByMe = function (p) {
    var me = S.currentUserId();
    return !!(p && me && (p.sharedBy || []).indexOf(me) >= 0);
  };
  /* 管理端操作 */
  S.moderatePost = function (id, status) { return global.Auth.api('POST', '/api/admin/posts/' + id + '/moderate', { status: status }, true).then(function (r) { return r.body; }); };
  S.adminDeletePost = function (id) { return global.Auth.api('DELETE', '/api/admin/posts/' + id, null, true).then(function (r) { return r.body; }); };

  /* ---------- 协作 ---------- */
  S.collabInfo = function () { return COLLAB ? JSON.parse(JSON.stringify(COLLAB)) : null; };
  S.isCollab = function () { return !!COLLAB; };

  /* 进入协作：拉取共享身份数据，装进 Store 的 DB，之后页面原样复用；
     记住自己的 DB，退出时恢复。返回 Promise<{ok, permission, ownerName}> */
  var OWN_DB = null, OWN_CUR = '';
  S.enterCollab = function (token) {
    return global.Auth.api('GET', '/api/share/data?t=' + encodeURIComponent(token), null, true).then(function (res) {
      if (!res.body.ok) return { ok: false, msg: res.body.msg || '无法进入协作' };
      var d = res.body.data || {};
      /* 把共享数据拼成一个完整 db（其余集合留空），normalize 会补齐默认结构 */
      var db = {
        version: 3,
        profiles: d.profile ? [d.profile] : [],
        categories: d.categories || [],
        deeds: d.deeds || [],
        subjects: d.subjects || [],
        tags: [], topics: [], assets: [], posts: [], logs: [], relations: [], meta: {}
      };
      if (!OWN_DB) { OWN_DB = DB; OWN_CUR = CUR; }   /* 首次进入时保存自己的数据 */
      DB = normalize(db);
      DB.meta.profileId = DB.profiles[0] ? DB.profiles[0].id : '';
      CUR = S.currentUserId();
      COLLAB = {
        token: token, permission: d.permission || 'view', ownerName: d.ownerName || '',
        profileId: DB.meta.profileId, profileName: DB.profiles[0] ? DB.profiles[0].name : ''
      };
      return { ok: true, permission: COLLAB.permission, ownerName: COLLAB.ownerName, profileName: COLLAB.profileName };
    }).catch(function (e) { return { ok: false, msg: '网络错误：' + (e && e.message || '未知') }; });
  };

  /* 退出协作：恢复自己的数据（重新拉取，确保不把协作数据带回去） */
  S.exitCollab = function () {
    COLLAB = null;
    DB = null; CUR = OWN_CUR || S.currentUserId();
    OWN_DB = null; OWN_CUR = '';
    return S.fetchData();
  };

  /* 邀请管理 API */
  S.createShare = function (profileId, profileName, permission) {
    return global.Auth.api('POST', '/api/shares', {
      profileId: profileId, profileName: profileName, permission: permission
    }, true).then(function (r) { return r.body; });
  };
  S.listShares = function () {
    return global.Auth.api('GET', '/api/shares', null, true).then(function (r) { return r.body; });
  };
  S.lookupShare = function (token) {
    return global.Auth.api('GET', '/api/share/lookup?t=' + encodeURIComponent(token), null, true).then(function (r) { return r.body; });
  };
  S.applyShare = function (token) {
    return global.Auth.api('POST', '/api/share/apply', { token: token }, true).then(function (r) { return r.body; });
  };
  S.listApplications = function () {
    return global.Auth.api('GET', '/api/share/applications', null, true).then(function (r) { return r.body; });
  };
  S.decideShare = function (id, status) {
    return global.Auth.api('POST', '/api/share/decide', { id: id, status: status }, true).then(function (r) { return r.body; });
  };
  S.revokeShare = function (token) {
    return global.Auth.api('POST', '/api/share/revoke', { token: token }, true).then(function (r) { return r.body; });
  };
  /* 我能进入的协作：从申请列表里筛出已批准的（进入页用） */
  S.myApprovedShares = function () {
    return S.listApplications().then(function (r) {
      if (!r.ok) return [];
      var toks = {};
      (r.applications || []).forEach(function (a) { if (a.status === 'approved') toks[a.token] = 1; });
      return Object.keys(toks);
    });
  };

  /* ============ 协作群组：邀请建群后群内聊天 ============ */
  S.listGroups = function () {
    return global.Auth.api('GET', '/api/groups', null, true).then(function (r) { return r.body; });
  };
  S.groupDetail = function (token) {
    return global.Auth.api('GET', '/api/groups/detail?t=' + encodeURIComponent(token), null, true).then(function (r) { return r.body; });
  };
  S.groupMessages = function (token, after) {
    return global.Auth.api('GET', '/api/groups/messages?t=' + encodeURIComponent(token) + '&after=' + (after || 0), null, true).then(function (r) { return r.body; });
  };
  S.groupSend = function (token, content) {
    return global.Auth.api('POST', '/api/groups/message', { token: token, content: content }, true).then(function (r) { return r.body; });
  };

  global.Store = S;
})(window);
