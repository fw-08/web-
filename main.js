/* ============================================================
   GameAtlas — 全站通用交互
   头部滚动态 / 移动导航 / 轮播 / 站内搜索 / 数字滚动 /
   滚动进场 / 图片灯箱 / 详情短评 / 返回顶部 / Toast
   ============================================================ */
(function () {
  'use strict';

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var GA = (window.GA = window.GA || {});

  /* ---------- 0. Toast ---------- */
  var toastEl = null;
  var toastTimer = null;

  GA.toast = function (message, type) {
    if (!toastEl) {
      toastEl = $('#toast');
    }
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.toggle('toast--warn', type === 'warn');
    toastEl.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastEl.classList.remove('is-visible');
    }, 2600);
  };

  /* ---------- 1. 头部滚动态 & 返回顶部 ---------- */
  var header = $('#siteHeader');
  var toTop = $('#toTop');

  function onScroll() {
    var y = window.pageYOffset || document.documentElement.scrollTop;
    if (header) header.classList.toggle('is-scrolled', y > 12);
    if (toTop) toTop.classList.toggle('is-visible', y > 620);
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (toTop) {
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  }

  /* ---------- 2. 移动端导航 ---------- */
  var navToggle = $('#navToggle');
  var mainNav = $('#mainNav');

  if (header && navToggle) {
    navToggle.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = header.classList.toggle('nav-open');
      navToggle.setAttribute('aria-expanded', String(open));
    });

    document.addEventListener('click', function (e) {
      if (!header.contains(e.target)) {
        header.classList.remove('nav-open');
        navToggle.setAttribute('aria-expanded', 'false');
      }
    });

    if (mainNav) {
      mainNav.addEventListener('click', function (e) {
        if (e.target.closest('a')) {
          header.classList.remove('nav-open');
          navToggle.setAttribute('aria-expanded', 'false');
        }
      });
    }
  }

  /* ---------- 3. 滚动进场 ---------- */
  var revealItems = $$('[data-reveal]');
  if ('IntersectionObserver' in window && revealItems.length) {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -30px' });
    revealItems.forEach(function (item) { revealObserver.observe(item); });

    // 兜底：无论是否进入视口，1.6 秒后都显示，避免内容长期不可见
    window.setTimeout(function () {
      revealItems.forEach(function (item) { item.classList.add('is-visible'); });
    }, 1600);
  } else {
    revealItems.forEach(function (item) { item.classList.add('is-visible'); });
  }

  /* ---------- 4. 数字滚动 ---------- */
  var counters = $$('[data-count]');

  function runCounter(el) {
    var target = parseFloat(el.getAttribute('data-count')) || 0;
    var decimals = (el.getAttribute('data-decimals') || '0') | 0;
    var suffix = el.getAttribute('data-suffix') || '';
    if (reduceMotion) {
      el.textContent = target.toFixed(decimals) + suffix;
      return;
    }
    var start = null;
    var duration = 1500;
    function step(ts) {
      if (!start) start = ts;
      var p = Math.min((ts - start) / duration, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = (target * eased).toFixed(decimals) + suffix;
      if (p < 1) window.requestAnimationFrame(step);
    }
    window.requestAnimationFrame(step);
  }

  if (counters.length) {
    if ('IntersectionObserver' in window) {
      var countObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            runCounter(entry.target);
            countObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.4 });
      counters.forEach(function (el) { countObserver.observe(el); });
    } else {
      counters.forEach(runCounter);
    }
  }

  /* ---------- 5. 首屏轮播 ---------- */
  (function initHero() {
    var hero = $('#hero');
    if (!hero) return;

    var slides = $$('.hero-slide', hero);
    var dots = $$('.hero-dot', hero);
    var copy = $('#heroCopy');
    var prevBtn = $('#heroPrev');
    var nextBtn = $('#heroNext');
    var data = (window.GA_DATA && window.GA_DATA.hero) || [];
    var current = 0;
    var timer = null;
    var firstRun = true;

    function applySlide(index) {
      var slide = slides[index];
      if (!slide) return;
      slides.forEach(function (s, i) {
        s.classList.toggle('is-active', i === index);
        s.setAttribute('aria-hidden', String(i !== index));
      });
      dots.forEach(function (d, i) {
        d.classList.toggle('is-active', i === index);
        d.setAttribute('aria-selected', String(i === index));
      });

      var info = data[index];
      if (!info || !copy) return;
      if (!firstRun) copy.classList.add('is-switching');
      window.setTimeout(function () {
        var kicker = $('#heroKicker', copy);
        var title = $('#heroTitle', copy);
        var cn = $('#heroCn', copy);
        var desc = $('#heroDesc', copy);
        var meta = $('#heroMeta', copy);
        var link = $('#heroLink', copy);
        var facts = $('#heroFacts', copy);

        if (kicker) kicker.textContent = info.kicker;
        if (title) title.textContent = info.title;
        if (cn) cn.textContent = info.cn;
        if (desc) desc.textContent = info.desc;
        if (meta) {
          meta.innerHTML = info.tags.map(function (tag) {
            return '<span class="chip' + (tag.gold ? ' chip--gold' : '') + '">' + tag.text + '</span>';
          }).join('');
        }
        if (link) link.setAttribute('href', info.url);
        if (facts) {
          facts.innerHTML = info.facts.map(function (f) {
            return '<div class="hero-fact"><b>' + f.value + '</b><span>' + f.label + '</span></div>';
          }).join('');
        }
        copy.classList.remove('is-switching');
        firstRun = false;
      }, reduceMotion || firstRun ? 0 : 220);
    }

    function go(index) {
      current = (index + slides.length) % slides.length;
      applySlide(current);
      restart();
    }

    function restart() {
      if (reduceMotion || slides.length < 2) return;
      window.clearInterval(timer);
      timer = window.setInterval(function () {
        go(current + 1);
      }, 8200);
    }

    dots.forEach(function (dot, i) {
      dot.addEventListener('click', function () { go(i); });
    });

    if (prevBtn) prevBtn.addEventListener('click', function () { go(current - 1); });
    if (nextBtn) nextBtn.addEventListener('click', function () { go(current + 1); });

    hero.addEventListener('mouseenter', function () { window.clearInterval(timer); });
    hero.addEventListener('mouseleave', restart);
    hero.addEventListener('focusin', function () { window.clearInterval(timer); });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if ($('.search-overlay.is-open') || $('.lightbox.is-open')) return;
      var rect = hero.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.4 && rect.bottom > 0) {
        go(current + (e.key === 'ArrowRight' ? 1 : -1));
      }
    });

    applySlide(0);
    restart();
  })();

  /* ---------- 6. 榜单速览 Tab ---------- */
  $$('[data-tabs]').forEach(function (wrap) {
    var buttons = $$('[data-tab]', wrap);
    var panels = $$('[data-panel]', wrap.closest('.container') || document);

    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-tab');
        buttons.forEach(function (b) {
          var on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', String(on));
        });
        panels.forEach(function (p) {
          p.classList.toggle('is-active', p.getAttribute('data-panel') === key);
        });
      });
    });
  });

  /* ---------- 7. 站内搜索 ---------- */
  (function initSearch() {
    var overlay = $('#searchOverlay');
    var toggle = $('#searchToggle');
    if (!overlay) return;

    var input = $('#searchInput');
    var results = $('#searchResults');
    var closeBtns = $$('[data-search-close]', overlay);
    var games = (window.GA_DATA && window.GA_DATA.games) || [];
    var lastFocus = null;

    var HOT = ['Minecraft', '黑神话', 'Rockstar', '任天堂', 'PUBG'];

    function open() {
      lastFocus = document.activeElement;
      overlay.classList.add('is-open');
      overlay.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      if (toggle) toggle.setAttribute('aria-expanded', 'true');
      window.setTimeout(function () {
        if (input) {
          input.value = '';
          input.focus();
          render('');
        }
      }, 120);
    }

    function close() {
      overlay.classList.remove('is-open');
      overlay.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    function labelOf(game) {
      var names = { sales: '销量', heat: '热度', indie: '独立' };
      var lists = game.lists || [];
      if (!lists.length) return '';
      return lists.map(function (item) {
        return (names[item.list] || item.list) + ' NO.' + item.rank;
      }).join(' · ');
    }

    function render(keyword) {
      if (!results) return;
      var q = keyword.trim().toLowerCase();

      if (!q) {
        results.innerHTML =
          '<p class="search-hint">输入游戏名、厂商或类型即可检索全部 ' + games.length + ' 款收录作品。<br>试试搜索：' +
          HOT.map(function (k) { return '<b>' + k + '</b>'; }).join(' · ') + '</p>';
        return;
      }

      var hits = games.filter(function (g) {
        var haystack = (g.name + ' ' + g.cn + ' ' + g.en + ' ' + g.dev + ' ' + g.genre + ' ' + (g.aliases || []).join(' ')).toLowerCase();
        return haystack.indexOf(q) !== -1;
      }).slice(0, 8);

      if (!hits.length) {
        results.innerHTML = '<p class="search-hint">没有找到与 “' + keyword.replace(/[<>]/g, '') + '” 相关的结果，换个关键词试试。</p>';
        return;
      }

      results.innerHTML = '<p class="search-group-title">找到 ' + hits.length + ' 个结果</p>' + hits.map(function (g) {
        return '<a class="search-item" href="' + g.url + '">' +
          '<img src="' + g.cover + '" alt="' + g.cn + ' 封面" loading="lazy">' +
          '<span class="si-body"><strong>' + g.cn + ' <span>' + g.en + '</span></strong>' +
          '<span>' + g.dev + ' · ' + g.genre + '</span></span>' +
          '<span class="si-rank">' + labelOf(g) + '</span>' +
          '</a>';
      }).join('');
    }

    if (toggle) toggle.addEventListener('click', open);
    closeBtns.forEach(function (btn) { btn.addEventListener('click', close); });
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) close();
    });
    if (input) {
      input.addEventListener('input', function () { render(input.value); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          var first = $('.search-item', results);
          if (first) window.location.href = first.getAttribute('href');
        }
      });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && overlay.classList.contains('is-open')) close();
      if (e.key === '/' && !overlay.classList.contains('is-open')) {
        var tag = (document.activeElement && document.activeElement.tagName) || '';
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          open();
        }
      }
    });
  })();

  /* ---------- 8. 图片灯箱 ---------- */
  (function initLightbox() {
    var box = $('#lightbox');
    var triggers = $$('[data-lightbox]');
    if (!box || !triggers.length) return;

    var img = $('#lightboxImg');
    var caption = $('#lightboxCaption');
    var btnPrev = $('#lightboxPrev');
    var btnNext = $('#lightboxNext');
    var closeBtn = $('#lightboxClose');
    var list = triggers.slice();
    var index = 0;

    function show(i) {
      index = (i + list.length) % list.length;
      var trigger = list[index];
      img.src = trigger.getAttribute('data-full') || trigger.getAttribute('src');
      var cap = trigger.getAttribute('data-caption') || '';
      caption.textContent = cap;
      box.classList.add('is-open');
      box.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
    }

    function close() {
      box.classList.remove('is-open');
      box.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }

    list.forEach(function (trigger, i) {
      var target = trigger.matches('img') ? trigger.closest('button') || trigger : trigger;
      target.addEventListener('click', function (e) {
        e.preventDefault();
        show(i);
      });
    });

    if (closeBtn) closeBtn.addEventListener('click', close);
    if (btnPrev) btnPrev.addEventListener('click', function () { show(index - 1); });
    if (btnNext) btnNext.addEventListener('click', function () { show(index + 1); });
    box.addEventListener('click', function (e) {
      if (e.target === box) close();
    });

    document.addEventListener('keydown', function (e) {
      if (!box.classList.contains('is-open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(index - 1);
      if (e.key === 'ArrowRight') show(index + 1);
    });
  })();

  /* ---------- 9. 详情页短评（localStorage） ---------- */
  (function initComments() {
    var form = $('#commentForm');
    var list = $('#commentList');
    if (!form || !list) return;

    var gameId = form.getAttribute('data-game') || 'game';

    function escapeHtml(str) {
      return String(str).replace(/[&<>"']/g, function (c) {
        return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
      });
    }

    function formatTime(value) {
      var d = new Date(value);
      if (isNaN(d.getTime())) return '';
      var pad = function (n) { return n < 10 ? '0' + n : String(n); };
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    }

    function render(items) {
      if (!items.length) {
        list.innerHTML = '<li class="comment-empty">还没有人留下短评，来写下第一条吧。</li>';
        return;
      }
      list.innerHTML = items.map(function (item) {
        return '<li class="comment-item">' +
          '<span class="avatar">' + escapeHtml(String(item.author).slice(0, 1)) + '</span>' +
          '<div><div class="c-head"><strong>' + escapeHtml(item.author) + '</strong><time>' + formatTime(item.createdAt) + '</time></div>' +
          '<p>' + escapeHtml(item.text) + '</p></div>' +
          '</li>';
      }).join('');
    }

    function load() {
      GA_API.get('/games/' + encodeURIComponent(gameId) + '/comments').then(function (data) {
        render(data.items || []);
      }).catch(function () {
        list.innerHTML = '<li class="comment-empty">短评加载失败，请确认服务端已启动。</li>';
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var nameInput = $('#commentName', form);
      var textInput = $('#commentText', form);
      var name = (nameInput.value || '').trim();
      var text = (textInput.value || '').trim();
      var nameErr = $('#commentNameErr', form);
      var textErr = $('#commentTextErr', form);
      var valid = true;

      if (name.length < 2 || name.length > 12) {
        nameErr.textContent = '昵称需为 2-12 个字符';
        valid = false;
      } else {
        nameErr.textContent = '';
      }
      if (text.length < 5) {
        textErr.textContent = '短评至少 5 个字符，说说你的真实体验吧';
        valid = false;
      } else {
        textErr.textContent = '';
      }
      if (!valid) return;

      GA_API.post('/games/' + encodeURIComponent(gameId) + '/comments', { name: name, text: text }).then(function () {
        textInput.value = '';
        GA.toast('短评已发布，已写入服务器数据库');
        load();
      }).catch(function (err) {
        if (err.field === 'commentText') {
          textErr.textContent = err.message;
        } else if (err.field === 'commentName') {
          nameErr.textContent = err.message;
        }
        GA.toast(err.message || '短评发布失败', 'warn');
      });
    });

    load();
  })();

  /* ---------- 10. 登录态展示（服务端会话） ---------- */
  (function renderAuthState() {
    var slot = $('#authSlot');
    if (!slot) return;

    function paint(user) {
      window.GA_USER = user || null;
      var safe = function (str) {
        return String(str).replace(/[&<>"']/g, function (c) {
          return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
        });
      };
      if (!user) {
        slot.innerHTML =
          '<a class="btn btn-ghost btn-sm" href="login.html">登录</a>' +
          '<a class="btn btn-primary btn-sm" href="register.html">注册</a>';
      } else {
        slot.innerHTML =
          '<span class="user-chip"><span class="avatar">' + safe(user.name.slice(0, 1).toUpperCase()) + '</span>' +
          '<span>' + safe(user.name) + '</span>' +
          '<button type="button" class="logout" id="logoutBtn">退出</button></span>';
        var headerEl = $('#siteHeader');
        if (headerEl) headerEl.classList.add('has-user');
        var logout = $('#logoutBtn');
        if (logout) {
          logout.addEventListener('click', function () {
            GA_API.post('/auth/logout').then(function () {
              GA.toast('已退出登录，下次再见');
              window.setTimeout(function () { window.location.reload(); }, 500);
            }).catch(function () {
              GA.toast('退出失败，请稍后重试', 'warn');
            });
          });
        }
      }
      document.dispatchEvent(new CustomEvent('ga:user', { detail: window.GA_USER }));
    }

    GA_API.get('/auth/me').then(function (data) {
      paint(data.user);
    }).catch(function () {
      paint(null);
    });
  })();

  /* ---------- 12. 站内公告（服务端发布） ---------- */
  (function announcement() {
    GA_API.get('/announcement').then(function (data) {
      var info = data.announcement;
      if (!info || !info.text) return;
      var dismissed = null;
      try { dismissed = window.localStorage.getItem('ga_announcement_dismissed'); } catch (err) { dismissed = null; }
      if (dismissed === String(info.id)) return;

      var header = document.getElementById('siteHeader');
      if (!header) return;
      var bar = document.createElement('div');
      bar.className = 'site-notice ' + (info.type || 'info');
      bar.setAttribute('role', 'status');
      bar.innerHTML = '<div class="container"><span class="notice-label">公告</span><p></p>' +
        '<button type="button" aria-label="关闭公告">关闭</button></div>';
      bar.querySelector('p').textContent = info.text;
      bar.querySelector('button').addEventListener('click', function () {
        try { window.localStorage.setItem('ga_announcement_dismissed', String(info.id)); } catch (e) { /* ignore */ }
        bar.remove();
      });
      header.insertAdjacentElement('afterend', bar);
    }).catch(function () { /* 服务端不可用时静默 */ });
  })();

  /* ---------- 11. 首页提示（注册 / 登录成功跳转） ---------- */
  (function flashFromQuery() {
    var params = new URLSearchParams(window.location.search);
    var flag = params.get('flash');
    if (!flag) return;
    var message = {
      login: '登录成功，欢迎回到 GameAtlas',
      register: '注册成功，已为你自动登录'
    }[flag];
    if (message) {
      GA.toast(message);
      if (window.history.replaceState) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  })();
})();
