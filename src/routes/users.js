const express = require('express');
const { z } = require('zod');
const { randomUUID: uuidv4 } = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../models/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/', authorize('admin'), (req, res, next) => {
  try {
    const { role, status, page = 1, limit = 10 } = req.query;
    let query = 'SELECT id, name, email, role, status, created_at FROM users WHERE 1=1';
    const params = [];

    if (role) {
      query += ' AND role = ?';
      params.push(role);
    }
    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }

    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(Number(limit), (Number(page) - 1) * Number(limit));

    const users = db.prepare(query).all(...params);
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', (req, res, next) => {
  try {
    if (req.user.role !== 'admin' && req.user.id !== req.params.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const user = db.prepare('SELECT id, name, email, role, status, created_at FROM users WHERE id = ?').get(req.params.id);
    if (!user) return res.status(404).json({ error: 'Not found' });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

const createUserSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(['viewer', 'analyst', 'admin']),
});

router.post('/', authorize('admin'), (req, res, next) => {
  try {
    const data = createUserSchema.parse(req.body);
    const id = uuidv4();
    const hash = bcrypt.hashSync(data.password, 10);

    db.prepare(`
      INSERT INTO users (id, name, email, password, role, status)
      VALUES (?, ?, ?, ?, ?, 'active')
    `).run(id, data.name, data.email, hash, data.role);

    res.status(201).json({ user: { id, name: data.name, email: data.email, role: data.role } });
  } catch (err) {
    next(err);
  }
});

const updateUserSchema = z.object({
  name: z.string().min(1).optional(),
  role: z.enum(['viewer', 'analyst', 'admin']).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

router.patch('/:id', authorize('admin'), (req, res, next) => {
  try {
    const data = updateUserSchema.parse(req.body);
    const updates = [];
    const params = [];
    
    if (data.name) { updates.push('name = ?'); params.push(data.name); }
    if (data.role) { updates.push('role = ?'); params.push(data.role); }
    if (data.status) { updates.push('status = ?'); params.push(data.status); }

    if (updates.length === 0) return res.json({ message: 'No updates provided' });

    params.push(req.params.id);
    const result = db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);

    if (result.changes === 0) return res.status(404).json({ error: 'Not found' });
    res.json({ message: 'User updated successfully' });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authorize('admin'), (req, res, next) => {
  try {
    if (req.user.id === req.params.id) {
      return res.status(400).json({ error: 'Cannot delete own account' });
    }
    const result = db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ error: 'Not found' });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
