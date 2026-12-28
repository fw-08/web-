/* GameAtlas — 会话与权限 */
'use strict';

const crypto = require('crypto');
const { query } = require('../db');

const COOKIE = 'ga_sid';

function asyncHandler(fn) {
  return function (req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

async function createSession(res, userId, days) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + (days || 7) * 86400000);
  await query('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)', [token, userId, expires]);
  const options = { httpOnly: true, sameSite: 'lax', path: '/' };
  if (days) options.maxAge = days * 86400000;
  res.cookie(COOKIE, token, options);
  return token;
}

async function currentUser(req) {
  const token = req.cookies ? req.cookies[COOKIE] : null;
  if (!token) return null;
  const rows = await query(
    'SELECT u.id, u.name, u.email, u.is_admin, s.token FROM sessions s ' +
    'JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > NOW() LIMIT 1',
    [token]
  );
  if (!rows.length) return null;
  const row = rows[0];
  return { id: row.id, name: row.name, email: row.email, isAdmin: Boolean(row.is_admin), token: row.token };
}

async function destroySession(req, res) {
  const token = req.cookies ? req.cookies[COOKIE] : null;
  if (token) await query('DELETE FROM sessions WHERE token = ?', [token]);
  res.clearCookie(COOKIE, { path: '/' });
}

async function attachUser(req, res, next) {
  try {
    req.user = await currentUser(req);
    next();
  } catch (err) {
    next(err);
  }
}

function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: '请先登录' });
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user || !req.user.isAdmin) return res.status(401).json({ error: '需要管理员权限' });
  next();
}

function publicUser(user) {
  if (!user) return null;
  return { id: user.id, name: user.name, email: user.email, isAdmin: Boolean(user.isAdmin) };
}

module.exports = {
  COOKIE, asyncHandler, createSession, currentUser, destroySession,
  attachUser, requireUser, requireAdmin, publicUser
};
