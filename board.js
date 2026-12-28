/* ============================================================
   GameAtlas — 关于页留言板（服务端 MySQL）
   ============================================================ */
(function () {
  'use strict';

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var form = $('#boardForm');
  var list = $('#boardList');
  if (!form || !list) return;

  var EMAIL_RE = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/;

  function toast(msg, type) {
    if (window.GA && window.GA.toast) window.GA.toast(msg, type);
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function formatDate(value) {
    var d = new Date(value);
    if (isNaN(d.getTime())) return '';
    var pad = function (n) { return n < 10 ? '0' + n : String(n); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function render(items) {
    if (!items || !items.length) {
      list.innerHTML = '<p class="board-empty">还没有留言，来写下第一条建议吧。</p>';
      return;
    }
    list.innerHTML = items.map(function (item) {
      return '<article class="board-item">' +
        '<div class="b-head"><strong>' + escapeHtml(item.name) + '</strong>' +
        '<time>' + formatDate(item.createdAt) + '</time>' +
        '<span class="chip chip--accent">站内留言</span></div>' +
        '<p>' + escapeHtml(item.text) + '</p>' +
        '</article>';
    }).join('');
  }

  function load() {
    window.GA_API.get('/board').then(function (data) {
      render(data.items);
    }).catch(function () {
      list.innerHTML = '<p class="board-empty">留言加载失败，请确认服务端已启动。</p>';
    });
  }

  function setError(input, errId, message) {
    var field = input.closest('.field');
    if (field) field.classList.toggle('has-error', Boolean(message));
    var err = document.getElementById(errId);
    if (err) err.textContent = message || '';
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  var name = $('#boardName');
  var email = $('#boardEmail');
  var message = $('#boardMessage');

  [name, email, message].forEach(function (input) {
    if (!input) return;
    input.addEventListener('input', function () {
      var map = { boardName: 'errBoardName', boardEmail: 'errBoardEmail', boardMessage: 'errBoardMessage' };
      setError(input, map[input.id], '');
    });
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var ok = true;

    if (!name.value.trim() || name.value.trim().length < 2) {
      setError(name, 'errBoardName', '昵称至少 2 个字符');
      ok = false;
    } else {
      setError(name, 'errBoardName', '');
    }

    if (!EMAIL_RE.test(email.value.trim())) {
      setError(email, 'errBoardEmail', '请输入有效的邮箱地址');
      ok = false;
    } else {
      setError(email, 'errBoardEmail', '');
    }

    if (message.value.trim().length < 10) {
      setError(message, 'errBoardMessage', '留言至少 10 个字符，这样我们才能更好地回应你');
      ok = false;
    } else {
      setError(message, 'errBoardMessage', '');
    }

    if (!ok) return;

    window.GA_API.post('/board', {
      name: name.value.trim(), email: email.value.trim(), message: message.value.trim()
    }).then(function () {
      message.value = '';
      toast('留言已提交，已写入服务器数据库');
      load();
    }).catch(function (err) {
      toast(err.message || '留言提交失败', 'warn');
    });
  });

  load();
})();
