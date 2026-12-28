/* GameAtlas — 管理后台接口（需管理员会话） */
'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const sanitizeHtml = require('sanitize-html');
const { query } = require('../db');
const { createSession, destroySession, publicUser, requireAdmin, asyncHandler } = require('../lib/auth');

const router = express.Router();

router.post('/login', asyncHandler(async (req, res) => {
  const account = String(req.body.account || '').trim();
  const password = String(req.body.password || '');
  const rows = await query(
    'SELECT id, name, email, password_hash FROM users WHERE is_admin = 1 AND (LOWER(email) = ? OR LOWER(name) = ?) LIMIT 1',
    [account.toLowerCase(), account.toLowerCase()]
  );
  if (!rows.length || !(await bcrypt.compare(password, rows[0].password_hash))) {
    return res.status(401).json({ error: '账号或密码错误，请使用管理员账号登录' });
  }
  await createSession(res, rows[0].id, Number(process.env.SESSION_DAYS || 7));
  res.json({ admin: publicUser({ id: rows[0].id, name: rows[0].name, email: rows[0].email, isAdmin: true }) });
}));

router.post('/logout', asyncHandler(async (req, res) => {
  await destroySession(req, res);
  res.json({ ok: true });
}));

router.use(requireAdmin);

router.get('/me', (req, res) => {
  res.json({ admin: publicUser(req.user) });
});

router.get('/stats', asyncHandler(async (req, res) => {
  const [users, threads, replies, comments, board, announcements] = await Promise.all([
    query('SELECT COUNT(*) AS n FROM users'),
    query('SELECT COUNT(*) AS n FROM forum_threads'),
    query('SELECT COUNT(*) AS n FROM forum_replies'),
    query('SELECT COUNT(*) AS n FROM comments'),
    query('SELECT COUNT(*) AS n FROM board_messages'),
    query('SELECT COUNT(*) AS n FROM announcements WHERE active = 1')
  ]);

  const recent = await query(
    'SELECT * FROM (' +
    "SELECT '论坛主题' AS type, t.title AS text, t.author AS who, t.created_at AS ts FROM forum_threads t " +
    'UNION ALL SELECT \'论坛回复\', LEFT(r.body, 60), r.author, r.created_at FROM forum_replies r ' +
    'UNION ALL SELECT CONCAT(\'游戏短评 · \', c.game_slug), LEFT(c.text, 60), c.author, c.created_at FROM comments c ' +
    'UNION ALL SELECT \'留言板\', LEFT(b.text, 60), b.name, b.created_at FROM board_messages b ' +
    ') x ORDER BY ts DESC LIMIT 8'
  );

  res.json({
    counts: {
      users: users[0].n, threads: threads[0].n, replies: replies[0].n,
      comments: comments[0].n, board: board[0].n, announcements: announcements[0].n
    },
    recent: recent.map((row) => ({ type: row.type, text: row.text, who: row.who, ts: row.ts })),
    database: process.env.DB_NAME || 'gameatlas'
  });
}));

/* ---------- 用户 ---------- */
router.get('/users', asyncHandler(async (req, res) => {
  const rows = await query('SELECT id, name, email, is_admin, created_at FROM users ORDER BY id DESC');
  res.json({ items: rows.map((row) => ({ id: row.id, name: row.name, email: row.email, isAdmin: Boolean(row.is_admin), createdAt: row.created_at })) });
}));

router.delete('/users/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: '不能删除当前登录账号' });
  await query('DELETE FROM users WHERE id = ?', [id]);
  res.json({ ok: true });
}));

/* ---------- 短评 ---------- */
router.get('/comments', asyncHandler(async (req, res) => {
  const rows = await query('SELECT id, game_slug, author, text, created_at FROM comments ORDER BY id DESC LIMIT 300');
  res.json({ items: rows.map((row) => ({ id: row.id, gameSlug: row.game_slug, author: row.author, text: row.text, createdAt: row.created_at })) });
}));

router.delete('/comments/:id', asyncHandler(async (req, res) => {
  await query('DELETE FROM comments WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
}));

/* ---------- 留言 ---------- */
router.get('/board', asyncHandler(async (req, res) => {
  const rows = await query('SELECT id, name, email, text, created_at FROM board_messages ORDER BY id DESC LIMIT 100');
  res.json({ items: rows.map((row) => ({ id: row.id, name: row.name, email: row.email, text: row.text, createdAt: row.created_at })) });
}));

router.delete('/board/:id', asyncHandler(async (req, res) => {
  await query('DELETE FROM board_messages WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
}));

/* ---------- 论坛 ---------- */
router.get('/threads', asyncHandler(async (req, res) => {
  const rows = await query(
    'SELECT t.id, t.channel, t.title, t.body, t.author, t.pinned, t.locked, t.likes, t.created_at, ' +
    '(SELECT COUNT(*) FROM forum_replies r WHERE r.thread_id = t.id) AS reply_count ' +
    'FROM forum_threads t ORDER BY t.pinned DESC, t.id DESC LIMIT 200'
  );
  res.json({ items: rows.map((row) => ({
    id: row.id, channel: row.channel, title: row.title, author: row.author,
    pinned: Boolean(row.pinned), locked: Boolean(row.locked), likes: row.likes,
    replyCount: row.reply_count, createdAt: row.created_at
  })) });
}));

router.patch('/threads/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const pinned = typeof req.body.pinned === 'boolean' ? (req.body.pinned ? 1 : 0) : null;
  const locked = typeof req.body.locked === 'boolean' ? (req.body.locked ? 1 : 0) : null;
  await query(
    'UPDATE forum_threads SET pinned = COALESCE(?, pinned), locked = COALESCE(?, locked) WHERE id = ?',
    [pinned, locked, id]
  );
  res.json({ ok: true });
}));

router.delete('/threads/:id', asyncHandler(async (req, res) => {
  await query('DELETE FROM forum_threads WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
}));

/* ---------- 游戏与榜单 ---------- */
const LIST_KEYS = ['sales', 'heat', 'indie'];

async function renumber(listKey) {
  const rows = await query('SELECT id FROM rankings WHERE list_key = ? ORDER BY rank_no ASC, id ASC', [listKey]);
  for (let i = 0; i < rows.length; i += 1) {
    await query('UPDATE rankings SET rank_no = ? WHERE id = ?', [i + 1, rows[i].id]);
  }
}

async function listRows(listKey) {
  const rows = await query(
    'SELECT r.id AS ranking_id, r.rank_no, r.value, r.metric, g.id, g.slug, g.name, g.en, g.dev, ' +
    'g.genre, g.score, g.cover, g.detail_url, g.platforms ' +
    'FROM rankings r JOIN games g ON g.id = r.game_id WHERE r.list_key = ? ' +
    'ORDER BY r.rank_no ASC, r.id ASC',
    [listKey]
  );
  return rows.map((row) => ({
    rankingId: row.ranking_id, rank: row.rank_no, value: row.value, metric: row.metric,
    game: {
      id: row.id, slug: row.slug, name: row.name, en: row.en, dev: row.dev, genre: row.genre,
      score: row.score, cover: row.cover, detailUrl: row.detail_url, platforms: row.platforms
    }
  }));
}

router.get('/games', asyncHandler(async (req, res) => {
  const rows = await query('SELECT id, slug, name, en, dev, genre, score, cover, detail_url FROM games ORDER BY id ASC');
  res.json({ items: rows.map((row) => ({
    id: row.id, slug: row.slug, name: row.name, en: row.en, dev: row.dev,
    genre: row.genre, score: row.score, cover: row.cover, detailUrl: row.detail_url
  })) });
}));

router.patch('/games/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const fields = [];
  const params = [];
  const map = { name: 'name', en: 'en', dev: 'dev', genre: 'genre', cover: 'cover', detailUrl: 'detail_url' };

  Object.keys(map).forEach((key) => {
    if (typeof req.body[key] === 'string') {
      fields.push(map[key] + ' = ?');
      params.push(req.body[key].trim().slice(0, key === 'cover' ? 180 : 80));
    }
  });
  if (req.body.score !== undefined) {
    const score = Number(req.body.score);
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      return res.status(400).json({ error: '评分需为 0-100 的数字' });
    }
    fields.push('score = ?');
    params.push(Math.round(score));
  }

  if (typeof req.body.intro === 'string') {
    const intro = sanitizeHtml(req.body.intro, {
      allowedTags: ['p', 'br', 'b', 'strong', 'i', 'em', 'u', 'ul', 'ol', 'li', 'h3', 'h4', 'a'],
      allowedAttributes: { a: ['href', 'target', 'rel'] },
      allowedSchemes: ['http', 'https']
    }).slice(0, 6000);
    fields.push('intro = ?');
    params.push(intro);
  }

  if (Array.isArray(req.body.features)) {
    if (req.body.features.length > 8) return res.status(400).json({ error: '核心特色最多 8 条' });
    const items = req.body.features.map(function (item) {
      var title = sanitizeHtml(String((item && item.title) || ''), { allowedTags: [] }).trim().slice(0, 30);
      var text = sanitizeHtml(String((item && item.text) || ''), {
        allowedTags: ['b', 'strong', 'i', 'em', 'u', 'br', 'a'],
        allowedAttributes: { a: ['href'] },
        allowedSchemes: ['http', 'https']
      }).trim().slice(0, 600);
      return { title: title, text: text };
    }).filter(function (item) { return item.title && item.text; });
    fields.push('features = ?');
    params.push(JSON.stringify(items));
  }

  if (!fields.length) return res.status(400).json({ error: '没有需要更新的字段' });

  params.push(id);
  await query('UPDATE games SET ' + fields.join(', ') + ' WHERE id = ?', params);
  res.json({ ok: true });
}));

router.get('/rankings/:list', asyncHandler(async (req, res) => {
  const listKey = String(req.params.list);
  if (!LIST_KEYS.includes(listKey)) return res.status(400).json({ error: '榜单不存在' });
  const items = await listRows(listKey);
  const available = await query(
    'SELECT g.id, g.name, g.cover, g.score FROM games g WHERE g.id NOT IN ' +
    '(SELECT game_id FROM rankings WHERE list_key = ?) ORDER BY g.name ASC',
    [listKey]
  );
  res.json({ items, available: available.map((row) => ({ id: row.id, name: row.name, cover: row.cover, score: row.score })) });
}));

router.post('/rankings', asyncHandler(async (req, res) => {
  const listKey = String(req.body.list || '');
  const gameId = Number(req.body.gameId);
  if (!LIST_KEYS.includes(listKey)) return res.status(400).json({ error: '请选择榜单' });
  if (!Number.isInteger(gameId) || gameId <= 0) return res.status(400).json({ error: '请选择游戏' });

  const exists = await query('SELECT id FROM rankings WHERE game_id = ? AND list_key = ?', [gameId, listKey]);
  if (exists.length) return res.status(409).json({ error: '该游戏已在此榜单中' });

  const maxRows = await query('SELECT COALESCE(MAX(rank_no), 0) AS n FROM rankings WHERE list_key = ?', [listKey]);
  await query(
    'INSERT INTO rankings (game_id, list_key, rank_no, value, metric) VALUES (?, ?, ?, ?, ?)',
    [gameId, listKey, maxRows[0].n + 1, String(req.body.value || '').slice(0, 40), String(req.body.metric || '').slice(0, 20)]
  );
  res.status(201).json({ ok: true });
}));

router.patch('/rankings/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const fields = [];
  const params = [];
  if (typeof req.body.value === 'string') { fields.push('value = ?'); params.push(req.body.value.trim().slice(0, 40)); }
  if (typeof req.body.metric === 'string') { fields.push('metric = ?'); params.push(req.body.metric.trim().slice(0, 20)); }
  if (!fields.length) return res.status(400).json({ error: '没有需要更新的字段' });
  params.push(id);
  await query('UPDATE rankings SET ' + fields.join(', ') + ' WHERE id = ?', params);
  res.json({ ok: true });
}));

router.delete('/rankings/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const rows = await query('SELECT list_key FROM rankings WHERE id = ?', [id]);
  if (!rows.length) return res.status(404).json({ error: '榜单条目不存在' });
  await query('DELETE FROM rankings WHERE id = ?', [id]);
  await renumber(rows[0].list_key);
  res.json({ ok: true });
}));

router.post('/rankings/:id/move', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const dir = req.body.dir === 'up' ? 'up' : 'down';
  const rows = await query('SELECT id, list_key, rank_no FROM rankings WHERE id = ?', [id]);
  if (!rows.length) return res.status(404).json({ error: '榜单条目不存在' });
  const current = rows[0];

  const neighbor = await query(
    'SELECT id, rank_no FROM rankings WHERE list_key = ? AND rank_no ' + (dir === 'up' ? '<' : '>') +
    ' ? ORDER BY rank_no ' + (dir === 'up' ? 'DESC' : 'ASC') + ' LIMIT 1',
    [current.list_key, current.rank_no]
  );
  if (!neighbor.length) return res.json({ ok: true, moved: false });

  await query('UPDATE rankings SET rank_no = ? WHERE id = ?', [neighbor[0].rank_no, current.id]);
  await query('UPDATE rankings SET rank_no = ? WHERE id = ?', [current.rank_no, neighbor[0].id]);
  res.json({ ok: true, moved: true });
}));

/* ---------- 公告 ---------- */
router.get('/announcements', asyncHandler(async (req, res) => {
  const rows = await query('SELECT id, text, type, active, created_at FROM announcements ORDER BY id DESC LIMIT 10');
  res.json({ items: rows.map((row) => ({ id: row.id, text: row.text, type: row.type, active: Boolean(row.active), createdAt: row.created_at })) });
}));

router.post('/announcements', asyncHandler(async (req, res) => {
  const text = String(req.body.text || '').trim();
  const type = ['info', 'success', 'warn'].includes(req.body.type) ? req.body.type : 'info';
  if (text.length < 4 || text.length > 80) return res.status(400).json({ error: '公告需为 4-80 个字符', field: 'announceText' });
  const result = await query('INSERT INTO announcements (text, type, active) VALUES (?, ?, 1)', [text, type]);
  res.status(201).json({ id: result.insertId });
}));

router.delete('/announcements/:id', asyncHandler(async (req, res) => {
  await query('DELETE FROM announcements WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
}));

/* ---------- 数据导出 / 清理 ---------- */
router.get('/export', asyncHandler(async (req, res) => {
  const [users, comments, board, threads, replies, announcements] = await Promise.all([
    query('SELECT id, name, email, is_admin, created_at FROM users'),
    query('SELECT * FROM comments'),
    query('SELECT * FROM board_messages'),
    query('SELECT * FROM forum_threads'),
    query('SELECT * FROM forum_replies'),
    query('SELECT * FROM announcements')
  ]);
  res.setHeader('Content-Disposition', 'attachment; filename="gameatlas-export.json"');
  res.json({ exportedAt: new Date().toISOString(), users, comments, board, threads, replies, announcements });
}));

router.delete('/content', asyncHandler(async (req, res) => {
  await query('DELETE FROM comments');
  await query('DELETE FROM board_messages');
  await query('DELETE FROM forum_threads');
  await query('DELETE FROM announcements');
  res.json({ ok: true });
}));

module.exports = router;
