/* GameAtlas — 初始化游戏与榜单数据（从 js/data.js 与榜单页面导入） */
'use strict';

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const ROOT = path.join(__dirname, '..');

function loadGames() {
  const code = fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8');
  const sandbox = { window: {} };
  // eslint-disable-next-line no-new-func
  new Function('window', code)(sandbox.window);
  return sandbox.window.GA_DATA.games || [];
}

function loadMeta() {
  const map = {};
  ['list1.html', 'list2.html', 'list3.html'].forEach((file) => {
    const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const blocks = html.match(/<article class="rank-row"[\s\S]*?<\/article>/g) || [];
    blocks.forEach((block) => {
      const href = (block.match(/class="rank-thumb" href="([^"]+)"/) || [])[1];
      if (!href) return;
      const platforms = (block.match(/data-platforms="([^"]*)"/) || [])[1] || '';
      const keywords = (block.match(/data-keywords="([^"]*)"/) || [])[1] || '';
      map[href] = {
        platforms: Array.from(new Set(((map[href] || {}).platforms || '').concat(' ' + platforms).trim().split(/\s+/))).filter(Boolean).join(' '),
        keywords: keywords || (map[href] || {}).keywords || ''
      };
    });
  });
  return map;
}

(async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT), user: process.env.DB_USER,
    password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
    allowPublicKeyRetrieval: true, multipleStatements: true, charset: 'utf8mb4'
  });

  await conn.query(`
    CREATE TABLE IF NOT EXISTS games (
      id INT AUTO_INCREMENT PRIMARY KEY,
      slug VARCHAR(40) NOT NULL UNIQUE,
      name VARCHAR(60) NOT NULL,
      en VARCHAR(80) NOT NULL DEFAULT '',
      dev VARCHAR(80) NOT NULL DEFAULT '',
      genre VARCHAR(40) NOT NULL DEFAULT '',
      score TINYINT NOT NULL DEFAULT 0,
      cover VARCHAR(180) NOT NULL DEFAULT '',
      detail_url VARCHAR(60) NOT NULL DEFAULT '',
      platforms VARCHAR(80) NOT NULL DEFAULT '',
      keywords VARCHAR(255) NOT NULL DEFAULT '',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

    CREATE TABLE IF NOT EXISTS rankings (
      id INT AUTO_INCREMENT PRIMARY KEY,
      game_id INT NOT NULL,
      list_key VARCHAR(12) NOT NULL,
      rank_no INT NOT NULL,
      value VARCHAR(40) NOT NULL DEFAULT '',
      metric VARCHAR(20) NOT NULL DEFAULT '',
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uniq_game_list (game_id, list_key),
      INDEX idx_list_rank (list_key, rank_no),
      CONSTRAINT fk_rank_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE CASCADE
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;
  `);

  const games = loadGames();
  const meta = loadMeta();
  let added = 0;
  let ranked = 0;

  for (const game of games) {
    const match = String(game.cover || '').match(/img\/posters\/([a-z0-9]+)-cover\./i);
    if (!match) continue;
    const slug = match[1];
    const info = meta[game.url] || {};
    await conn.query(
      'INSERT INTO games (slug, name, en, dev, genre, score, cover, detail_url, platforms, keywords) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name), en = VALUES(en), ' +
      'dev = VALUES(dev), genre = VALUES(genre), score = VALUES(score), cover = VALUES(cover), ' +
      'detail_url = VALUES(detail_url), platforms = VALUES(platforms), keywords = VALUES(keywords)',
      [slug, game.name, game.en || '', game.dev || '', game.genre || '', Number(game.score) || 0,
        game.cover || '', game.url || '', info.platforms || '', info.keywords || '']
    );
    added += 1;

    const rows = await conn.query('SELECT id FROM games WHERE slug = ? LIMIT 1', [slug]);
    const gameId = rows[0][0].id;
    for (const item of game.lists || []) {
      await conn.query(
        'INSERT INTO rankings (game_id, list_key, rank_no, value, metric) VALUES (?, ?, ?, ?, ?) ' +
        'ON DUPLICATE KEY UPDATE rank_no = VALUES(rank_no), value = VALUES(value), metric = VALUES(metric)',
        [gameId, item.list, Number(item.rank) || 0, item.value || '', item.metric || '']
      );
      ranked += 1;
    }
  }

  await conn.end();
  console.log('游戏写入/更新:', added, '榜单条目:', ranked);
})().catch((err) => { console.error('初始化失败:', err.message); process.exit(1); });
