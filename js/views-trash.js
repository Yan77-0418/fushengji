/* 回收站：查看被删内容、还原、彻底删除、清空 */
(function (global) {
  'use strict';
  var Views = global.Views || (global.Views = {});
  var A = U.Actions;

  function when(iso) {
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      var p = function (n) { return n < 10 ? '0' + n : '' + n; };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
        ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    } catch (e) { return ''; }
  }

  Views.trash = function () {
    var list = Store.trashList();
    var head = global.uiCard('回收站',
      '<div class="small muted" style="line-height:1.9">删除的事迹、主题、人物、故事集会先放到这里，' +
      '随时可以<b>还原</b>。只有在这里彻底删除或清空，才会真正消失。回收站最多保留最近 100 项。</div>' +
      (list.length
        ? '<div class="row-between" style="margin-top:10px"><span class="small muted">共 ' + list.length + ' 项</span>' +
          '<button class="btn btn-sm btn-ghost" data-act="emptyTrash">🗑️ 清空回收站</button></div>'
        : ''));

    if (!list.length) {
      return head + '<div class="card mt16"><div class="empty"><span class="ico">🗑️</span>回收站是空的。' +
        '<br><span class="small muted">删除的内容会出现在这里，可随时还原。</span></div></div>';
    }

    var html = head + '<div class="trash-list">';
    list.forEach(function (t) {
      var n = (t.items || []).length;
      html += '<div class="trash-item">' +
        '<div class="trash-main">' +
          '<div class="trash-title">' + U.esc(t.label || '已删除的内容') + '</div>' +
          '<div class="trash-sub">' + U.esc(t.detail || '') + (n > 1 ? ' · 含 ' + n + ' 项内容' : '') + '</div>' +
          '<div class="trash-meta">' + U.esc(when(t.at)) + (t.by ? ' · 由 ' + U.esc(t.by) + ' 删除' : '') + '</div>' +
        '</div>' +
        '<div class="trash-ops">' +
          '<button class="btn btn-sm btn-primary" data-act="restoreTrash" data-id="' + t.id + '">还原</button>' +
          '<button class="btn btn-sm btn-ghost" data-act="purgeTrash" data-id="' + t.id + '">彻底删除</button>' +
        '</div>' +
      '</div>';
    });
    return html + '</div>';
  };

  A.restoreTrash = function (el, ds) {
    var ok = Store.restoreTrash(ds.id);
    U.toast(ok ? '已还原' : '还原失败', ok ? 'ok' : 'err');
    global.reRender();
  };

  A.purgeTrash = function (el, ds) {
    U.confirm('彻底删除这一项？将无法恢复。', function () {
      Store.purgeTrash(ds.id);
      U.toast('已彻底删除', 'ok');
      global.reRender();
    }, '彻底删除');
  };

  A.emptyTrash = function () {
    var n = Store.trashList().length;
    if (!n) return;
    U.confirm('清空回收站？里面的 ' + n + ' 项内容将无法恢复。', function () {
      Store.emptyTrash();
      U.toast('回收站已清空', 'ok');
      global.reRender();
    }, '清空');
  };
})(window);
