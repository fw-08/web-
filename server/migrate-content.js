/* GameAtlas — 为游戏增加简介/特色字段并导入现有静态文案 */
'use strict';

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const ROOT = path.join(__dirname, '..');

function parseDetail(html) {
  const introMatch = html.match(/<h2>游戏简介<\/h2>([\s\S]*?)<h2>\s*核心特色\s*<\/h2>/);
  let intro = introMatch ? introMatch[1].trim() : '';

  const featureBlock = html.match(/<h2>\s*核心特色\s*<\/h2>([\s\S]*?)<h2>/);
  const features = [];
  if (featureBlock) {
    const itemRe = /<article class="feature-item">[\s\S]*?<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g;
    let m;
    while ((m = itemRe.exec(featureBlock[1])) !== null) {
      features.push({ title: m[1].trim(), text: m[2].trim() });
    }
  }
  return { intro, features };
}

(async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT), user: process.env.DB_USER,
    password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
    allowPublicKeyRetrieval: true, charset: 'utf8mb4'
  });

  const [cols] = await conn.query(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'games'"
  );
  const names = cols.map((c) => (c.COLUMN_NAME || c.column_name).toUpperCase());
  if (!names.includes('INTRO')) await conn.query('ALTER TABLE games ADD COLUMN intro MEDIUMTEXT NULL');
  if (!names.includes('FEATURES')) await conn.query('ALTER TABLE games ADD COLUMN features MEDIUMTEXT NULL');
  console.log('字段检查完成');

  const [games] = await conn.query('SELECT id, slug, detail_url, intro FROM games');
  let updated = 0;
  for (const game of games) {
    if (game.intro) continue;
    const file = path.join(ROOT, game.detail_url || '');
    if (!game.detail_url || !fs.existsSync(file)) continue;
    const parsed = parseDetail(fs.readFileSync(file, 'utf8'));
    if (!parsed.intro) continue;
    await conn.query('UPDATE games SET intro = ?, features = ? WHERE id = ?', [
      parsed.intro, JSON.stringify(parsed.features), game.id
    ]);
    updated += 1;
  }

  console.log('导入文案的游戏数:', updated);
  await conn.end();
})().catch((err) => { console.error('迁移失败:', err.message); process.exit(1); });
