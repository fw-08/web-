/* ============================================================
   GameAtlas — 管理后台（Node.js + MySQL 服务端）
   ============================================================ */
(function () {
  'use strict';

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmt(value) {
    if (!value) return '—';
    var d = new Date(value);
    if (isNaN(d.getTime())) return '—';
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function toast(msg) {
    var el = $('#adminToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-on');
    window.clearTimeout(toast._timer);
    toast._timer = window.setTimeout(function () { el.classList.remove('is-on'); }, 2200);
  }

  var games = (window.GA_DATA && window.GA_DATA.games) || [];
  var data = { threads: [], comments: [], board: [], users: [], announcements: [], stats: null };

  function gameNameBySlug(slug) {
    for (var i = 0; i < games.length; i++) {
      var cover = games[i].cover || '';
      var match = cover.match(/img\/posters\/([a-z0-9]+)-cover\./i);
      if (match && match[1] === slug) return games[i].name;
    }
    return slug;
  }

  var CHANNEL_NAMES = { chat: '综合讨论', guide: '攻略互助', news: '版本情报', squad: '联机招募' };

  /* ---------- 概览 ---------- */
  function renderOverview() {
    var stats = data.stats;
    if (!stats) return;
    $('#statGames').textContent = games.length;
    $('#statThreads').textContent = stats.counts.threads;
    $('#statReplies').textContent = stats.counts.replies;
    $('#statComments').textContent = stats.counts.comments;
    $('#statBoard').textContent = stats.counts.board;
    $('#statUsers').textContent = stats.counts.users;

    var box = $('#recentList');
    if (box) {
      box.innerHTML = (stats.recent || []).map(function (item) {
        return '<div class="announce-item"><span class="dot info"></span>' +
          '<span><b style="font-weight:600;">' + esc(item.type) + '</b> · ' + esc(item.who) + '：' +
          esc(String(item.text).slice(0, 42)) + (String(item.text).length > 42 ? '…' : '') + '</span>' +
          '<time>' + fmt(item.ts) + '</time></div>';
      }).join('') || '<div class="hub-empty">暂无社区内容。</div>';
    }

    var storage = $('#storageInfo');
    if (storage) {
      storage.innerHTML =
        '<div class="announce-item"><span class="dot success"></span><span>MySQL 数据库：' + esc(stats.database) + ' · 连接正常</span><time>utf8mb4</time></div>' +
        '<div class="announce-item"><span class="dot info"></span><span>论坛：' + stats.counts.threads + ' 个主题 / ' + stats.counts.replies + ' 条回复</span><time>forum_threads</time></div>' +
        '<div class="announce-item"><span class="dot info"></span><span>短评 ' + stats.counts.comments + ' 条 · 留言 ' + stats.counts.board + ' 条</span><time>comments / board_messages</time></div>' +
        '<div class="announce-item"><span class="dot warn"></span><span>生效中的公告：' + stats.counts.announcements + ' 条</span><time>announcements</time></div>';
    }
  }

  /* ---------- 表格 ---------- */
  function renderForum() {
    var box = $('#forumTable');
    if (!box) return;
    $('#countForum').textContent = data.threads.length;
    if (!data.threads.length) {
      box.innerHTML = '<div class="hub-empty">数据库里还没有论坛主题。</div>';
      return;
    }
    var rows = data.threads.map(function (t) {
      return '<tr>' +
        '<td class="cell-title"><b style="font-weight:600;">' + esc(t.title) + '</b>' +
          '<div class="cell-dim">' + esc(CHANNEL_NAMES[t.channel] || t.channel) + '</div></td>' +
        '<td>' + esc(t.author) + '<div class="cell-dim">' + fmt(t.createdAt) + '</div></td>' +
        '<td>' + t.replyCount + ' / ' + t.likes + '</td>' +
        '<td>' + (t.pinned ? '<span class="badge-pin">置顶</span>' : '') + (t.locked ? ' <span class="badge-lock">锁定</span>' : '') + '</td>' +
        '<td><div class="row-actions">' +
          '<button type="button" class="mini-btn' + (t.pinned ? ' on' : '') + '" data-act="pin" data-id="' + t.id + '">' + (t.pinned ? '取消置顶' : '置顶') + '</button>' +
          '<button type="button" class="mini-btn' + (t.locked ? ' on' : '') + '" data-act="lock" data-id="' + t.id + '">' + (t.locked ? '解锁' : '锁定') + '</button>' +
          '<button type="button" class="mini-btn danger" data-act="del" data-id="' + t.id + '">删除</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');
    box.innerHTML = '<div class="table-wrap"><table class="admin-table"><thead><tr>' +
      '<th>主题 / 频道</th><th>作者 / 时间</th><th>回复 / 点赞</th><th>状态</th><th>操作</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function renderComments() {
    var box = $('#commentsTable');
    if (!box) return;
    $('#countComments').textContent = data.comments.length;
    if (!data.comments.length) {
      box.innerHTML = '<div class="hub-empty">数据库里还没有玩家短评。</div>';
      return;
    }
    var rows = data.comments.map(function (c) {
      return '<tr>' +
        '<td>' + esc(gameNameBySlug(c.gameSlug)) + '</td>' +
        '<td>' + esc(c.author) + '<div class="cell-dim">' + fmt(c.createdAt) + '</div></td>' +
        '<td class="cell-title">' + esc(c.text) + '</td>' +
        '<td><button type="button" class="mini-btn danger" data-comment-id="' + c.id + '">删除</button></td>' +
      '</tr>';
    }).join('');
    box.innerHTML = '<div class="table-wrap"><table class="admin-table"><thead><tr>' +
      '<th>游戏</th><th>玩家 / 时间</th><th>短评内容</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function renderBoard() {
    var box = $('#boardTable');
    if (!box) return;
    $('#countBoard').textContent = data.board.length;
    if (!data.board.length) {
      box.innerHTML = '<div class="hub-empty">数据库里还没有留言。</div>';
      return;
    }
    var rows = data.board.map(function (b) {
      return '<tr>' +
        '<td>' + esc(b.name) + '<div class="cell-dim">' + esc(b.email) + '</div></td>' +
        '<td class="cell-title">' + esc(b.text) + '<div class="cell-dim">' + fmt(b.createdAt) + '</div></td>' +
        '<td><button type="button" class="mini-btn danger" data-board-id="' + b.id + '">删除</button></td>' +
      '</tr>';
    }).join('');
    box.innerHTML = '<div class="table-wrap"><table class="admin-table"><thead><tr>' +
      '<th>留言者</th><th>内容</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function renderUsers() {
    var box = $('#usersTable');
    if (!box) return;
    $('#countUsers').textContent = data.users.length;
    if (!data.users.length) {
      box.innerHTML = '<div class="hub-empty">还没有注册账号。</div>';
      return;
    }
    var rows = data.users.map(function (u) {
      return '<tr>' +
        '<td>' + esc(u.name) + (u.isAdmin ? ' <span class="badge-pin">管理员</span>' : '') + '</td>' +
        '<td>' + esc(u.email) + '</td>' +
        '<td class="cell-dim">' + fmt(u.createdAt) + '</td>' +
        '<td><button type="button" class="mini-btn danger" data-user-id="' + u.id + '">删除账号</button></td>' +
      '</tr>';
    }).join('');
    box.innerHTML = '<div class="table-wrap"><table class="admin-table"><thead><tr>' +
      '<th>昵称</th><th>邮箱</th><th>注册时间</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function renderAnnounce() {
    var box = $('#announceList');
    if (!box) return;
    if (!data.announcements.length) {
      box.innerHTML = '<div class="hub-empty">当前没有公告，发布后会出现在全站顶部。</div>';
      return;
    }
    box.innerHTML = data.announcements.map(function (item) {
      return '<div class="announce-item"><span class="dot ' + esc(item.type) + '"></span>' +
        '<span>' + esc(item.text) + '</span><time>' + fmt(item.createdAt) + '</time>' +
        '<button type="button" class="mini-btn danger" data-announce-id="' + item.id + '" style="margin-left:10px;">删除</button></div>';
    }).join('');
  }

  /* ---------- 加载 ---------- */
  function loadAll() {
    return Promise.all([
      window.GA_API.get('/admin/stats'),
      window.GA_API.get('/admin/threads'),
      window.GA_API.get('/admin/comments'),
      window.GA_API.get('/admin/board'),
      window.GA_API.get('/admin/users'),
      window.GA_API.get('/admin/announcements')
    ]).then(function (results) {
      data.stats = results[0];
      data.threads = results[1].items || [];
      data.comments = results[2].items || [];
      data.board = results[3].items || [];
      data.users = results[4].items || [];
      data.announcements = results[5].items || [];
      renderOverview();
      renderForum();
      renderComments();
      renderBoard();
      renderUsers();
      renderAnnounce();
    }).catch(function (err) {
      if (err.status === 401) {
        showGate();
        return;
      }
      toast(err.message || '数据加载失败');
    });
  }

  /* ---------- 操作 ---------- */
  function forumAction(act, id) {
    var thread = null;
    data.threads.forEach(function (t) { if (String(t.id) === String(id)) thread = t; });
    if (!thread) return;
    var task = null;
    if (act === 'pin') task = window.GA_API.patch('/admin/threads/' + id, { pinned: !thread.pinned });
    if (act === 'lock') task = window.GA_API.patch('/admin/threads/' + id, { locked: !thread.locked });
    if (act === 'del') {
      if (!window.confirm('确定删除主题《' + thread.title + '》？该操作会同时删除其回复。')) return;
      task = window.GA_API.del('/admin/threads/' + id);
    }
    if (!task) return;
    task.then(function () {
      toast(act === 'pin' ? '置顶状态已更新' : act === 'lock' ? '锁定状态已更新' : '主题已删除');
      loadAll();
    }).catch(function (err) { toast(err.message || '操作失败'); });
  }

  /* ---------- 榜单管理 ---------- */
  var rankList = 'sales';
  var rankData = { items: [], available: [] };
  var rankEditing = null;

  function loadRanks(listKey) {
    rankList = listKey;
    window.GA_API.get('/admin/rankings/' + listKey).then(function (data) {
      rankData = data;
      renderRankTable();
      renderRankAdd();
    }).catch(function (err) { toast(err.message || '榜单加载失败'); });
  }

  function renderRankTable() {
    var box = $('#rankingAdminTable');
    if (!box) return;
    if (!rankData.items.length) {
      box.innerHTML = '<div class="hub-empty">该榜单还没有条目。</div>';
      return;
    }
    var rows = rankData.items.map(function (item) {
      var g = item.game;
      return '<tr>' +
        '<td><b style="font-family:var(--font-display);">' + String(item.rank).padStart(2, '0') + '</b></td>' +
        '<td class="cell-title"><b style="font-weight:600;">' + esc(g.name) + '</b>' +
          '<div class="cell-dim">' + esc(g.dev) + ' · ' + esc(g.genre) + '</div></td>' +
        '<td>' + esc(item.value) + '<div class="cell-dim">' + esc(item.metric) + '</div></td>' +
        '<td>' + g.score + '</td>' +
        '<td><div class="row-actions">' +
          '<button type="button" class="mini-btn" data-rank-move="up" data-rank-id="' + item.rankingId + '">上移</button>' +
          '<button type="button" class="mini-btn" data-rank-move="down" data-rank-id="' + item.rankingId + '">下移</button>' +
          '<button type="button" class="mini-btn" data-rank-edit="' + item.rankingId + '">编辑</button>' +
          '<button type="button" class="mini-btn danger" data-rank-del="' + item.rankingId + '">移出</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');
    box.innerHTML = '<div class="table-wrap"><table class="admin-table"><thead><tr>' +
      '<th>名次</th><th>游戏</th><th>榜单数值</th><th>评分</th><th>操作</th></tr></thead><tbody>' +
      rows + '</tbody></table></div>';
  }

  function renderRankAdd() {
    var select = $('#rankAddGame');
    if (!select) return;
    select.innerHTML = rankData.available.length
      ? rankData.available.map(function (g) {
        return '<option value="' + g.id + '">' + esc(g.name) + '（' + g.score + ' 分）</option>';
      }).join('')
      : '<option value="">该榜单已收录全部游戏</option>';
  }

  function openRankEditor(rankingId) {
    var item = null;
    rankData.items.forEach(function (row) { if (row.rankingId === rankingId) item = row; });
    if (!item) return;
    rankEditing = item;
    $('#rankEditName').textContent = item.game.name;
    $('#rankEditGameName').value = item.game.name;
    $('#rankEditDev').value = item.game.dev;
    $('#rankEditGenre').value = item.game.genre;
    $('#rankEditScore').value = item.game.score;
    $('#rankEditValue').value = item.value;
    $('#rankEditMetric').value = item.metric;
    $('#rankEditCover').value = item.game.cover;
    $('#rankEditor').hidden = false;
    $('#rankEditor').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function bindRankings() {
    var tabs = $('#rankListTabs');
    if (tabs) {
      tabs.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-rank-list]');
        if (!btn) return;
        Array.prototype.forEach.call(tabs.querySelectorAll('button'), function (b) {
          b.classList.toggle('is-active', b === btn);
        });
        $('#rankEditor').hidden = true;
        loadRanks(btn.dataset.rankList);
      });
    }

    var table = $('#rankingAdminTable');
    if (table) {
      table.addEventListener('click', function (event) {
        var move = event.target.closest('[data-rank-move]');
        var edit = event.target.closest('[data-rank-edit]');
        var del = event.target.closest('[data-rank-del]');

        if (move) {
          window.GA_API.post('/admin/rankings/' + move.dataset.rankId + '/move', { dir: move.dataset.rankMove })
            .then(function () { loadRanks(rankList); })
            .catch(function (err) { toast(err.message || '调整失败'); });
        }
        if (edit) openRankEditor(Number(edit.dataset.rankEdit));
        if (del) {
          if (!window.confirm('确定把该游戏移出当前榜单？')) return;
          window.GA_API.del('/admin/rankings/' + del.dataset.rankDel).then(function () {
            toast('已移出榜单');
            loadRanks(rankList);
          }).catch(function (err) { toast(err.message || '操作失败'); });
        }
      });
    }

    var save = $('#rankSaveBtn');
    if (save) {
      save.addEventListener('click', function () {
        if (!rankEditing) return;
        var payload = {
          name: $('#rankEditGameName').value.trim(),
          dev: $('#rankEditDev').value.trim(),
          genre: $('#rankEditGenre').value.trim(),
          score: Number($('#rankEditScore').value),
          cover: $('#rankEditCover').value.trim()
        };
        if (!payload.name) { toast('游戏名称不能为空'); return; }
        Promise.all([
          window.GA_API.patch('/admin/games/' + rankEditing.game.id, payload),
          window.GA_API.patch('/admin/rankings/' + rankEditing.rankingId, {
            value: $('#rankEditValue').value.trim(),
            metric: $('#rankEditMetric').value.trim()
          })
        ]).then(function () {
          toast('榜单与游戏信息已更新');
          $('#rankEditor').hidden = true;
          loadRanks(rankList);
        }).catch(function (err) { toast(err.message || '保存失败'); });
      });
    }

    var cancel = $('#rankCancelBtn');
    if (cancel) {
      cancel.addEventListener('click', function () { $('#rankEditor').hidden = true; });
    }

    var addBtn = $('#rankAddBtn');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        var gameId = Number($('#rankAddGame').value);
        if (!gameId) { toast('没有可加入的游戏'); return; }
        window.GA_API.post('/admin/rankings', {
          list: rankList, gameId: gameId,
          value: $('#rankAddValue').value.trim(), metric: $('#rankAddMetric').value.trim() || '榜单数据'
        }).then(function () {
          toast('已加入榜单末尾');
          $('#rankAddValue').value = '';
          $('#rankAddMetric').value = '';
          loadRanks(rankList);
        }).catch(function (err) { toast(err.message || '加入失败'); });
      });
    }
  }

  /* ---------- 游戏文案（富文本） ---------- */
  var copyReady = false;
  var copyGames = [];
  var copyCurrent = null;
  var lastRte = null;

  function addFeatureRow(feature) {
    var box = $('#copyFeatures');
    if (!box) return;
    var row = document.createElement('div');
    row.className = 'feature-edit';
    row.setAttribute('data-feature', '');
    row.innerHTML =
      '<div class="feature-edit-head">' +
        '<div class="field"><label>特色标题</label><input type="text" class="feature-title" maxlength="30" placeholder="例如：无边界世界"></div>' +
        '<button type="button" class="mini-btn danger" data-feature-remove>删除</button>' +
      '</div>' +
      '<div class="rte rte--sm feature-text" contenteditable="true" data-placeholder="特色说明，支持加粗与列表"></div>';
    row.querySelector('.feature-title').value = feature.title || '';
    row.querySelector('.feature-text').innerHTML = feature.text || '';
    box.appendChild(row);
  }

  function renderFeatures(list) {
    var box = $('#copyFeatures');
    if (!box) return;
    box.innerHTML = '';
    var items = (list && list.length) ? list : [{ title: '', text: '' }];
    items.forEach(addFeatureRow);
  }

  function loadCopy(slug) {
    return window.GA_API.get('/games/' + encodeURIComponent(slug)).then(function (data) {
      copyCurrent = data.game;
      $('#copyIntro').innerHTML = data.game.intro || '';
      renderFeatures(data.game.features);
      $('#copyStatus').textContent = '当前编辑：' + data.game.name;
    }).catch(function (err) { toast(err.message || '文案加载失败'); });
  }

  function initCopy() {
    copyReady = true;
    var select = $('#copyGame');
    if (!select) return;

    window.GA_API.get('/admin/games').then(function (data) {
      copyGames = data.items || [];
      select.innerHTML = copyGames.map(function (g) {
        return '<option value="' + esc(g.slug) + '">' + esc(g.name) + '</option>';
      }).join('');
      if (copyGames.length) loadCopy(copyGames[0].slug);
    }).catch(function (err) { toast(err.message || '游戏列表加载失败'); });

    select.addEventListener('change', function () { loadCopy(select.value); });

    document.addEventListener('focusin', function (event) {
      if (event.target.classList && event.target.classList.contains('rte')) lastRte = event.target;
    });

    var toolbar = $('#introToolbar');
    if (toolbar) {
      toolbar.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-cmd]');
        if (!btn) return;
        if (!lastRte || !lastRte.isContentEditable) return;
        lastRte.focus();
        document.execCommand(btn.dataset.cmd, false, null);
      });
    }

    var add = $('#copyFeatureAdd');
    if (add) {
      add.addEventListener('click', function () {
        if (document.querySelectorAll('#copyFeatures [data-feature]').length >= 8) {
          toast('核心特色最多 8 条');
          return;
        }
        addFeatureRow({ title: '', text: '' });
      });
    }

    var features = $('#copyFeatures');
    if (features) {
      features.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-feature-remove]');
        if (!btn) return;
        btn.closest('[data-feature]').remove();
      });
    }

    var save = $('#copySaveBtn');
    if (save) {
      save.addEventListener('click', function () {
        if (!copyCurrent) return;
        var rows = Array.prototype.slice.call(document.querySelectorAll('#copyFeatures [data-feature]'));
        var payloadFeatures = rows.map(function (row) {
          return {
            title: row.querySelector('.feature-title').value.trim(),
            text: row.querySelector('.feature-text').innerHTML.trim()
          };
        });
        var intro = $('#copyIntro').innerHTML.trim();
        if (!intro) { toast('游戏简介不能为空'); return; }
        window.GA_API.patch('/admin/games/' + copyCurrent.id, { intro: intro, features: payloadFeatures })
          .then(function () {
            toast('文案已保存，详情页刷新后生效');
            $('#copyStatus').textContent = '已保存：' + copyCurrent.name;
          }).catch(function (err) { toast(err.message || '保存失败'); });
      });
    }
  }

  /* ---------- 导航 ---------- */
  var TITLES = {
    overview: ['数据概览', 'MySQL 中的站点与社区数据'],
    rankings: ['榜单管理', '调整名次、榜单数值与游戏信息'],
    copy: ['游戏文案', '富文本编辑游戏简介与核心特色'],
    forum: ['论坛管理', '置顶、锁定或删除玩家发帖'],
    comments: ['游戏短评', '逐条审核并删除不合规短评'],
    board: ['留言板', '管理关于页的站内留言'],
    users: ['注册用户', '查看并管理服务端账号'],
    announce: ['站内公告', '发布全站可见的公告条'],
    data: ['数据工具', '导出与清理数据库内容']
  };

  function bindNav() {
    var nav = $('#adminNav');
    if (!nav) return;
    nav.addEventListener('click', function (event) {
      var btn = event.target.closest('[data-section]');
      if (!btn) return;
      var section = btn.dataset.section;
      $$('button', nav).forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      $$('.admin-section').forEach(function (panel) {
        panel.classList.toggle('is-active', panel.dataset.panel === section);
      });
      var title = TITLES[section] || ['管理', ''];
      $('#adminTitle').textContent = title[0];
      $('#adminSub').textContent = title[1];
      if (section === 'overview' || section === 'data') loadAll();
      if (section === 'rankings') loadRanks(rankList);
      if (section === 'copy' && !copyReady) initCopy();
    });
  }

  function bindActions() {
    var refresh = $('#adminRefresh');
    if (refresh) refresh.addEventListener('click', function () { loadAll(); toast('数据已刷新'); });

    var forumTable = $('#forumTable');
    if (forumTable) {
      forumTable.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-act]');
        if (btn) forumAction(btn.dataset.act, btn.dataset.id);
      });
    }

    var commentsTable = $('#commentsTable');
    if (commentsTable) {
      commentsTable.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-comment-id]');
        if (!btn) return;
        if (!window.confirm('确定删除这条短评？')) return;
        window.GA_API.del('/admin/comments/' + btn.dataset.commentId).then(function () {
          toast('短评已删除');
          loadAll();
        }).catch(function (err) { toast(err.message || '删除失败'); });
      });
    }

    var boardTable = $('#boardTable');
    if (boardTable) {
      boardTable.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-board-id]');
        if (!btn) return;
        if (!window.confirm('确定删除这条留言？')) return;
        window.GA_API.del('/admin/board/' + btn.dataset.boardId).then(function () {
          toast('留言已删除');
          loadAll();
        }).catch(function (err) { toast(err.message || '删除失败'); });
      });
    }

    var usersTable = $('#usersTable');
    if (usersTable) {
      usersTable.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-user-id]');
        if (!btn) return;
        if (!window.confirm('确定删除该账号？该账号的登录会话会一并失效。')) return;
        window.GA_API.del('/admin/users/' + btn.dataset.userId).then(function () {
          toast('账号已删除');
          loadAll();
        }).catch(function (err) { toast(err.message || '删除失败'); });
      });
    }

    var announceList = $('#announceList');
    if (announceList) {
      announceList.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-announce-id]');
        if (!btn) return;
        window.GA_API.del('/admin/announcements/' + btn.dataset.announceId).then(function () {
          toast('公告已删除');
          loadAll();
        }).catch(function (err) { toast(err.message || '删除失败'); });
      });
    }

    var announceForm = $('#announceForm');
    if (announceForm) {
      announceForm.addEventListener('submit', function (event) {
        event.preventDefault();
        var text = $('#announceText').value.trim();
        var err = $('[data-err-for="announceText"]');
        if (text.length < 4 || text.length > 80) {
          if (err) err.textContent = '公告需为 4–80 个字符';
          return;
        }
        if (err) err.textContent = '';
        window.GA_API.post('/admin/announcements', { text: text, type: $('#announceType').value }).then(function () {
          $('#announceText').value = '';
          toast('公告已发布，全站生效');
          loadAll();
        }).catch(function (e) { toast(e.message || '发布失败'); });
      });
    }

    var exportBtn = $('#exportJson');
    if (exportBtn) {
      exportBtn.addEventListener('click', function () {
        window.location.href = '/api/admin/export';
        toast('正在导出数据库内容');
      });
    }

    var clearBtn = $('#clearContent');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        if (!window.confirm('确定清理论坛、短评、留言与公告？账号与榜单数据会保留，操作不可恢复。')) return;
        window.GA_API.del('/admin/content').then(function () {
          toast('社区内容已清理');
          loadAll();
        }).catch(function (err) { toast(err.message || '清理失败'); });
      });
    }
  }

  /* ---------- 登录门禁 ---------- */
  function showGate() {
    $('#adminGate').hidden = false;
    $('#adminShell').hidden = true;
    try { $('#gateErr').textContent = ''; } catch (err) { /* ignore */ }
  }

  function enterAdmin() {
    $('#adminGate').hidden = true;
    $('#adminShell').hidden = false;
    loadAll();
  }

  function bindGate() {
    var form = $('#gateForm');
    var logout = $('#adminLogout');

    window.GA_API.get('/admin/me').then(enterAdmin).catch(showGate);

    if (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        var account = $('#adminUser').value.trim();
        var password = $('#adminPass').value;
        var err = $('#gateErr');
        if (!account || !password) {
          if (err) err.textContent = '请输入管理员账号与密码';
          return;
        }
        window.GA_API.post('/admin/login', { account: account, password: password }).then(function () {
          if (err) err.textContent = '';
          enterAdmin();
          toast('欢迎回来，管理员');
        }).catch(function (e) {
          if (err) err.textContent = e.message || '登录失败';
        });
      });
    }

    if (logout) {
      logout.addEventListener('click', function () {
        window.GA_API.post('/admin/logout').then(function () {
          $('#adminPass').value = '';
          showGate();
          toast('已退出后台');
        }).catch(function () { toast('退出失败'); });
      });
    }
  }

  bindNav();
  bindActions();
  bindRankings();
  bindGate();
})();
