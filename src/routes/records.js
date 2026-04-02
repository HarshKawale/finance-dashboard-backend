const express = require('express');
const { z } = require('zod');
const { randomUUID: uuidv4 } = require('crypto');
const db = require('../models/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

// GET /records
router.get('/', (req, res, next) => {
  try {
    const { type, category, start_date, end_date, search, page = 1, limit = 10 } = req.query;
    
    let query = 'SELECT * FROM financial_records WHERE deleted_at IS NULL';
    const params = [];

    if (type) { query += ' AND type = ?'; params.push(type); }
    if (category) { query += ' AND category = ?'; params.push(category); }
    if (start_date) { query += ' AND date >= ?'; params.push(start_date); }
    if (end_date) { query += ' AND date <= ?'; params.push(end_date); }
    if (search) { query += ' AND notes LIKE ?'; params.push(`%${search}%`); }

    query += ' ORDER BY date DESC LIMIT ? OFFSET ?';
    params.push(Number(limit), (Number(page) - 1) * Number(limit));

    const records = db.prepare(query).all(...params);
    res.json({ records });
  } catch (err) {
    next(err);
  }
});

// GET /records/:id
router.get('/:id', (req, res, next) => {
  try {
    const record = db.prepare('SELECT * FROM financial_records WHERE id = ? AND deleted_at IS NULL').get(req.params.id);
    if (!record) return res.status(404).json({ error: 'Not found' });
    res.json({ record });
  } catch (err) {
    next(err);
  }
});

const createRecordSchema = z.object({
  amount: z.number().positive(),
  type: z.enum(['income', 'expense']),
  category: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format must be YYYY-MM-DD'),
  notes: z.string().optional(),
});

// POST /records
router.post('/', authorize('analyst'), (req, res, next) => {
  try {
    const data = createRecordSchema.parse(req.body);
    const id = uuidv4();

    db.prepare(`
      INSERT INTO financial_records (id, user_id, amount, type, category, date, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.user.id, data.amount, data.type, data.category, data.date, data.notes || null);

    res.status(201).json({ record: { id, user_id: req.user.id, ...data } });
  } catch (err) {
    next(err);
  }
});

const updateRecordSchema = createRecordSchema.partial();

// PATCH /records/:id
router.patch('/:id', authorize('analyst'), (req, res, next) => {
  try {
    const record = db.prepare('SELECT * FROM financial_records WHERE id = ? AND deleted_at IS NULL').get(req.params.id);
    if (!record) return res.status(404).json({ error: 'Not found' });

    if (req.user.role !== 'admin' && record.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden: can only edit own records' });
    }

    const data = updateRecordSchema.parse(req.body);
    const updates = [];
    const params = [];

    ['amount', 'type', 'category', 'date', 'notes'].forEach((field) => {
      if (data[field] !== undefined) {
        updates.push(`${field} = ?`);
        params.push(data[field]);
      }
    });

    if (updates.length === 0) return res.json({ message: 'No updates provided' });

    params.push(req.params.id);
    db.prepare(`UPDATE financial_records SET ${updates.join(', ')} WHERE id = ?`).run(...params);

    res.json({ message: 'Record updated successfully' });
  } catch (err) {
    next(err);
  }
});

// DELETE /records/:id
router.delete('/:id', authorize('analyst'), (req, res, next) => {
  try {
    const record = db.prepare('SELECT * FROM financial_records WHERE id = ? AND deleted_at IS NULL').get(req.params.id);
    if (!record) return res.status(404).json({ error: 'Not found' });

    if (req.user.role !== 'admin' && record.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden: can only delete own records' });
    }

    // Soft delete
    db.prepare(`UPDATE financial_records SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?`).run(req.params.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
