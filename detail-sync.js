/* ============================================================
   GameAtlas — 详情页数据同步（后台修改后自动更新静态文案）
   ============================================================ */
(function () {
  'use strict';

  var form = document.querySelector('#commentForm[data-game]');
  if (!form) return;

  var slug = form.getAttribute('data-game');
  var LIST_NAMES = { sales: '全球销量总榜', heat: '2024 年度热度榜', indie: '独立游戏榜' };
  var LIST_BY_PAGE = { 'list1.html': 'sales', 'list2.html': 'heat', 'list3.html': 'indie' };
  var pageList = 'sales';

  var crumb = document.querySelector('nav.breadcrumb a[href^="list"]');
  if (crumb) {
    var href = (crumb.getAttribute('href') || '').split('/').pop().split('?')[0];
    pageList = LIST_BY_PAGE[href] || 'sales';
  }

  var titleEl = document.querySelector('.detail-title');
  var oldName = titleEl ? titleEl.textContent.trim() : '';
  var ring = document.querySelector('.score-ring b');
  var oldScore = ring ? ring.textContent.trim() : '';
  var tagValue = document.querySelectorAll('.detail-tags .chip')[1];
  var oldValue = tagValue ? tagValue.textContent.trim().replace(/^\S+\s*/, '') : '';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtDate(value) {
    var d = new Date(value);
    if (isNaN(d.getTime())) return '—';
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function setText(sel, value) {
    var el = document.querySelector(sel);
    if (el && value !== undefined && value !== null) el.textContent = value;
  }

  fetch('/api/games/' + encodeURIComponent(slug))
    .then(function (res) {
      if (!res.ok) throw new Error('游戏数据加载失败');
      return res.json();
    })
    .then(function (data) {
      var game = data.game;
      var lists = data.lists || [];
      var primary = null;
      lists.forEach(function (item) { if (item.list === pageList) primary = item; });
      var info = primary || lists[0];
      if (!info) return;

      var listName = LIST_NAMES[info.list] || '排行榜';
      var value = info.value || '';
      var metric = info.metric || '榜单数据';
      var score = Number(game.score) || 0;

      if (oldName) {
        document.title = document.title.replace(oldName, game.name);
      }
      var desc = document.querySelector('meta[name="description"]');
      if (desc && oldName) {
        desc.setAttribute('content', desc.getAttribute('content').replace(new RegExp(oldName, 'g'), game.name));
      }

      setText('.breadcrumb .current', game.name);
      setText('.detail-title', game.name);
      setText('.detail-en', game.en + ' · ' + game.dev);

      var cover = document.querySelector('.detail-cover img');
      if (cover) {
        cover.src = game.cover;
        cover.alt = game.name + ' 游戏封面';
      }
      setText('.detail-cover-flag', 'NO.' + info.rank + ' · ' + listName);

      var tags = document.querySelectorAll('.detail-tags .chip');
      if (tags[0]) tags[0].textContent = listName + ' 第 ' + info.rank + ' 名';
      if (tags[1]) tags[1].textContent = metric + ' ' + value;

      var genreChip = document.querySelector('.detail-meta .chip--accent');
      if (genreChip && game.genre) genreChip.textContent = game.genre;

      var ringEl = document.querySelector('.score-ring');
      if (ringEl) ringEl.style.setProperty('--p', score);
      if (ring) ring.textContent = score;

      Array.prototype.forEach.call(document.querySelectorAll('.stat-tile'), function (tile) {
        var label = tile.querySelector('span');
        var strong = tile.querySelector('b');
        if (!label || !strong) return;
        var key = label.textContent.trim();
        if (key.indexOf('销量') !== -1 || key.indexOf('峰值') !== -1 || key.indexOf('好评') !== -1 || key.indexOf('数据') !== -1) {
          strong.textContent = value;
          label.textContent = metric;
        } else if (key.indexOf('媒体均分') !== -1) {
          strong.innerHTML = score + '<small>/ 100</small>';
        } else if (key.indexOf('开发商') !== -1 || key.indexOf('厂商') !== -1) {
          strong.textContent = game.dev;
        }
      });

      Array.prototype.forEach.call(document.querySelectorAll('.side-fact'), function (fact) {
        var label = fact.querySelector('span');
        var strong = fact.querySelector('b');
        if (!label || !strong) return;
        var key = label.textContent.trim();
        if (key.indexOf('排名') !== -1) strong.textContent = '第 ' + info.rank + ' 名';
        else if (key.indexOf('口径') !== -1 || key.indexOf('指标') !== -1) strong.textContent = metric;
        else if (key.indexOf('媒体均分') !== -1) strong.textContent = score + ' / 100';
        else if (key.indexOf('更新') !== -1) strong.textContent = fmtDate(game.updatedAt);
        else if (key.indexOf('数据') !== -1 || key.indexOf('销量') !== -1 || key.indexOf('峰值') !== -1 || key.indexOf('好评') !== -1) {
          strong.textContent = value;
        }
      });

      var archiveChip = document.querySelector('.side-card h3 .chip');
      if (archiveChip) archiveChip.textContent = listName;

      Array.prototype.forEach.call(document.querySelectorAll('.prose b'), function (bold) {
        var text = bold.textContent.trim();
        if (oldValue && text === oldValue) bold.textContent = value;
        else if (oldScore && text === oldScore) bold.textContent = score;
      });

      Array.prototype.forEach.call(document.querySelectorAll('.prose p'), function (p) {
        if (p.textContent.indexOf('第') === -1) return;
        p.innerHTML = p.innerHTML
          .replace(/第\s*\d+\s*名/g, '第 ' + info.rank + ' 名')
          .replace(/媒体均分\s*\d+\s*分/g, '媒体均分 ' + score + ' 分');
      });

      Array.prototype.forEach.call(document.querySelectorAll('img[alt]'), function (img) {
        if (oldName && img.alt.indexOf(oldName) !== -1) img.alt = img.alt.replace(oldName, game.name);
      });

      /* 游戏简介（富文本，来自后台） */
      var introH2 = null;
      Array.prototype.forEach.call(document.querySelectorAll('.prose h2'), function (h2) {
        if (h2.textContent.trim() === '游戏简介') introH2 = h2;
      });
      if (introH2 && game.intro) {
        var node = introH2.nextElementSibling;
        while (node && node.tagName !== 'H2') {
          var next = node.nextElementSibling;
          node.parentNode.removeChild(node);
          node = next;
        }
        introH2.insertAdjacentHTML('afterend', game.intro);
      }

      /* 核心特色（来自后台） */
      var cards = document.querySelector('.feature-cards');
      if (cards && game.features && game.features.length) {
        cards.innerHTML = game.features.map(function (feature, index) {
          var num = index + 1 < 10 ? '0' + (index + 1) : String(index + 1);
          return '<article class="feature-item"><span class="num">' + num + '</span>' +
            '<div><h3>' + esc(feature.title) + '</h3><p>' + feature.text + '</p></div></article>';
        }).join('');
      }
    })
    .catch(function () { /* 接口不可用时保留静态文案 */ });
})();
