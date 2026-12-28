/* ============================================================
   GameAtlas — 服务端排行榜渲染（榜单页 + 首页预览）
   ============================================================ */
(function () {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function pad(num) {
    return num < 10 ? '0' + num : String(num);
  }

  function fetchList(key) {
    return fetch('/api/rankings/' + encodeURIComponent(key)).then(function (res) {
      if (!res.ok) throw new Error('榜单加载失败');
      return res.json();
    }).then(function (data) {
      return data.items || [];
    });
  }

  var arrow = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13"/><path d="m12 5 7 7-7 7"/></svg>';

  function rowHtml(item, index) {
    var g = item.game;
    var href = g.detailUrl || '#rankingList';
    var numClass = index <= 3 ? ' is-' + index : '';
    return '<article class="rank-row" data-rank="' + item.rank + '" data-score="' + g.score + '"' +
      ' data-platforms="' + esc(g.platforms || '') + '" data-keywords="' + esc(g.keywords || '') + '">' +
      '<span class="rank-num' + numClass + '">' + pad(item.rank || index) + '</span>' +
      '<a class="rank-thumb" href="' + esc(href) + '" aria-label="查看 ' + esc(g.name) + ' 详情">' +
        '<img src="' + esc(g.cover) + '" alt="' + esc(g.name) + ' 封面" loading="lazy">' +
      '</a>' +
      '<div class="rank-name"><strong>' + esc(g.name) + '</strong>' +
        '<span>' + esc(g.dev) + ' · ' + esc(g.genre) + '</span></div>' +
      '<div class="rank-score"><span class="score-bar"><i style="width:' + Number(g.score || 0) + '%"></i></span>' +
        '<small>媒体均分 ' + Number(g.score || 0) + '</small></div>' +
      '<div class="rank-value">' + esc(item.value) + '<small>' + esc(item.metric) + '</small></div>' +
      '<a class="btn btn-quiet rank-link" href="' + esc(href) + '">详情 ' + arrow + '</a>' +
    '</article>';
  }

  function topItemHtml(item, index) {
    var g = item.game;
    return '<a class="top-item" href="' + esc(g.detailUrl || '#') + '">' +
      '<span class="top-num">' + pad(item.rank || index + 1) + '</span>' +
      '<img src="' + esc(g.cover) + '" alt="' + esc(g.name) + ' 封面" loading="lazy">' +
      '<span class="top-name"><strong>' + esc(g.name) + '</strong><span>' + esc(g.dev) + ' · ' + esc(g.genre) + '</span></span>' +
      '<span class="top-score"><span class="score-bar"><i style="width:' + Number(g.score || 0) + '%"></i></span><em>' + Number(g.score || 0) + '</em></span>' +
      '<span class="top-value">' + esc(item.value) + '<small>' + esc(item.metric) + '</small></span>' +
    '</a>';
  }

  function updateChampion(wrap, item) {
    var champion = wrap.querySelector('.champion');
    if (!champion) return;
    var g = item.game;
    var img = champion.querySelector('.champion-cover img');
    if (img) { img.src = g.cover; img.alt = g.name + ' 封面'; }
    var h2 = champion.querySelector('h2');
    if (h2) h2.textContent = g.name;
    var en = champion.querySelector('.champion-en');
    if (en) en.textContent = g.en + ' · ' + g.dev;
    var chip = champion.querySelector('.chip');
    if (chip) chip.textContent = item.metric + ' ' + item.value;
    var stats = champion.querySelectorAll('.champion-stats b');
    if (stats[0]) stats[0].textContent = g.score;
    if (stats[1]) stats[1].textContent = item.value;
    var links = champion.querySelectorAll('.champion-actions a');
    if (links[0] && g.detailUrl) links[0].href = g.detailUrl;
    var thumb = champion.querySelector('.rank-thumb');
    if (thumb) thumb.href = g.detailUrl || '#rankingList';

    champion.setAttribute('data-platforms', g.platforms || '');
    champion.setAttribute('data-keywords', g.keywords || '');
  }

  function renderListPage() {
    var wrap = document.querySelector('#rankingWrap');
    if (!wrap) return;
    var key = wrap.getAttribute('data-list');
    var list = document.querySelector('#rankingList');
    if (!key || !list) return;

    fetchList(key).then(function (items) {
      if (!items.length) return;
      var head = list.querySelector('.rank-head');
      list.innerHTML = '';
      if (head) list.appendChild(head);
      items.forEach(function (item, index) {
        list.insertAdjacentHTML('beforeend', rowHtml(item, index + 1));
      });
      updateChampion(wrap, items[0]);

      var countEl = document.querySelector('#listCount');
      if (countEl) countEl.innerHTML = '共 <b>' + items.length + '</b> 款收录作品';
      document.dispatchEvent(new CustomEvent('ga:rankings'));
    }).catch(function () { /* 静态内容作为回退 */ });
  }

  function renderIndexPreview() {
    var panels = document.querySelectorAll('.panels .panel[data-panel]');
    if (!panels.length) return;
    Array.prototype.forEach.call(panels, function (panel) {
      var key = panel.getAttribute('data-panel');
      var box = panel.querySelector('.top-list');
      if (!key || !box) return;
      fetchList(key).then(function (items) {
        if (items.length) box.innerHTML = items.slice(0, 5).map(topItemHtml).join('');
      }).catch(function () { /* 保留静态内容 */ });
    });
  }

  renderListPage();
  renderIndexPreview();
})();
