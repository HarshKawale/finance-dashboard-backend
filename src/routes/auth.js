const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const { randomUUID: uuidv4 } = require('crypto');
const db = require('../models/db');
const { JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

const registerSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(['viewer', 'analyst', 'admin']).optional(),
});

router.post('/register', (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const id = uuidv4();
    const hash = bcrypt.hashSync(data.password, 10);
    const role = data.role || 'viewer';

    db.prepare(`
      INSERT INTO users (id, name, email, password, role, status)
      VALUES (?, ?, ?, ?, ?, 'active')
    `).run(id, data.name, data.email, hash, role);

    const token = jwt.sign({ id, email: data.email, role }, JWT_SECRET, { expiresIn: '1d' });
    res.status(201).json({ token, user: { id, name: data.name, email: data.email, role } });
  } catch (err) {
    next(err);
  }
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

router.post('/login', (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(data.email);

    if (!user || user.status !== 'active') {
      return res.status(401).json({ error: 'Unauthorized: invalid credentials or inactive account' });
    }

    if (!bcrypt.compareSync(data.password, user.password)) {
      return res.status(401).json({ error: 'Unauthorized: invalid credentials' });
    }

    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '1d' });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
