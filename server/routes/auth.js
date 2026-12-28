/* GameAtlas — 用户注册 / 登录 / 会话 */
'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const { query } = require('../db');
const { createSession, destroySession, publicUser, asyncHandler } = require('../lib/auth');

const router = express.Router();
const NAME_RE = /^[\u4e00-\u9fa5A-Za-z0-9_]{2,12}$/;
const EMAIL_RE = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/;

router.post('/register', asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (!NAME_RE.test(name)) {
    return res.status(400).json({ error: '用户名需为 2-12 个中文、字母、数字或下划线', field: 'regName' });
  }
  if (!EMAIL_RE.test(email)) {
    return res.status(400).json({ error: '请输入有效的邮箱地址', field: 'regEmail' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: '密码至少 8 位', field: 'regPassword' });
  }

  const emailTaken = await query('SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1', [email]);
  if (emailTaken.length) {
    return res.status(409).json({ error: '该邮箱已注册，请直接登录', field: 'regEmail' });
  }
  const nameTaken = await query('SELECT id FROM users WHERE LOWER(name) = ? LIMIT 1', [name.toLowerCase()]);
  if (nameTaken.length) {
    return res.status(409).json({ error: '该用户名已被使用，请换一个', field: 'regName' });
  }

  const hash = await bcrypt.hash(password, 10);
  const result = await query(
    'INSERT INTO users (name, email, password_hash, is_admin) VALUES (?, ?, ?, 0)',
    [name, email, hash]
  );
  await createSession(res, result.insertId, Number(process.env.SESSION_DAYS || 7));
  const rows = await query('SELECT id, name, email, is_admin FROM users WHERE id = ?', [result.insertId]);
  res.status(201).json({ user: publicUser({
    id: rows[0].id, name: rows[0].name, email: rows[0].email, isAdmin: Boolean(rows[0].is_admin)
  }) });
}));

router.post('/login', asyncHandler(async (req, res) => {
  const account = String(req.body.account || '').trim();
  const password = String(req.body.password || '');
  const remember = Boolean(req.body.remember);

  if (!account || !password) {
    return res.status(400).json({ error: '请输入账号与密码' });
  }

  const rows = await query(
    'SELECT id, name, email, password_hash, is_admin FROM users ' +
    'WHERE LOWER(email) = ? OR LOWER(name) = ? LIMIT 1',
    [account.toLowerCase(), account.toLowerCase()]
  );
  if (!rows.length) {
    return res.status(401).json({ error: '账号不存在，请先注册', field: 'loginAccount' });
  }
  const user = rows[0];
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) {
    return res.status(401).json({ error: '密码不正确，请重新输入', field: 'loginPassword' });
  }

  await createSession(res, user.id, remember ? Number(process.env.SESSION_DAYS || 7) : 0);
  res.json({ user: publicUser({ id: user.id, name: user.name, email: user.email, isAdmin: Boolean(user.is_admin) }) });
}));

router.post('/logout', asyncHandler(async (req, res) => {
  await destroySession(req, res);
  res.json({ ok: true });
}));

router.get('/me', (req, res) => {
  res.json({ user: publicUser(req.user) });
});

module.exports = router;
