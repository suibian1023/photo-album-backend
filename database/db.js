const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.join(__dirname, 'app.db');
const db = new sqlite3.Database(dbPath);

function initDB() {
  // 1. 创建 users 表（确保字段名为 password）
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    is_default INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    size INTEGER,
    category_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);

  // 2. 插入测试用户（使用 INSERT OR IGNORE 避免重复）
  const hashedPassword = bcrypt.hashSync('test123', 10);
  db.run(
    `INSERT OR IGNORE INTO users (username, password) VALUES (?, ?)`,
    ['test', hashedPassword],
    function(err) {
      if (err) {
        console.error('创建测试用户失败:', err.message);
      } else if (this.changes > 0) {
        const userId = this.lastID;
        // 为该用户创建默认分类
        db.run(
          `INSERT INTO categories (name, user_id, is_default) VALUES (?, ?, ?)`,
          ['未分类', userId, 1],
          (err2) => {
            if (err2) console.error('创建默认分类失败:', err2.message);
            else console.log('✅ 测试用户已创建: 用户名 test / 密码 test123');
          }
        );
      } else {
        console.log('✅ 测试用户已存在');
      }
    }
  );
}

module.exports = { db, initDB };