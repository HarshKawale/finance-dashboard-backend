const express = require('express');
const db = require('../models/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/summary', (req, res, next) => {
  try {
    const { start_date, end_date } = req.query;
    let condition = 'deleted_at IS NULL';
    const params = [];

    if (start_date) {
      condition += ' AND date >= ?';
      params.push(start_date);
    }
    if (end_date) {
      condition += ' AND date <= ?';
      params.push(end_date);
    }

    const records = db.prepare(`SELECT amount, type FROM financial_records WHERE ${condition}`).all(...params);
    let totalIncome = 0;
    let totalExpenses = 0;
    
    records.forEach(r => {
      if (r.type === 'income') totalIncome += r.amount;
      else if (r.type === 'expense') totalExpenses += r.amount;
    });

    res.json({
      total_income: parseFloat(totalIncome.toFixed(2)),
      total_expenses: parseFloat(totalExpenses.toFixed(2)),
      net_balance: parseFloat((totalIncome - totalExpenses).toFixed(2)),
      record_count: records.length,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/categories', (req, res, next) => {
  try {
    const { type, start_date, end_date } = req.query;
    let condition = 'deleted_at IS NULL';
    const params = [];

    if (type) {
      condition += ' AND type = ?';
      params.push(type);
    }
    if (start_date) {
      condition += ' AND date >= ?';
      params.push(start_date);
    }
    if (end_date) {
      condition += ' AND date <= ?';
      params.push(end_date);
    }

    const rows = db.prepare(`
      SELECT type, category, SUM(amount) as total
      FROM financial_records 
      WHERE ${condition}
      GROUP BY type, category
      ORDER BY total DESC
    `).all(...params);

    res.json({ categories: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/trends', authorize('analyst'), (req, res, next) => {
  try {
    // period can be 'monthly' or 'weekly'. sqlite strftime('%Y-%m') for monthly, strftime('%Y-%W') for weekly
    const { period = 'monthly' } = req.query;
    let groupFormat = "'%Y-%m'";
    if (period === 'weekly') {
      groupFormat = "'%Y-%W'";
    }

    const rows = db.prepare(`
      SELECT 
        strftime(${groupFormat}, date) as period,
        SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as income,
        SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as expense
      FROM financial_records
      WHERE deleted_at IS NULL
      GROUP BY period
      ORDER BY period ASC
    `).all();

    res.json({ trends: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/recent', (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 10, 50);
    const records = db.prepare(`
      SELECT * FROM financial_records 
      WHERE deleted_at IS NULL 
      ORDER BY date DESC, created_at DESC 
      LIMIT ?
    `).all(limit);

    res.json({ records });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
