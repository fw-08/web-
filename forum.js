/* ============================================================
   GameAtlas — 玩家广场（论坛，服务端 MySQL）
   ============================================================ */
(function () {
  'use strict';

  var LIKE_KEY = 'ga_forum_liked';
  var CHANNELS = [
    { id: 'chat', name: '综合讨论', color: '#3ce0ff' },
    { id: 'guide', name: '攻略互助', color: '#4ade80' },
    { id: 'news', name: '版本情报', color: '#ffc857' },
    { id: 'squad', name: '联机招募', color: '#ff5ea8' }
  ];

  var state = { channel: 'all', sort: 'new', q: '' };
  var threads = [];

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function toast(msg, type) {
    if (window.GA && window.GA.toast) window.GA.toast(msg, type);
  }

  function channelOf(id) {
    for (var i = 0; i < CHANNELS.length; i++) {
      if (CHANNELS[i].id === id) return CHANNELS[i];
    }
    return { id: id, name: '其他', color: '#98a3ba' };
  }

  function avatarStyle(name) {
    var hash = 0;
    for (var i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) % 360;
    return 'background:linear-gradient(135deg,hsl(' + hash + ',85%,68%),hsl(' + ((hash + 58) % 360) + ',80%,58%))';
  }

  function timeAgo(value) {
    var ts = new Date(value).getTime();
    if (isNaN(ts)) return '';
    var diff = Date.now() - ts;
    var min = Math.floor(diff / 60000);
    if (min < 1) return '刚刚';
    if (min < 60) return min + ' 分钟前';
    var hour = Math.floor(min / 60);
    if (hour < 24) return hour + ' 小时前';
    var day = Math.floor(hour / 24);
    if (day < 30) return day + ' 天前';
    var d = new Date(ts);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function getLiked() {
    try {
      var list = JSON.parse(window.localStorage.getItem(LIKE_KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch (err) { return []; }
  }

  function setLiked(list) {
    try { window.localStorage.setItem(LIKE_KEY, JSON.stringify(list)); } catch (err) { /* ignore */ }
  }

  function setErr(id, message) {
    var input = document.getElementById(id);
    var err = document.querySelector('[data-err-for="' + id + '"]');
    if (err) err.textContent = message;
    if (input) {
      var field = input.closest('.field');
      if (field) field.classList.toggle('has-error', !!message);
    }
    return !message;
  }

  function clearErrors() {
    $$('[data-err-for]').forEach(function (el) { el.textContent = ''; });
    $$('.field.has-error').forEach(function (el) { el.classList.remove('has-error'); });
  }

  /* ---------- 数据 ---------- */
  function loadThreads() {
    return window.GA_API.get('/forum/threads').then(function (data) {
      threads = data.items || [];
      renderChannels();
      renderStats();
    }).catch(function () {
      var area = $('#threadArea');
      if (area) area.innerHTML = '<div class="hub-empty">论坛数据加载失败，请确认服务端已启动。</div>';
    });
  }

  function channelCount(id) {
    if (id === 'all') return threads.length;
    return threads.filter(function (t) { return t.channel === id; }).length;
  }

  function renderChannels() {
    var box = $('#channelList');
    if (!box) return;
    var items = [{ id: 'all', name: '全部帖子', color: '#8b5cf6' }].concat(CHANNELS);
    box.innerHTML = items.map(function (c) {
      return '<button type="button" class="channel-btn' + (state.channel === c.id ? ' is-active' : '') +
        '" data-channel="' + c.id + '"><i style="background:' + c.color + '"></i>' + esc(c.name) +
        '<b>' + channelCount(c.id) + '</b></button>';
    }).join('');
  }

  function renderStats() {
    var replies = 0;
    threads.forEach(function (t) { replies += (t.replyCount || 0); });
    var elT = $('#statThreads');
    var elR = $('#statReplies');
    if (elT) elT.textContent = threads.length;
    if (elR) elR.textContent = replies;
  }

  function filtered() {
    var keyword = state.q.trim().toLowerCase();
    var list = threads.filter(function (t) {
      if (state.channel !== 'all' && t.channel !== state.channel) return false;
      if (state.sort === 'pin' && !t.pinned) return false;
      if (!keyword) return true;
      return (t.title + ' ' + t.body + ' ' + t.author).toLowerCase().indexOf(keyword) !== -1;
    });
    list.sort(function (a, b) {
      if (state.sort === 'hot') {
        var scoreA = (a.likes || 0) + (a.replyCount || 0) * 3;
        var scoreB = (b.likes || 0) + (b.replyCount || 0) * 3;
        if (scoreA !== scoreB) return scoreB - scoreA;
      }
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.id - a.id;
    });
    return list;
  }

  function replyIcon() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H8l-4 3v-6.4A8 8 0 0 1 13 4a8 8 0 0 1 8 8Z"/></svg>';
  }

  function likeIcon() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-7-9a3.8 3.8 0 0 1 7-2 3.8 3.8 0 0 1 7 2c0 4.6-7 9-7 9Z"/></svg>';
  }

  function renderList() {
    var area = $('#threadArea');
    if (!area) return;
    var list = filtered();
    if (!list.length) {
      area.innerHTML = '<div class="hub-empty">这个频道还没有帖子，来发第一条吧。</div>';
      return;
    }
    area.innerHTML = '<div class="thread-list">' + list.map(function (t) {
      var ch = channelOf(t.channel);
      var excerpt = String(t.body).replace(/\s+/g, ' ').slice(0, 110);
      return '<article class="thread-card">' +
        '<span class="avatar" style="' + avatarStyle(t.author) + '" aria-hidden="true">' + esc(t.author.slice(0, 1)) + '</span>' +
        '<div class="thread-main">' +
          '<div class="thread-meta"><span class="thread-channel">' + esc(ch.name) + '</span>' +
            (t.pinned ? '<span class="badge-pin">置顶</span>' : '') +
            (t.locked ? '<span class="badge-lock">已锁定</span>' : '') +
            '<span>' + esc(t.author) + '</span><span>' + timeAgo(t.createdAt) + '</span></div>' +
          '<a class="thread-title" href="forum.html?thread=' + encodeURIComponent(t.id) + '">' + esc(t.title) + '</a>' +
          '<p class="thread-excerpt">' + esc(excerpt) + (String(t.body).length > 110 ? '…' : '') + '</p>' +
        '</div>' +
        '<div class="thread-stats"><span>' + replyIcon() + (t.replyCount || 0) + '</span>' +
          '<span>' + likeIcon() + (t.likes || 0) + '</span></div>' +
      '</article>';
    }).join('') + '</div>';
  }

  /* ---------- 详情 ---------- */
  function renderDetail(id) {
    var area = $('#threadArea');
    if (!area) return;
    area.innerHTML = '<div class="hub-empty">正在加载主题…</div>';

    window.GA_API.get('/forum/threads/' + encodeURIComponent(id)).then(function (data) {
      var t = data.thread;
      var replies = data.replies || [];
      var ch = channelOf(t.channel);
      var liked = getLiked().indexOf(String(t.id)) !== -1;

      area.innerHTML = '<div class="thread-view">' +
        '<a href="forum.html" class="hub-tag">← 返回广场</a>' +
        '<article class="thread-article">' +
          '<div class="thread-meta"><span class="thread-channel">' + esc(ch.name) + '</span>' +
            (t.pinned ? '<span class="badge-pin">置顶</span>' : '') +
            (t.locked ? '<span class="badge-lock">已锁定</span>' : '') +
            '<span>' + timeAgo(t.createdAt) + '</span></div>' +
          '<h1>' + esc(t.title) + '</h1>' +
          '<div class="thread-meta"><span class="avatar" style="width:26px;height:26px;border-radius:8px;font-size:12px;' + avatarStyle(t.author) + '">' + esc(t.author.slice(0, 1)) + '</span><span>' + esc(t.author) + '</span></div>' +
          '<p class="thread-body">' + esc(t.body) + '</p>' +
          '<div class="thread-foot">' +
            '<button class="like-btn' + (liked ? ' is-liked' : '') + '" type="button" id="likeBtn" aria-pressed="' + liked + '">' + likeIcon() + '<span id="likeCount">' + (t.likes || 0) + ' 人觉得有用</span></button>' +
            '<span class="composer-tip">' + replies.length + ' 条回复</span>' +
            '<a class="btn btn-ghost btn-sm" href="forum.html" style="margin-left:auto;">返回列表</a>' +
          '</div>' +
        '</article>' +
        '<div>' +
          '<h2 style="font-family:var(--font-display);font-size:18px;margin:4px 0 10px;">全部回复</h2>' +
          '<div class="reply-list">' + (replies.length ? replies.map(function (r) {
            return '<article class="reply-item"><span class="avatar" style="' + avatarStyle(r.author) + '" aria-hidden="true">' + esc(r.author.slice(0, 1)) + '</span>' +
              '<div><div class="reply-head"><b>' + esc(r.author) + '</b><span>' + timeAgo(r.createdAt) + '</span></div>' +
              '<p class="reply-body">' + esc(r.body) + '</p></div></article>';
          }).join('') : '<div class="hub-empty">还没有回复，说说你的看法。</div>') + '</div>' +
        '</div>' +
        (t.locked ?
          '<div class="hub-empty">该主题已锁定，暂时不能回复。</div>' :
          '<form class="reply-form" id="replyForm" novalidate>' +
            '<div class="composer-head"><h2 style="font-size:16px;">写回复</h2><span class="composer-tip">2–300 个字符</span></div>' +
            '<div class="composer-grid">' +
              '<div class="field"><label for="replyAuthor">昵称 <span class="req">*</span></label>' +
                '<input type="text" id="replyAuthor" maxlength="16" placeholder="2–16 个字符"><p class="err" data-err-for="replyAuthor"></p></div>' +
              '<div class="field"><label for="replyBody">回复内容 <span class="req">*</span></label>' +
                '<textarea id="replyBody" rows="3" maxlength="300" placeholder="友善交流，剧透请标注"></textarea><p class="err" data-err-for="replyBody"></p></div>' +
            '</div>' +
            '<div class="composer-actions"><button class="btn btn-primary" type="submit">发表回复</button></div>' +
          '</form>') +
        '</div>';

      var user = window.GA_USER;
      if (user) {
        var ra = $('#replyAuthor');
        if (ra && !ra.value) ra.value = user.name;
      }

      var likeBtn = $('#likeBtn');
      if (likeBtn) {
        likeBtn.addEventListener('click', function () {
          var list = getLiked();
          var key = String(t.id);
          var isLiked = list.indexOf(key) !== -1;
          var next = isLiked ? list.filter(function (x) { return x !== key; }) : list.concat(key);
          GA_API.post('/forum/threads/' + t.id + '/like', { liked: !isLiked }).then(function (res) {
            setLiked(next);
            likeBtn.classList.toggle('is-liked', !isLiked);
            likeBtn.setAttribute('aria-pressed', String(!isLiked));
            var count = $('#likeCount');
            if (count) count.textContent = res.likes + ' 人觉得有用';
            var target = null;
            threads.forEach(function (item) { if (item.id === t.id) target = item; });
            if (target) target.likes = res.likes;
          }).catch(function (err) { toast(err.message || '操作失败', 'warn'); });
        });
      }

      var replyForm = $('#replyForm');
      if (replyForm) {
        replyForm.addEventListener('submit', function (event) {
          event.preventDefault();
          var author = $('#replyAuthor').value.trim();
          var body = $('#replyBody').value.trim();
          var ok = true;
          ok = setErr('replyAuthor', author.length < 2 || author.length > 16 ? '昵称需为 2–16 个字符' : '') && ok;
          ok = setErr('replyBody', body.length < 2 || body.length > 300 ? '回复需为 2–300 个字符' : '') && ok;
          if (!ok) return;

          GA_API.post('/forum/threads/' + t.id + '/replies', { author: author, body: body }).then(function () {
            toast('回复已发布');
            renderDetail(t.id);
          }).catch(function (err) {
            setErr(err.field === 'replyBody' ? 'replyBody' : 'replyAuthor', err.message || '回复失败');
            toast(err.message || '回复失败', 'warn');
          });
        });
      }
    }).catch(function (err) {
      area.innerHTML = '<div class="hub-empty">' + esc(err.message || '帖子不存在或已被删除') +
        '。<a href="forum.html" style="color:var(--cyan)">返回广场</a></div>';
    });
  }

  /* ---------- 发帖 ---------- */
  function bindComposer() {
    var form = $('#composer');
    var toggle = $('#composeToggle');
    if (!form || !toggle) return;

    toggle.addEventListener('click', function () {
      var willOpen = form.hidden;
      form.hidden = !willOpen;
      toggle.setAttribute('aria-expanded', String(willOpen));
      if (willOpen) {
        var author = $('#postAuthor');
        if (author && !author.value && window.GA_USER) author.value = window.GA_USER.name;
        $('#postTitle').focus();
      }
    });

    var cancel = $('#composeCancel');
    if (cancel) {
      cancel.addEventListener('click', function () {
        form.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
      });
    }

    var body = $('#postBody');
    var count = $('#composerCount');
    if (body && count) {
      body.addEventListener('input', function () {
        count.textContent = body.value.length + ' / 500';
      });
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      clearErrors();
      var author = $('#postAuthor').value.trim();
      var channel = $('#postChannel').value;
      var title = $('#postTitle').value.trim();
      var text = body.value.trim();
      var ok = true;

      ok = setErr('postAuthor', author.length < 2 || author.length > 16 ? '昵称需为 2–16 个字符' : '') && ok;
      ok = setErr('postChannel', channel ? '' : '请选择频道') && ok;
      ok = setErr('postTitle', title.length < 4 || title.length > 40 ? '标题需为 4–40 个字符' : '') && ok;
      ok = setErr('postBody', text.length < 10 || text.length > 500 ? '内容需为 10–500 个字符' : '') && ok;
      if (!ok) return;

      GA_API.post('/forum/threads', { author: author, channel: channel, title: title, body: text }).then(function () {
        state.channel = 'all';
        state.sort = 'new';
        state.q = '';
        $('#forumSearch').value = '';
        $$('#hubTabs button').forEach(function (b) {
          b.classList.toggle('is-active', b.dataset.sort === 'new');
          b.setAttribute('aria-selected', String(b.dataset.sort === 'new'));
        });
        form.reset();
        if (count) count.textContent = '0 / 500';
        form.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        toast('主题已发布');
        if (window.history.replaceState && window.location.search.indexOf('thread=') !== -1) {
          window.history.replaceState({}, '', 'forum.html');
        }
        loadThreads().then(renderList);
      }).catch(function (err) {
        if (err.field) setErr(err.field, err.message);
        toast(err.message || '发布失败，请重试', 'warn');
      });
    });
  }

  function bind() {
    var channels = $('#channelList');
    if (channels) {
      channels.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-channel]');
        if (!btn) return;
        state.channel = btn.dataset.channel;
        renderChannels();
        renderList();
      });
    }

    var tabs = $('#hubTabs');
    if (tabs) {
      tabs.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-sort]');
        if (!btn) return;
        state.sort = btn.dataset.sort;
        $$('button', tabs).forEach(function (b) {
          var on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', String(on));
        });
        renderList();
      });
    }

    var search = $('#forumSearch');
    if (search) {
      search.addEventListener('input', function () {
        state.q = search.value;
        renderList();
      });
    }

    window.addEventListener('popstate', route);
  }

  function route() {
    var params = new URLSearchParams(window.location.search);
    var id = params.get('thread');
    var composer = $('#composer');
    var toggle = $('#composeToggle');
    if (id) {
      if (composer) composer.hidden = true;
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
      renderDetail(id);
    } else {
      renderList();
    }
  }

  function boot() {
    var identity = $('#hubIdentity');
    function paintIdentity(user) {
      if (!identity) return;
      identity.textContent = user ? '已登录 · ' + user.name : '未登录 · 可直接发帖';
    }
    paintIdentity(window.GA_USER);
    document.addEventListener('ga:user', function (event) { paintIdentity(event.detail); });
    bindComposer();
    bind();
    loadThreads().then(route);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
