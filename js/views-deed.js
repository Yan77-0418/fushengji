/* 添加 / 编辑一件事：从弹窗升级为独立路由页 */
(function (global) {
  'use strict';
  var Views = global.Views || (global.Views = {});
  var A = U.Actions;

  A.deedBack = function () {
    var back = global.deedBackHash || '#/overview';
    if (back.indexOf('#/deed') === 0) back = '#/overview';
    global.go(back);
  };

  Views.deed = function () {
    return '<div id="deedEditorRoot"></div>';
  };

  Views.deed.mount = function (view, mode, target) {
    var root = U.$('#deedEditorRoot', view);
    if (!root) return;
    mode = mode || 'new';
    target = target || '';

    var d = null, presetCat = '', presetYear = '';
    if (mode === 'edit') {
      d = Store.deed(target);
      if (!d) {
        root.innerHTML = '<div class="card"><div class="empty">这件事不存在或已被删除。' +
          '<br><button class="btn btn-sm btn-primary mt8" data-act="deedBack">返回</button></div></div>';
        return;
      }
    } else if (/^year:/.test(target)) {
      presetYear = target.slice(5);
    } else {
      presetCat = target;
    }

    var back = global.deedBackHash || '#/overview';
    if (back.indexOf('#/deed') === 0) back = '#/overview';
    global.deedForm(d, presetYear, presetCat, { page: true, root: root, back: back });
  };
})(window);
