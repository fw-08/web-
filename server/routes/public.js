/* GameAtlas — 公开接口：短评 / 留言 / 论坛 / 公告 */
'use strict';

const express = require('express');
const { query } = require('../db');
const { asyncHandler } = require('../lib/auth');

const router = express.Router();
const CHANNELS = ['chat', 'guide', 'news', 'squad'];

function iso(value) {
  return value instanceof Date ? value.toISOString() : value;
}

function mapComment(row) {
  return { id: row.id, author: row.author, text: row.text, createdAt: iso(row.created_at) };
}

/* ---------- 单款游戏（详情页同步） ---------- */
router.get('/games/:slug', asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || '').slice(0, 40);
  if (!slug) return res.status(400).json({ error: '缺少游戏标识' });
  const rows = await query(
    'SELECT id, slug, name, en, dev, genre, score, cover, detail_url, platforms, keywords, intro, features, updated_at ' +
    'FROM games WHERE slug = ? LIMIT 1',
    [slug]
  );
  if (!rows.length) return res.status(404).json({ error: '游戏不存在' });
  const g = rows[0];
  const lists = await query(
    'SELECT list_key, rank_no, value, metric FROM rankings WHERE game_id = ? ORDER BY FIELD(list_key, \'sales\', \'heat\', \'indie\')',
    [g.id]
  );
  let features = [];
  try { features = JSON.parse(g.features || '[]'); } catch (e) { features = []; }
  res.json({
    game: {
      id: g.id, slug: g.slug, name: g.name, en: g.en, dev: g.dev, genre: g.genre,
      score: g.score, cover: g.cover, detailUrl: g.detail_url,
      platforms: g.platforms, keywords: g.keywords, updatedAt: iso(g.updated_at),
      intro: g.intro || '',
      features: Array.isArray(features) ? features : []
    },
    lists: lists.map((row) => ({ list: row.list_key, rank: row.rank_no, value: row.value, metric: row.metric }))
  });
}));

/* ---------- 游戏短评 ---------- */
router.get('/games/:slug/comments', asyncHandler(async (req, res) => {
  const rows = await query(
    'SELECT id, author, text, created_at FROM comments WHERE game_slug = ? ORDER BY id DESC LIMIT 30',
    [String(req.params.slug).slice(0, 40)]
  );
  res.json({ items: rows.map(mapComment) });
}));

router.post('/games/:slug/comments', asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || '').slice(0, 40);
  const name = String(req.body.name || '').trim();
  const text = String(req.body.text || '').trim();
  if (!slug) return res.status(400).json({ error: '缺少游戏标识' });
  if (name.length < 2 || name.length > 12) return res.status(400).json({ error: '昵称需为 2-12 个字符', field: 'commentName' });
  if (text.length < 5 || text.length > 300) return res.status(400).json({ error: '短评需为 5-300 个字符', field: 'commentText' });

  const result = await query('INSERT INTO comments (game_slug, author, text) VALUES (?, ?, ?)', [slug, name, text]);
  const rows = await query('SELECT id, author, text, created_at FROM comments WHERE id = ?', [result.insertId]);
  res.status(201).json({ item: mapComment(rows[0]) });
}));

/* ---------- 留言板 ---------- */
router.get('/board', asyncHandler(async (req, res) => {
  const rows = await query('SELECT id, name, text, created_at FROM board_messages ORDER BY id DESC LIMIT 20');
  res.json({ items: rows.map((row) => ({ id: row.id, name: row.name, text: row.text, createdAt: iso(row.created_at) })) });
}));

router.post('/board', asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const text = String(req.body.message || '').trim();
  if (name.length < 2 || name.length > 24) return res.status(400).json({ error: '昵称至少 2 个字符', field: 'boardName' });
  if (!/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(email)) return res.status(400).json({ error: '请输入有效的邮箱地址', field: 'boardEmail' });
  if (text.length < 10 || text.length > 500) return res.status(400).json({ error: '留言需为 10-500 个字符', field: 'boardMessage' });

  const result = await query('INSERT INTO board_messages (name, email, text) VALUES (?, ?, ?)', [name, email, text]);
  const rows = await query('SELECT id, name, text, created_at FROM board_messages WHERE id = ?', [result.insertId]);
  res.status(201).json({ item: { id: rows[0].id, name: rows[0].name, text: rows[0].text, createdAt: iso(rows[0].created_at) } });
}));

/* ---------- 论坛 ---------- */
router.get('/forum/threads', asyncHandler(async (req, res) => {
  const channel = String(req.query.channel || 'all');
  const sort = String(req.query.sort || 'new');
  const q = String(req.query.q || '').trim().slice(0, 40);
  const params = [];
  const where = [];

  if (channel !== 'all' && CHANNELS.includes(channel)) {
    where.push('t.channel = ?');
    params.push(channel);
  }
  if (sort === 'pin') where.push('t.pinned = 1');
  if (q) {
    where.push('(t.title LIKE ? OR t.body LIKE ? OR t.author LIKE ?)');
    const like = '%' + q + '%';
    params.push(like, like, like);
  }

  const order = sort === 'hot'
    ? 'ORDER BY t.pinned DESC, (t.likes + 3 * reply_count) DESC, t.id DESC'
    : 'ORDER BY t.pinned DESC, t.id DESC';

  const sql = 'SELECT t.id, t.channel, t.title, t.body, t.author, t.pinned, t.locked, t.likes, t.created_at, ' +
    '(SELECT COUNT(*) FROM forum_replies r WHERE r.thread_id = t.id) AS reply_count ' +
    'FROM forum_threads t ' + (where.length ? 'WHERE ' + where.join(' AND ') + ' ' : '') + order + ' LIMIT 120';

  const rows = await query(sql, params);
  res.json({
    items: rows.map((row) => ({
      id: row.id, channel: row.channel, title: row.title, body: row.body, author: row.author,
      pinned: Boolean(row.pinned), locked: Boolean(row.locked), likes: row.likes,
      replyCount: row.reply_count, createdAt: iso(row.created_at)
    }))
  });
}));

router.get('/forum/threads/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: '帖子不存在' });
  const rows = await query('SELECT * FROM forum_threads WHERE id = ? LIMIT 1', [id]);
  if (!rows.length) return res.status(404).json({ error: '帖子不存在或已被删除' });
  const t = rows[0];
  const replies = await query(
    'SELECT id, author, body, created_at FROM forum_replies WHERE thread_id = ? ORDER BY id ASC',
    [id]
  );
  res.json({
    thread: {
      id: t.id, channel: t.channel, title: t.title, body: t.body, author: t.author,
      pinned: Boolean(t.pinned), locked: Boolean(t.locked), likes: t.likes, createdAt: iso(t.created_at)
    },
    replies: replies.map((r) => ({ id: r.id, author: r.author, body: r.body, createdAt: iso(r.created_at) }))
  });
}));

router.post('/forum/threads', asyncHandler(async (req, res) => {
  const author = String(req.body.author || '').trim();
  const channel = String(req.body.channel || '');
  const title = String(req.body.title || '').trim();
  const body = String(req.body.body || '').trim();

  if (author.length < 2 || author.length > 16) return res.status(400).json({ error: '昵称需为 2-16 个字符', field: 'postAuthor' });
  if (!CHANNELS.includes(channel)) return res.status(400).json({ error: '请选择频道', field: 'postChannel' });
  if (title.length < 4 || title.length > 40) return res.status(400).json({ error: '标题需为 4-40 个字符', field: 'postTitle' });
  if (body.length < 10 || body.length > 500) return res.status(400).json({ error: '内容需为 10-500 个字符', field: 'postBody' });

  const result = await query(
    'INSERT INTO forum_threads (channel, title, body, author) VALUES (?, ?, ?, ?)',
    [channel, title, body, author]
  );
  res.status(201).json({ id: result.insertId });
}));

router.post('/forum/threads/:id/replies', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const author = String(req.body.author || '').trim();
  const body = String(req.body.body || '').trim();
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: '帖子不存在' });
  if (author.length < 2 || author.length > 16) return res.status(400).json({ error: '昵称需为 2-16 个字符', field: 'replyAuthor' });
  if (body.length < 2 || body.length > 300) return res.status(400).json({ error: '回复需为 2-300 个字符', field: 'replyBody' });

  const rows = await query('SELECT locked FROM forum_threads WHERE id = ? LIMIT 1', [id]);
  if (!rows.length) return res.status(404).json({ error: '帖子不存在或已被删除' });
  if (rows[0].locked) return res.status(403).json({ error: '该主题已锁定，暂时不能回复' });

  const result = await query('INSERT INTO forum_replies (thread_id, author, body) VALUES (?, ?, ?)', [id, author, body]);
  res.status(201).json({ id: result.insertId });
}));

router.post('/forum/threads/:id/like', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const liked = Boolean(req.body.liked);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: '帖子不存在' });
  await query('UPDATE forum_threads SET likes = GREATEST(likes + ?, 0) WHERE id = ?', [liked ? 1 : -1, id]);
  const rows = await query('SELECT likes FROM forum_threads WHERE id = ?', [id]);
  if (!rows.length) return res.status(404).json({ error: '帖子不存在' });
  res.json({ likes: rows[0].likes });
}));

/* ---------- 排行榜（服务端数据） ---------- */
router.get('/rankings/:list', asyncHandler(async (req, res) => {
  const listKey = String(req.params.list);
  if (!['sales', 'heat', 'indie'].includes(listKey)) {
    return res.status(400).json({ error: '榜单不存在' });
  }
  const rows = await query(
    'SELECT r.id AS ranking_id, r.rank_no, r.value, r.metric, g.id, g.slug, g.name, g.en, g.dev, ' +
    'g.genre, g.score, g.cover, g.detail_url, g.platforms, g.keywords ' +
    'FROM rankings r JOIN games g ON g.id = r.game_id WHERE r.list_key = ? ' +
    'ORDER BY r.rank_no ASC, r.id ASC LIMIT 60',
    [listKey]
  );
  res.json({
    items: rows.map((row) => ({
      rankingId: row.ranking_id,
      rank: row.rank_no,
      value: row.value,
      metric: row.metric,
      game: {
        id: row.id, slug: row.slug, name: row.name, en: row.en, dev: row.dev, genre: row.genre,
        score: row.score, cover: row.cover, detailUrl: row.detail_url,
        platforms: row.platforms, keywords: row.keywords
      }
    }))
  });
}));

/* ---------- 公告 ---------- */
router.get('/announcement', asyncHandler(async (req, res) => {
  const rows = await query(
    'SELECT id, text, type, created_at FROM announcements WHERE active = 1 ORDER BY id DESC LIMIT 1'
  );
  if (!rows.length) return res.json({ announcement: null });
  const row = rows[0];
  res.json({ announcement: { id: row.id, text: row.text, type: row.type, createdAt: iso(row.created_at) } });
}));

module.exports = router;
