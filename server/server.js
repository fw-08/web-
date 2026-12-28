/* GameAtlas — Node.js + Express 服务端入口 */
'use strict';

const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');

require('dotenv').config({ path: path.join(__dirname, '.env') });

const { pool } = require('./db');
const { attachUser } = require('./lib/auth');

const app = express();
const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 3000);

app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));
app.use(cookieParser());

/* 不通过静态目录暴露服务端源码与配置 */
app.use((req, res, next) => {
  const target = decodeURIComponent(req.path).toLowerCase();
  if (target.startsWith('/server') || target.includes('/.')) {
    return res.status(404).json({ error: 'Not found' });
  }
  next();
});

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: process.env.DB_NAME || 'gameatlas' });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.use('/api', attachUser);

app.use('/api/auth', require('./routes/auth'));
app.use('/api', require('./routes/public'));
app.use('/api/admin', require('./routes/admin'));

app.use(express.static(ROOT, {
  extensions: ['html'],
  etag: true,
  setHeaders: function (res, filePath) {
    if (/\.(html|js|css)$/i.test(filePath)) res.setHeader('Cache-Control', 'no-store');
  }
}));

app.use((req, res) => {
  res.status(404).json({ error: '接口或页面不存在' });
});

app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error('[server]', err);
  if (res.headersSent) return;
  res.status(500).json({ error: '服务器内部错误' });
});

const server = app.listen(PORT, () => {
  console.log('GameAtlas server running: http://localhost:' + PORT + '/index.html');
  console.log('Database:', process.env.DB_NAME || 'gameatlas', '@', process.env.DB_HOST || '127.0.0.1');
  pool.query('SELECT 1')
    .then(function () { console.log('MySQL 连接正常'); })
    .catch(function (err) {
      console.error('[!] MySQL 连接失败：' + err.message);
      console.error('    请确认 MySQL80 服务已启动，并检查 server/.env 中的账号密码。');
    });
});

server.on('error', function (err) {
  if (err.code === 'EADDRINUSE') {
    console.error('[!] 端口 ' + PORT + ' 已被占用，GameAtlas 可能已经在运行。');
    console.error('    请直接访问：http://localhost:' + PORT + '/index.html');
    console.error('    如需重启，请先双击「停止服务器.bat」，或在任务管理器结束占用端口的 node 进程。');
    process.exit(1);
  }
  console.error('[!] 服务启动失败：' + err.message);
  process.exit(1);
});

function shutdown() {
  server.close(() => {
    pool.end().finally(() => process.exit(0));
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
