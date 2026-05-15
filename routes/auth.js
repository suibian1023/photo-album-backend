const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../database/db');

const router = express.Router();

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ code: 400, message: '用户名和密码不能为空' });
  }

  db.get('SELECT * FROM users WHERE username = ?', [username], (err, user) => {
    if (err) {
      return res.status(500).json({ code: 500, message: '服务器错误' });
    }
    if (!user) {
      return res.status(401).json({ code: 401, message: '用户名或密码错误' });
    }

    const isValid = bcrypt.compareSync(password, user.password);
    if (!isValid) {
      return res.status(401).json({ code: 401, message: '用户名或密码错误' });
    }

    const token = jwt.sign(
      { userId: user.id, username: user.username },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      code: 200,
      message: '登录成功',
      data: {
        token,
        user: { id: user.id, username: user.username }
      }
    });
  });
});

// POST /api/auth/register
router.post('/register', (req, res) => {
  const { username, password } = req.body;

  // 基础校验
  if (!username || !password) {
    return res.status(400).json({ code: 400, message: '用户名和密码不能为空' });
  }
  if (username.length < 3 || username.length > 20) {
    return res.status(400).json({ code: 400, message: '用户名长度需在3-20个字符之间' });
  }
  if (password.length < 6) {
    return res.status(400).json({ code: 400, message: '密码长度至少6位' });
  }

  // 检查用户名是否已存在
  db.get('SELECT id FROM users WHERE username = ?', [username], (err, existing) => {
    if (err) {
      return res.status(500).json({ code: 500, message: '服务器错误' });
    }
    if (existing) {
      return res.status(400).json({ code: 400, message: '用户名已存在' });
    }

    const hashedPassword = bcrypt.hashSync(password, 10);
    // 使用事务确保用户和默认分类的原子性
    db.run('BEGIN TRANSACTION');
    db.run('INSERT INTO users (username, password) VALUES (?, ?)', [username, hashedPassword], function(err) {
      if (err) {
        db.run('ROLLBACK');
        return res.status(500).json({ code: 500, message: '创建用户失败' });
      }
      const userId = this.lastID;
      db.run('INSERT INTO categories (name, user_id, is_default) VALUES (?, ?, ?)', ['未分类', userId, 1], (err2) => {
        if (err2) {
          db.run('ROLLBACK');
          return res.status(500).json({ code: 500, message: '创建默认分类失败' });
        }
        db.run('COMMIT');
        res.json({ code: 200, message: '注册成功' });
      });
    });
  });
});

module.exports = router;