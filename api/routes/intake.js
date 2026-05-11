import express from 'express';
import db from '../db/index.js';
const router = express.Router();

router.post('/intake', (req, res) => {
  const { name, email, description, budget } = req.body;
  if (!name || !email || !description) return res.status(400).json({ error: 'Required fields missing' });
  const r = db.prepare(`INSERT INTO intake_requests (name, email, description, budget) VALUES (?, ?, ?, ?)`)
    .run(name, email, description, budget || null);
  res.status(201).json({ ok: true, id: r.lastInsertRowid });
});

export default router;
