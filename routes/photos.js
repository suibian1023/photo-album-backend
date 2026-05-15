const express = require('express');
const fs = require('fs');
const path = require('path');
const { db } = require('../database/db');
const auth = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();
router.use(auth);

// GET /api/photos - 获取照片列表（可按 categoryId 筛选）
router.get('/', (req, res) => {
  const { categoryId } = req.query;
  const userId = req.userId;
  let sql = 'SELECT * FROM photos WHERE user_id = ?';
  let params = [userId];

  if (categoryId) {
    sql += ' AND category_id = ?';
    params.push(categoryId);
  }
  sql += ' ORDER BY created_at DESC';

  db.all(sql, params, (err, photos) => {
    if (err) {
      return res.status(500).json({ code: 500, message: '查询失败' });
    }
    // 给每个照片加上完整的访问URL
    const photosWithUrl = photos.map(photo => ({
      ...photo,
      url: `http://localhost:${process.env.PORT || 3000}${photo.url}`
    }));
    res.json({ code: 200, data: photosWithUrl });
  });
});

// POST /api/photos - 上传照片
router.post('/', upload.single('file'), (req, res) => {
  const { categoryId } = req.body;
  const userId = req.userId;

  if (!req.file) {
    return res.status(400).json({ code: 400, message: '请选择要上传的文件' });
  }
  if (!categoryId) {
    return res.status(400).json({ code: 400, message: '请选择分类' });
  }

  // 验证分类属于当前用户
  db.get('SELECT id FROM categories WHERE id = ? AND user_id = ?', [categoryId, userId], (err, category) => {
    if (err || !category) {
      return res.status(404).json({ code: 404, message: '分类不存在或无权限' });
    }

    const fileUrl = `/uploads/${req.file.filename}`;
    db.run(
      'INSERT INTO photos (name, url, size, category_id, user_id) VALUES (?, ?, ?, ?, ?)',
      [req.file.originalname, fileUrl, req.file.size, categoryId, userId],
      function(err) {
        if (err) {
          return res.status(500).json({ code: 500, message: '保存照片信息失败' });
        }
        res.json({
          code: 200,
          message: '上传成功',
          data: {
            id: this.lastID,
            name: req.file.originalname,
            url: `http://localhost:${process.env.PORT || 3000}${fileUrl}`,
            size: req.file.size,
            categoryId: parseInt(categoryId)
          }
        });
      }
    );
  });
});

// DELETE /api/photos/:id - 删除照片
router.delete('/:id', (req, res) => {
  const photoId = req.params.id;
  const userId = req.userId;

  // 先查询照片信息，验证权限并获取文件路径
  db.get('SELECT url FROM photos WHERE id = ? AND user_id = ?', [photoId, userId], (err, photo) => {
    if (err || !photo) {
      return res.status(404).json({ code: 404, message: '照片不存在或无权限' });
    }

    // 删除数据库记录
    db.run('DELETE FROM photos WHERE id = ?', [photoId], (err) => {
      if (err) {
        return res.status(500).json({ code: 500, message: '删除失败' });
      }

      // 删除物理文件
      const filePath = path.join(__dirname, '..', photo.url);
      fs.unlink(filePath, (fsErr) => {
        if (fsErr) console.error('删除文件失败:', fsErr);
        // 即使文件删除失败也返回成功，因为数据库记录已删除
        res.json({ code: 200, message: '删除成功' });
      });
    });
  });
});

module.exports = router;