const express = require('express');
const { db } = require('../database/db');
const auth = require('../middleware/auth');

const router = express.Router();

// 所有分类路由都需要认证
router.use(auth);

// GET /api/categories - 获取用户所有分类（含照片数量）
router.get('/', (req, res) => {
  const userId = req.userId;
  
  db.all(`
    SELECT c.*, COUNT(p.id) as photoCount 
    FROM categories c
    LEFT JOIN photos p ON c.id = p.category_id
    WHERE c.user_id = ?
    GROUP BY c.id
    ORDER BY c.is_default DESC, c.created_at ASC
  `, [userId], (err, categories) => {
    if (err) {
      return res.status(500).json({ code: 500, message: '查询失败' });
    }
    res.json({ code: 200, data: categories });
  });
});

// POST /api/categories - 新建分类
router.post('/', (req, res) => {
  const { name } = req.body;
  const userId = req.userId;

  if (!name || name.trim() === '') {
    return res.status(400).json({ code: 400, message: '分类名称不能为空' });
  }

  // 检查同名分类
  db.get('SELECT id FROM categories WHERE user_id = ? AND name = ?', [userId, name], (err, existing) => {
    if (existing) {
      return res.status(400).json({ code: 400, message: '分类名称已存在' });
    }
    
    db.run('INSERT INTO categories (name, user_id) VALUES (?, ?)', [name, userId], function(err) {
      if (err) {
        return res.status(500).json({ code: 500, message: '创建失败' });
      }
      res.json({ code: 200, message: '创建成功', data: { id: this.lastID, name, userId } });
    });
  });
});

// PUT /api/categories/:id - 更新分类
router.put('/:id', (req, res) => {
  const { name } = req.body;
  const categoryId = req.params.id;
  const userId = req.userId;

  if (!name || name.trim() === '') {
    return res.status(400).json({ code: 400, message: '分类名称不能为空' });
  }

  // 先验证分类属于当前用户且不是默认分类
  db.get('SELECT is_default FROM categories WHERE id = ? AND user_id = ?', [categoryId, userId], (err, category) => {
    if (err || !category) {
      return res.status(404).json({ code: 404, message: '分类不存在' });
    }
    
    db.run('UPDATE categories SET name = ? WHERE id = ?', [name, categoryId], (err) => {
      if (err) {
        return res.status(500).json({ code: 500, message: '更新失败' });
      }
      res.json({ code: 200, message: '更新成功' });
    });
  });
});

// DELETE /api/categories/:id - 删除分类
router.delete('/:id', (req, res) => {
  const categoryId = req.params.id;
  const userId = req.userId;

  db.get('SELECT is_default FROM categories WHERE id = ? AND user_id = ?', [categoryId, userId], (err, category) => {
    if (err || !category) {
      return res.status(404).json({ code: 404, message: '分类不存在' });
    }
    if (category.is_default === 1) {
      return res.status(400).json({ code: 400, message: '默认分类不可删除' });
    }

    // 查找用户的默认分类
    db.get('SELECT id FROM categories WHERE user_id = ? AND is_default = 1', [userId], (err, defaultCategory) => {
      if (err || !defaultCategory) {
        return res.status(500).json({ code: 500, message: '未找到默认分类' });
      }

      // 事务：将该分类下的照片移到默认分类，然后删除分类
      db.run('BEGIN TRANSACTION');
      db.run('UPDATE photos SET category_id = ? WHERE category_id = ?', [defaultCategory.id, categoryId], (err) => {
        if (err) {
          db.run('ROLLBACK');
          return res.status(500).json({ code: 500, message: '移动照片失败' });
        }
        db.run('DELETE FROM categories WHERE id = ?', [categoryId], (err) => {
          if (err) {
            db.run('ROLLBACK');
            return res.status(500).json({ code: 500, message: '删除分类失败' });
          }
          db.run('COMMIT');
          res.json({ code: 200, message: '删除成功' });
        });
      });
    });
  });
});

module.exports = router;