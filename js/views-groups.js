/* 协作群组：邀请协作后自动建群，协作者在群内聊天 —— #/groups 列表、#/groups/<token> 聊天 */
(function (global) {
  'use strict';
  var Views = global.Views || (global.Views = {});
  var A = U.Actions;
  var UI = { groups: null, detail: null, messages: [], lastId: 0, timer: null, loading: false, curToken: '' };

  function esc(s) { return U.esc(s == null ? '' : s); }
  function meId() { var u = global.Auth.current && global.Auth.current(); return u ? u.id : ''; }
  function fmtTime(ts) {
    if (!ts) return '';
    var d = new Date(String(ts).replace(' ', 'T') + (/\d{2}:\d{2}:\d{2}Z?$/.test(ts) ? '' : 'Z'));
    if (isNaN(d.getTime())) return String(ts).slice(5, 16).replace('T', ' ');
    var diff = (new Date() - d) / 1000;
    if (diff < 60) return '刚刚';
    if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前';
    if (diff < 86400) return Math.floor(diff / 3600) + ' 小时前';
    if (diff < 604800) return Math.floor(diff / 86400) + ' 天前';
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  function stopPoll() { if (UI.timer) { clearInterval(UI.timer); UI.timer = null; } }

  /* 只重绘内容区，不触发 app.render（避免 mount 递归）。token 决定列表/聊天。 */
  function paint(token) {
    var view = U.$('#view');
    if (!view) return;
    var html = token ? chatHtml() : listHtml();
    view.innerHTML = html;
    if (token) bindChat();
  }

  /* ============ 群列表 HTML ============ */
  function listHtml() {
    var gs = UI.groups, body;
    if (!gs) {
      body = '<div class="card"><div class="empty">正在读取群组…</div></div>';
    } else if (!gs.length) {
      body = '<div class="card"><div class="empty">' +
        '<div style="font-size:34px">💬</div>' +
        '<div class="mt8">还没有协作群组</div>' +
        '<div class="muted small mt8">在身份栏点「邀请协作」生成邀请链接，对方加入后你们就在一个群里聊天了。</div>' +
        '<div class="btn-row mt14" style="justify-content:center">' +
        '<button class="btn btn-primary" data-act="grpGoInvite">去邀请协作</button></div>' +
        '</div></div>';
    } else {
      body = '<div class="grp-grid">' + gs.map(function (g) {
        return '<div class="grp-card" data-act="grpOpen" data-id="' + esc(g.token) + '">' +
          '<div class="grp-card-hd"><span class="grp-ico">💬</span>' +
          '<div class="grp-card-title"><b>' + esc(g.name || '协作群') + '</b>' +
          '<div class="muted small">' + esc(g.profile_name || '共享身份') + ' · 群主 ' + esc(g.owner_name || '我') + '</div></div></div>' +
          '<div class="grp-card-ft"><span class="muted small">建群于 ' + fmtTime(g.created_at) + '</span>' +
          '<span class="btn btn-sm btn-primary">进入群聊 ›</span></div>' +
          '</div>';
      }).join('') + '</div>';
    }
    return '<div class="groups-page">' +
      '<div class="card mb16 grp-intro"><div class="card-hd"><h3>我的协作群</h3>' +
      '<button class="btn btn-sm btn-ghost" data-act="grpRefresh">刷新</button></div>' +
      '<div class="card-bd"><div class="small muted">你和协作者在同一个群里沟通这条身份下的记录。群随协作邀请自动创建。</div></div></div>' +
      body + '</div>';
  }

  /* ============ 群聊 HTML ============ */
  function chatHtml() {
    var d = UI.detail;
    if (!d) return '<div class="card"><div class="empty">正在打开群聊…</div></div>';
    var g = d.group || {}, members = d.members || [], me = meId();
    var memberHtml = members.map(function (m) {
      return '<span class="grp-member" title="' + esc(m.user_name) + '（' + (m.permission === 'view' ? '仅查看' : '可编辑') + '）">' +
        U.avatarOf({ name: m.user_name || '成员' }, 'sm') +
        '<span class="grp-member-nm">' + esc(m.user_name || '成员') + '</span>' +
        (m.user_id === g.owner_id ? '<span class="grp-owner-tag">群主</span>' : '') + '</span>';
    }).join('');
    var msgHtml = UI.messages.length ? UI.messages.map(function (m) {
      var mine = m.sender_id === me;
      return '<div class="grp-msg' + (mine ? ' mine' : '') + '">' +
        (mine ? '' : U.avatarOf({ name: m.sender_name || '成员' }, 'sm')) +
        '<div class="grp-msg-body"><div class="grp-msg-meta">' + esc(m.sender_name || '成员') + ' · ' + fmtTime(m.created_at) + '</div>' +
        '<div class="grp-msg-bubble">' + esc(m.content).replace(/\n/g, '<br>') + '</div></div>' +
        (mine ? U.avatarOf({ name: m.sender_name || '我' }, 'sm') : '') + '</div>';
    }).join('') : '<div class="grp-msg-empty">还没有消息，说句打个招呼吧。</div>';
    return '<div class="grp-chat">' +
      '<div class="grp-chat-hd"><button class="btn btn-xs btn-ghost" data-act="grpBack">‹ 返回</button>' +
      '<div class="grp-chat-title"><b>' + esc(g.name || '协作群') + '</b>' +
      '<span class="muted small">' + members.length + ' 位成员 · ' + esc(g.profile_name || '共享身份') + '</span></div>' +
      '<button class="btn btn-xs btn-ghost" data-act="grpReload">刷新</button></div>' +
      '<div class="grp-members">' + memberHtml + '</div>' +
      '<div class="grp-msgs" id="grpMsgs">' + msgHtml + '</div>' +
      '<div class="grp-compose"><textarea id="grpInput" placeholder="" rows="1"></textarea>' +
      '<button class="btn btn-primary" data-act="grpSend">发送</button></div></div>';
  }
  function bindChat() {
    var box = U.$('#grpMsgs'); if (box) box.scrollTop = box.scrollHeight;
    var input = U.$('#grpInput');
    if (input) input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); A.grpSend(); }
    });
  }
  function scrollBottom() { var box = U.$('#grpMsgs'); if (box) box.scrollTop = box.scrollHeight; }

  /* ============ 路由入口 ============ */
  Views.groups = function (token) { return token ? chatHtml() : listHtml(); };
  Views.groups.mount = function (view, token) {
    UI.curToken = token || '';
    if (token) {
      stopPoll();
      UI.detail = null; UI.messages = []; UI.lastId = 0;
      paint(token);
      Store.groupDetail(token).then(function (r) {
        if (!r.ok) { U.toast(r.msg || '无法打开群聊', 'err'); global.go('#/groups'); return; }
        UI.detail = r;
        paint(token);
        loadMessages(token, true);
        UI.timer = setInterval(function () { loadMessages(token, true); }, 3000);
      });
    } else {
      stopPoll();
      UI.groups = null;
      paint('');
      Store.listGroups().then(function (r) {
        UI.groups = r.ok ? (r.groups || []) : [];
        if (!r.ok) U.toast(r.msg || '读取群组失败', 'err');
        paint('');
      });
    }
  };
  function loadMessages(token, silent) {
    if (UI.loading) return;
    UI.loading = true;
    Store.groupMessages(token, UI.lastId).then(function (r) {
      UI.loading = false;
      if (!r.ok) return;
      var msgs = r.messages || [];
      if (msgs.length) {
        msgs.forEach(function (m) { if (m.id > UI.lastId) UI.lastId = m.id; });
        /* 去重：增量拉取可能与已渲染重叠 */
        var have = {}; UI.messages.forEach(function (m) { have[m.id] = 1; });
        msgs.forEach(function (m) { if (!have[m.id]) UI.messages.push(m); });
        UI.messages.sort(function (a, b) { return a.id - b.id; });
        paint(token); scrollBottom();
      }
    }).catch(function () { UI.loading = false; });
  }

  /* ============ 动作 ============ */
  A.grpGoInvite = function () { global.go('#/themes'); U.toast('在身份栏点「邀请协作」生成链接', 'ok'); };
  A.grpRefresh = function () { Views.groups.mount(null, ''); };
  A.grpOpen = function (el, ds) { global.go('#/groups/' + encodeURIComponent(ds.id)); };
  A.grpBack = function () { stopPoll(); global.go('#/groups'); };
  A.grpReload = function () { if (UI.curToken) Views.groups.mount(null, UI.curToken); };
  A.grpSend = function () {
    var input = U.$('#grpInput');
    var text = input ? U.trim(input.value) : '';
    if (!text) { U.toast('请输入消息', 'warn'); return; }
    var token = UI.curToken;
    if (!token) return;
    if (input) input.value = '';
    Store.groupSend(token, text).then(function (r) {
      if (!r.ok) { U.toast(r.msg || '发送失败', 'err'); if (input) input.value = text; return; }
      if (r.message && r.message.id > UI.lastId) UI.lastId = r.message.id;
      UI.messages.push(r.message || { sender_id: meId(), sender_name: (global.Auth.current() || {}).name || '我', content: text, created_at: new Date().toISOString().slice(0, 19) });
      paint(token); scrollBottom();
    });
  };

  global.__grpStopPoll = stopPoll;
})(window);
