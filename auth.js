/* ============================================================
   GameAtlas — 登录 / 注册表单（服务端 MySQL + 会话 Cookie）
   ============================================================ */
(function () {
  'use strict';

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  function toast(msg, type) {
    if (window.GA && window.GA.toast) window.GA.toast(msg, type);
  }

  function fieldOf(input) {
    return input ? input.closest('.field') : null;
  }

  function setError(input, message) {
    if (!input) return;
    var field = fieldOf(input);
    var err = field ? $('.err', field) : null;
    if (!err) {
      var descId = input.getAttribute('aria-describedby');
      if (descId) err = document.getElementById(descId);
    }
    if (field) field.classList.toggle('has-error', Boolean(message));
    if (err) err.textContent = message || '';
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  function clearOnInput(input) {
    if (!input) return;
    var handler = function () { setError(input, ''); };
    input.addEventListener('input', handler);
    input.addEventListener('change', handler);
  }

  function bindPasswordToggles() {
    $$('[data-pw-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = document.getElementById(btn.getAttribute('data-pw-toggle'));
        if (!target) return;
        var show = target.type === 'password';
        target.type = show ? 'text' : 'password';
        btn.textContent = show ? '隐藏' : '显示';
        btn.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
      });
    });
  }

  var EMAIL_RE = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/;

  /* ============================================================
     一、登录页
     ============================================================ */
  (function initLogin() {
    var form = $('#loginForm');
    if (!form) return;

    var account = $('#loginAccount');
    var password = $('#loginPassword');
    var remember = $('#rememberMe');
    var submitBtn = $('#loginSubmit');

    [account, password].forEach(clearOnInput);
    bindPasswordToggles();

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = true;

      if (!account.value.trim()) {
        setError(account, '请输入邮箱或用户名');
        ok = false;
      } else {
        setError(account, '');
      }

      if (!password.value) {
        setError(password, '请输入登录密码');
        ok = false;
      } else if (password.value.length < 6) {
        setError(password, '密码长度不能少于 6 位');
        ok = false;
      } else {
        setError(password, '');
      }

      if (!ok) return;

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = '正在登录…';
      }

      window.GA_API.post('/auth/login', {
        account: account.value.trim(),
        password: password.value,
        remember: Boolean(remember && remember.checked)
      }).then(function () {
        if (submitBtn) submitBtn.textContent = '登录成功，正在跳转…';
        window.location.href = 'index.html?flash=login';
      }).catch(function (err) {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = '登录';
        }
        var target = err.field === 'loginPassword' ? password : account;
        setError(target, err.message || '登录失败，请重试');
        toast(err.message || '登录失败，请重试', 'warn');
      });
    });
  })();

  /* ============================================================
     二、注册页
     ============================================================ */
  (function initRegister() {
    var form = $('#registerForm');
    if (!form) return;

    var name = $('#regName');
    var email = $('#regEmail');
    var pw = $('#regPassword');
    var pw2 = $('#regPassword2');
    var agree = $('#agreeTerms');
    var meter = $('#pwMeter');
    var submitBtn = $('#registerSubmit');

    [name, email, pw, pw2].forEach(clearOnInput);
    bindPasswordToggles();

    function strength(value) {
      var score = 0;
      if (value.length >= 8) score += 1;
      if (/[a-z]/.test(value) && /[A-Z0-9]/.test(value)) score += 1;
      if (/[^A-Za-z0-9]/.test(value)) score += 1;
      if (value.length >= 12) score += 1;
      return score;
    }

    if (pw) {
      pw.addEventListener('input', function () {
        var level = strength(pw.value);
        if (!meter) return;
        if (!pw.value) {
          meter.removeAttribute('data-level');
        } else {
          meter.setAttribute('data-level', String(Math.max(1, level)));
        }
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = true;

      if (name.value.trim().length < 2 || name.value.trim().length > 12) {
        setError(name, '用户名需为 2-12 个字符');
        ok = false;
      } else if (!/^[\u4e00-\u9fa5A-Za-z0-9_]+$/.test(name.value.trim())) {
        setError(name, '仅支持中文、字母、数字与下划线');
        ok = false;
      } else {
        setError(name, '');
      }

      if (!EMAIL_RE.test(email.value.trim())) {
        setError(email, '请输入有效的邮箱地址，例如 name@example.com');
        ok = false;
      } else {
        setError(email, '');
      }

      if (pw.value.length < 8) {
        setError(pw, '密码至少 8 位，建议字母与数字混合');
        ok = false;
      } else if (strength(pw.value) < 2) {
        setError(pw, '密码过于简单，请混用字母、数字或符号');
        ok = false;
      } else {
        setError(pw, '');
      }

      if (!pw2.value) {
        setError(pw2, '请再次输入密码');
        ok = false;
      } else if (pw2.value !== pw.value) {
        setError(pw2, '两次输入的密码不一致');
        ok = false;
      } else {
        setError(pw2, '');
      }

      if (!agree.checked) {
        setError(agree, '请先阅读并同意用户协议与隐私说明');
        ok = false;
      } else {
        setError(agree, '');
      }

      if (!ok) return;

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = '正在创建账号…';
      }

      window.GA_API.post('/auth/register', {
        name: name.value.trim(),
        email: email.value.trim(),
        password: pw.value
      }).then(function () {
        if (submitBtn) submitBtn.textContent = '注册成功，正在为你登录…';
        window.location.href = 'index.html?flash=register';
      }).catch(function (err) {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = '注册';
        }
        var map = { regName: name, regEmail: email, regPassword: pw };
        setError(map[err.field] || email, err.message || '注册失败，请重试');
        toast(err.message || '注册失败，请重试', 'warn');
      });
    });
  })();
})();
