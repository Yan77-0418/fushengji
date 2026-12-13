/* 协作：邀请链接页 / 协作工作页 / 邀请管理 —— 以「身份」为单位共享 */
(function (global) {
  'use strict';
  var Views = global.Views || (global.Views = {});
  var A = U.Actions;
  var UI = { info: null, token: '', applyState: '', err: '' };

  function esc(s) { return U.esc(s == null ? '' : s); }

  /* ============ 邀请链接页：#/join/<token> ============ */
  Views.join = function (token) {
    token = token || '';
    var logged = global.Auth.isLoggedIn();
    var body;
    if (UI.err) {
      body = '<div class="card"><div class="empty">' + esc(UI.err) + '</div></div>';
    } else if (!UI.info) {
      body = '<div class="card"><div class="empty">正在读取邀请信息…</div></div>';
    } else {
      var s = UI.info;
      var badge = s.permission === 'view'
        ? '<span class="tag">仅查看</span>' : '<span class="tag success">可编辑</span>';
      var stateHtml = '';
      if (!logged) {
        stateHtml = '<div class="hint mt14">你需要先登录账号，才能申请加入协作。</div>' +
          '<div class="btn-row mt10"><button class="btn btn-primary" data-act="goLoginJoin">去登录</button></div>';
      } else if (s.revoked) {
        stateHtml = '<div class="hint mt14">这个邀请已被主人撤销。</div>';
      } else if (UI.applyState === 'approved') {
        stateHtml = '<div class="hint mt14">你已获准加入，可以进入协作了。</div>' +
          '<div class="btn-row mt10"><button class="btn btn-primary" data-act="enterCollab" data-id="' + esc(token) + '">进入协作</button></div>';
      } else if (UI.applyState === 'pending') {
        stateHtml = '<div class="hint mt14">已提交申请，等待主人确认。确认后你就能进入协作。</div>';
      } else if (UI.applyState === 'rejected') {
        stateHtml = '<div class="hint mt14">主人暂未同意这个申请。</div>';
      } else {
        stateHtml = '<div class="hint mt14">点击申请后，需要主人确认才能加入协作。</div>' +
          '<div class="btn-row mt10"><button class="btn btn-primary" data-act="applyShare" data-id="' + esc(token) + '">申请加入</button></div>';
      }
      body = '<div class="card join-card">' +
        '<div class="join-hd"><div class="join-ico">邀</div>' +
        '<div><div class="join-title">' + esc(s.ownerName || '某位朋友') + ' 邀请你协作</div>' +
        '<div class="muted small">身份：' + esc(s.profileName || '一个身份') + ' · ' + badge + '</div></div></div>' +
        stateHtml + '</div>';
    }
    return '<div class="collab-page">' + body + '</div>';
  };
  Views.join.mount = function (view, token) {
    UI.token = token || ''; UI.info = null; UI.err = ''; UI.applyState = '';
    Store.lookupShare(UI.token).then(function (r) {
      if (!r.ok) { UI.err = r.msg || '邀请不存在'; global.reRender(); return; }
      UI.info = r.share;
      if (global.Auth.isLoggedIn()) {
        Store.listApplications().then(function (rr) {
          var hit = U.pick(rr.applications || [], function (a) { return a.token === UI.token; });
          UI.applyState = hit ? hit.status : '';
          global.reRender();
        });
      } else global.reRender();
    });
  };
  A.goLoginJoin = function () {
    try { localStorage.setItem('fs_join_after_login', UI.token); } catch (e) {}
    global.go('#/login');
  };
  A.applyShare = function (el, ds) {
    U.toast('正在提交申请…');
    Store.applyShare(ds.id).then(function (r) {
      if (!r.ok) { U.toast(r.msg || '申请失败', 'err'); return; }
      UI.applyState = r.status;
      U.toast(r.existed ? '你已经申请过了' : '申请已提交，等待主人确认', 'ok');
      global.reRender();
    });
  };
  A.enterCollab = function (el, ds) {
    U.toast('正在进入协作…');
    Store.enterCollab(ds.id).then(function (r) {
      if (!r.ok) { U.toast(r.msg || '进入失败', 'err'); return; }
      U.toast('已进入「' + (r.profileName || '协作') + '」', 'ok');
      global.go('#/collab/' + encodeURIComponent(ds.id));
    });
  };

  /* ============ 协作工作页：#/collab/<token> ============ */
  Views.collab = function (token) {
    var info = Store.collabInfo();
    if (!info || info.token !== token) {
      return '<div class="card"><div class="empty">协作会话已失效，请从邀请链接重新进入。</div></div>';
    }
    var ro = info.permission !== 'edit';
    var bar = '<div class="collab-bar">' +
      '<div><b>协作中</b> · 正在查看 ' + esc(info.ownerName) + ' 的「' + esc(info.profileName) + '」' +
      (ro ? ' · <span class="muted">仅查看</span>' : '') + '</div>' +
      '<button class="btn btn-sm btn-ghost" data-act="exitCollab">退出协作</button></div>';
    /* 复用主题页：协作数据已装入 Store，view() 只返回当前（唯一）身份的数据 */
    var themesHtml = Views.themes ? Views.themes() : '';
    return bar + themesHtml;
  };
  A.exitCollab = function () {
    U.confirm('退出协作，回到你自己的浮生记？', function () {
      Store.exitCollab().then(function () { U.toast('已退出协作', 'ok'); global.go('#/overview'); });
    }, '退出');
  };

  /* ============ 身份栏「邀请协作」入口 + 邀请管理 ============ */
  A.manageShares = function () {
    U.toast('正在读取邀请…');
    Store.listShares().then(function (rs) {
      var shares = rs.ok ? (rs.shares || []) : [];
      Store.listApplications().then(function (ra) {
        var apps = ra.ok ? (ra.applications || []) : [];
        renderManage(shares, apps);
      });
    });
  };

  function renderManage(shares, apps) {
    var profs = Store.profiles();
    var profOpts = profs.map(function (p) {
      return '<option value="' + esc(p.id) + '" data-name="' + esc(p.name) + '">' + esc(p.name) + '</option>';
    }).join('');

    /* 生成邀请区 */
    var create = '<div class="share-create">' +
      '<div class="field"><label>共享哪个身份</label><select id="shProfile">' + profOpts + '</select></div>' +
      '<div class="field mt10"><label>权限</label><select id="shPerm">' +
        '<option value="edit">可编辑（能改主题和事迹）</option>' +
        '<option value="view">仅查看（只能看）</option></select></div>' +
      '<div class="btn-row mt10"><button class="btn btn-sm btn-primary" data-act="doCreateShare">生成邀请链接</button></div>' +
      '<div id="shLinkBox" class="share-linkbox"></div></div>';

    /* 我发出的邀请 */
    var mineHtml = shares.length ? shares.map(function (s) {
      var perm = s.permission === 'view' ? '仅查看' : '可编辑';
      var st = s.revoked ? '<span class="tag">已撤销</span>' : '<span class="tag success">生效中</span>';
      var link = (global.location && global.location.origin ? global.location.origin + global.location.pathname : '') + '#/join/' + esc(s.token);
      var pend = apps.filter(function (a) { return a.token === s.token && a.status === 'pending'; });
      var pendHtml = pend.length ? '<div class="share-apps">' + pend.map(function (a) {
        return '<div class="share-app"><span>' + esc(a.applicant_name || '一位朋友') + ' 申请加入</span>' +
          '<span class="share-app-btns"><button class="btn btn-xs btn-primary" data-act="decideShare" data-id="' + a.id + '" data-v="approved">同意</button>' +
          '<button class="btn btn-xs btn-ghost" data-act="decideShare" data-id="' + a.id + '" data-v="rejected">拒绝</button></span></div>';
      }).join('') + '</div>' : '';
      return '<div class="share-item">' +
        '<div class="share-item-top"><b>' + esc(s.profile_name || '身份') + '</b> · ' + perm + ' ' + st + '</div>' +
        '<div class="share-item-link" title="' + esc(link) + '">' + esc(link) + '</div>' +
        '<div class="share-item-btns"><button class="btn btn-xs btn-ghost" data-act="copyShareLink" data-id="' + esc(link) + '">复制链接</button>' +
        (s.revoked ? '' : '<button class="btn btn-xs btn-ghost danger-ghost" data-act="revokeShare" data-id="' + esc(s.token) + '">撤销</button>') + '</div>' +
        pendHtml + '</div>';
    }).join('') : '<div class="muted small">还没有发出邀请。上面生成一个链接发给对方吧。</div>';

    /* 我加入的协作（已批准） */
    var joined = apps.filter(function (a) { return a.status === 'approved'; });
    var joinedHtml = joined.length ? joined.map(function (a) {
      return '<div class="share-app"><span>你已加入 ' + esc(a.token.slice(0, 8)) + '… 的协作</span>' +
        '<span class="share-app-btns"><button class="btn btn-xs btn-primary" data-act="enterCollab" data-id="' + esc(a.token) + '">进入</button></span></div>';
    }).join('') : '';

    U.modal({
      title: '邀请协作', wide: true,
      body: '<div class="share-tabs">' +
        '<div class="share-sec"><h4>发出邀请</h4>' + create + '</div>' +
        '<div class="share-sec"><h4>我发出的邀请</h4>' + mineHtml + '</div>' +
        (joinedHtml ? '<div class="share-sec"><h4>我参与的协作</h4>' + joinedHtml + '</div>' : '') +
        '<div class="share-sec"><h4>协作群聊</h4>' +
        '<div class="muted small mb8">邀请协作后会自动建群，你可以在群里和协作者沟通。</div>' +
        '<button class="btn btn-sm btn-primary" data-act="grpFromInvite">进入我的群组 ›</button></div>' +
        '</div>',
      buttons: [{ text: '关闭', cls: 'btn-ghost' }]
    });
  }

  A.doCreateShare = function (el, ds) {
    var sel = U.$('#shProfile');
    var pid = sel ? sel.value : '';
    var pname = sel && sel.selectedOptions && sel.selectedOptions[0] ? sel.selectedOptions[0].getAttribute('data-name') : '';
    var permEl = U.$('#shPerm');
    var perm = permEl ? permEl.value : 'edit';
    if (!pid) { U.toast('请选择一个身份', 'warn'); return; }
    Store.createShare(pid, pname, perm).then(function (r) {
      if (!r.ok) { U.toast(r.msg || '生成失败', 'err'); return; }
      var link = (global.location && global.location.origin ? global.location.origin + global.location.pathname : '') + '#/join/' + esc(r.share.token);
      var box = U.$('#shLinkBox');
      if (box) box.innerHTML = '<div class="share-link-label">把这条链接发给对方：</div>' +
        '<div class="share-link-val">' + esc(link) + '</div>' +
        '<button class="btn btn-xs btn-ghost mt8" data-act="copyShareLink" data-id="' + esc(link) + '">复制链接</button>';
      U.toast('邀请已生成', 'ok');
    });
  };
  A.grpFromInvite = function () { U.closeModal(); global.go('#/groups'); };
  A.copyShareLink = function (el, ds) {
    var link = ds.id || '';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link);
      else { var ta = document.createElement('textarea'); ta.value = link; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); }
      U.toast('链接已复制', 'ok');
    } catch (e) { U.toast('复制失败，请手动复制', 'warn'); }
  };
  A.decideShare = function (el, ds) {
    Store.decideShare(ds.id, ds.v).then(function (r) {
      if (!r.ok) { U.toast(r.msg || '操作失败', 'err'); return; }
      U.toast(ds.v === 'approved' ? '已同意，对方可以进入协作了' : '已拒绝', 'ok');
      U.closeModal(); A.manageShares();
    });
  };
  A.revokeShare = function (el, ds) {
    U.confirm('撤销这个邀请？对方将无法再进入协作。', function () {
      Store.revokeShare(ds.id).then(function (r) {
        if (!r.ok) { U.toast(r.msg || '撤销失败', 'err'); return; }
        U.toast('已撤销', 'ok'); U.closeModal(); A.manageShares();
      });
    }, '撤销');
  };
})(window);
