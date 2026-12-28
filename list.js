/* ============================================================
   GameAtlas — 榜单页筛选 / 搜索 / 排序（支持服务端动态行）
   ============================================================ */
(function () {
  'use strict';

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  var wrap = $('#rankingWrap');
  if (!wrap) return;

  var list = $('#rankingList');
  if (!list) return;

  var filters = $$('[data-filter]');
  var input = $('#listSearch');
  var countEl = $('#listCount');
  var emptyEl = $('#listEmpty');
  var sortSel = $('#listSort');
  var activeFilter = 'all';
  var rows = [];
  var champion = null;

  function collect() {
    rows = $$('.rank-row:not(.rank-head)', list);
    champion = $('.champion', wrap);
  }

  function matchesFilter(node) {
    if (activeFilter === 'all') return true;
    var platforms = (node.getAttribute('data-platforms') || '').toLowerCase();
    return platforms.indexOf(activeFilter.toLowerCase()) !== -1;
  }

  function matchesKeyword(node) {
    var q = (input && input.value ? input.value : '').trim().toLowerCase();
    if (!q) return true;
    var haystack = (node.getAttribute('data-keywords') || '') + ' ' + node.textContent;
    return haystack.toLowerCase().indexOf(q) !== -1;
  }

  function restoreRankOrder() {
    var byRank = rows.slice().sort(function (a, b) {
      return (parseFloat(a.getAttribute('data-rank')) || 0) - (parseFloat(b.getAttribute('data-rank')) || 0);
    });
    byRank.forEach(function (row) { list.appendChild(row); });
  }

  function sortRows(mode) {
    if (!mode || mode === 'rank') {
      restoreRankOrder();
      return;
    }
    var sorted = rows.slice().sort(function (a, b) {
      return (parseFloat(b.getAttribute('data-' + mode)) || 0) - (parseFloat(a.getAttribute('data-' + mode)) || 0);
    });
    sorted.forEach(function (row) { list.appendChild(row); });
  }

  function refresh(skipSort) {
    if (!skipSort) sortRows(sortSel ? sortSel.value : 'rank');
    var visible = 0;
    rows.forEach(function (row) {
      var show = matchesFilter(row) && matchesKeyword(row);
      row.hidden = !show;
      if (show) visible += 1;
    });
    if (champion) champion.hidden = !(matchesFilter(champion) && matchesKeyword(champion));
    if (countEl) {
      countEl.innerHTML = '共 <b>' + rows.length + '</b> 款收录作品，当前显示 <b>' + visible + '</b> 款';
    }
    if (emptyEl) emptyEl.hidden = visible !== 0;
  }

  filters.forEach(function (btn) {
    btn.addEventListener('click', function () {
      filters.forEach(function (b) {
        var on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      activeFilter = btn.getAttribute('data-filter') || 'all';
      refresh();
    });
  });

  if (input) {
    input.addEventListener('input', function () { refresh(); });
    input.addEventListener('search', function () { refresh(); });
  }

  if (sortSel) {
    sortSel.addEventListener('change', function () { refresh(); });
  }

  document.addEventListener('ga:rankings', function () {
    collect();
    refresh(true);
  });

  collect();
  refresh();
})();
