/* GameAtlas — MySQL 连接池 */
'use strict';

const path = require('path');
const mysql = require('mysql2/promise');

require('dotenv').config({ path: path.join(__dirname, '.env') });

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'gameatlas',
  charset: 'utf8mb4',
  waitForConnections: true,
  connectionLimit: 10,
  timezone: 'local',
  allowPublicKeyRetrieval: true
});

async function query(sql, params) {
  const [rows] = await pool.execute(sql, params || []);
  return rows;
}

module.exports = { pool, query };
