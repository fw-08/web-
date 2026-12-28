/* GameAtlas — 初始化数据库：建库、建表、写入演示数据 */
'use strict';

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

require('dotenv').config({ path: path.join(__dirname, '.env') });

const DB_NAME = process.env.DB_NAME || 'gameatlas';

const THREADS = [
  {
    channel: 'guide', author: '海拉鲁的猫', title: '《旷野之息》新手前 5 小时该先做什么？',
    body: '刚下初始台地，完全不知道该往哪走。想请教一下：优先开塔还是先刷神庙？耐久低的武器要不要留着打人马？有没有不剧透的路线建议。',
    likes: 27, pinned: 1, hoursAgo: 2,
    replies: [
      { author: '林克本人', body: '先开塔再开神庙，视野打开之后路线会清晰很多。武器不用攒，前期随便用，人马先绕开。', hoursAgo: 1.4 },
      { author: '卡卡利科村民', body: '建议先去卡卡利科村拿古拉哈姆的防具，再去哈特诺研究所作古代箭，容错会高不少。', hoursAgo: 0.6 }
    ]
  },
  {
    channel: 'news', author: '版本搬运工', title: '《艾尔登法环》1.16 补丁：PVP 平衡与武器调整整理',
    body: '补丁主要改动：刺剑类后摇略微增加、部分战灰伤害下调、修复了骨灰在特定地形卡住的问题。想打 PVP 的朋友注意配装。',
    likes: 41, hoursAgo: 5,
    replies: [{ author: '褪色者A', body: '刺剑终于削了，之前被戳到怀疑人生。', hoursAgo: 4 }]
  },
  {
    channel: 'squad', author: '夜航船', title: '《地狱潜者 2》周末固定队招募，难度 7 起步',
    body: '固定两人，想再找两位。时间周六周日晚 8 点到 11 点，语音用游戏内标记即可，不强制开麦。主玩反器材和轨道火力，希望队友愿意配合。',
    likes: 12, hoursAgo: 9, replies: []
  },
  {
    channel: 'chat', author: '像素猎人', title: '星露谷和《环世界》哪个更适合长时间慢慢玩？',
    body: '两个都在库里躺了很久。星露谷担心节奏太慢，环世界又怕上手劝退。想听听长期玩下来的感受，尤其是每天只能玩一小时左右的情况。',
    likes: 18, hoursAgo: 13,
    replies: [
      { author: '农场主老陈', body: '每天一小时的话星露谷更友好，随时存档、目标明确；环世界一局容易停不下来。', hoursAgo: 12 },
      { author: '边缘世界居民', body: '环世界建议先看半小时新手视频，再开低难度，适应后会上瘾。', hoursAgo: 10 }
    ]
  },
  {
    channel: 'guide', author: '夜之城司机', title: '《赛博朋克 2077》2.2 版本潜行流加点分享',
    body: '主点反应和冷静，义体优先螳螂刀和光学迷彩，手枪流配消音。实测在非常困难难度下也能稳定潜行清据点。',
    likes: 33, hoursAgo: 20,
    replies: [{ author: 'V', body: '光学迷彩冷却太长的话可以先点技术能力的减 CD，手感会好很多。', hoursAgo: 18 }]
  },
  {
    channel: 'chat', author: '打分机器', title: '为什么独立游戏的媒体分普遍比 3A 高？',
    body: '看榜单发现独立榜好评率动不动 95% 以上，而 3A 大作常常 85 上下。是评价标准不同，还是独立游戏的受众本身就筛选过一轮？',
    likes: 22, hoursAgo: 30,
    replies: [{ author: '编辑部小周', body: '两者分母不同：独立游戏玩家更垂直，差评比例天然低；3A 面向大众，预期落差更大。', hoursAgo: 26 }]
  },
  {
    channel: 'news', author: '情报站', title: '《哈迪斯 II》正式版内容量：新增地表路线与武器形态',
    body: '正式版相比抢先体验增加了地表完整路线、两把武器的新形态以及新的祝福组合。已经通关抢先体验版的存档可以继续使用。',
    likes: 29, hoursAgo: 40, replies: []
  },
  {
    channel: 'guide', author: '苦手玩家', title: '《空洞骑士》螳螂领主打不过，求不带剧透的打法',
    body: '目前只有初始骨钉和复仇之魂，被三只螳螂连续教育。想问一下推荐的护符搭配和进场顺序，不想看视频攻略。',
    likes: 15, hoursAgo: 52, locked: 1,
    replies: [{ author: '圣巢旅人', body: '先把骨钉升一次，带稳定之体和快速聚集。先打左右两只，保持场地中间，别贪刀。', hoursAgo: 50 }]
  }
];

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
    charset: 'utf8mb4',
    allowPublicKeyRetrieval: true
  });

  await conn.query('CREATE DATABASE IF NOT EXISTS `' + DB_NAME + '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
  await conn.query('USE `' + DB_NAME + '`');
  console.log('数据库就绪:', DB_NAME);

  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await conn.query(schema);
  console.log('表结构创建完成');

  const [admins] = await conn.query('SELECT id FROM users WHERE is_admin = 1 LIMIT 1');
  if (!admins.length) {
    const hash = await bcrypt.hash('atlas2026', 10);
    await conn.query(
      'INSERT INTO users (name, email, password_hash, is_admin) VALUES (?, ?, ?, 1)',
      ['admin', 'admin@gameatlas.local', hash]
    );
    console.log('管理员账号：admin / atlas2026');
  }

  const [demo] = await conn.query('SELECT id FROM users WHERE email = ? LIMIT 1', ['demo@gameatlas.cn']);
  if (!demo.length) {
    const hash = await bcrypt.hash('123456', 10);
    await conn.query(
      'INSERT INTO users (name, email, password_hash, is_admin) VALUES (?, ?, ?, 0)',
      ['试玩玩家', 'demo@gameatlas.cn', hash]
    );
    console.log('演示账号：demo@gameatlas.cn / 123456');
  }

  const [threadCount] = await conn.query('SELECT COUNT(*) AS n FROM forum_threads');
  if (!threadCount[0].n) {
    for (const item of THREADS) {
      const [result] = await conn.query(
        'INSERT INTO forum_threads (channel, title, body, author, pinned, locked, likes, created_at) ' +
        'VALUES (?, ?, ?, ?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL ? HOUR))',
        [item.channel, item.title, item.body, item.author, item.pinned || 0, item.locked || 0, item.likes || 0, item.hoursAgo]
      );
      for (const reply of item.replies || []) {
        await conn.query(
          'INSERT INTO forum_replies (thread_id, author, body, created_at) VALUES (?, ?, ?, DATE_SUB(NOW(), INTERVAL ? HOUR))',
          [result.insertId, reply.author, reply.body, reply.hoursAgo]
        );
      }
    }
    console.log('论坛示例主题已写入');
  }

  const [commentCount] = await conn.query('SELECT COUNT(*) AS n FROM comments');
  if (!commentCount[0].n) {
    await conn.query(
      'INSERT INTO comments (game_slug, author, text) VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)',
      [
        'mc', '红石工程师', '联机开荒的体验无可替代，一个存档能玩好几年，建造自由度至今没有对手。',
        'mc', '方块新手', '第一次挖到钻石那一刻真的很兴奋，建议新手先跟着进度成就走。',
        'gta5', '洛圣都老居民', '单机剧情和线上模式都很有分量，就是线上加载有点慢。'
      ]
    );
    console.log('游戏短评示例已写入');
  }

  const [boardCount] = await conn.query('SELECT COUNT(*) AS n FROM board_messages');
  if (!boardCount[0].n) {
    await conn.query(
      'INSERT INTO board_messages (name, email, text) VALUES (?, ?, ?), (?, ?, ?)',
      [
        '排行榜爱好者', 'reader@example.com', '希望以后能加上按平台筛选的功能，掌机和主机分开看会更直观。',
        '数据控', 'data@example.com', '销量数据的来源写得很清楚，这一点比很多同类站点都做得好。'
      ]
    );
    console.log('留言示例已写入');
  }

  await conn.end();
  console.log('初始化完成，可以运行 npm start');
}

main().catch((err) => {
  console.error('初始化失败:', err.message);
  process.exit(1);
});
