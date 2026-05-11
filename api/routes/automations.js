import express from 'express';
import db from '../db/index.js';
import { requireAuth } from './auth.js';
import { executeAutomation } from '../engine/executor.js';
import { CONNECTOR_REGISTRY } from '../connectors/index.js';

const router = express.Router();
router.use(requireAuth);

function hydrate(automation) {
  if (!automation) return null;
  const steps = db.prepare(
    'SELECT * FROM workflow_steps WHERE automation_id = ? ORDER BY step_order ASC'
  ).all(automation.id);
  return {
    ...automation,
    triggers: steps.filter(s => s.type === 'trigger').length,
    actions: steps.filter(s => s.type === 'action').length,
    workflow: steps.map(s => ({
      id: `${s.type}-${s.id}`, type: s.type,
      connector: s.connector, action: s.action,
      config: JSON.parse(s.config || '{}'),
    })),
  };
}

router.get('/', (req, res) => {
  const rows = db.prepare(
    'SELECT * FROM automations WHERE user_id = ? ORDER BY updated_at DESC'
  ).all(req.user.userId);
  res.json(rows.map(hydrate));
});

router.post('/', (req, res) => {
  const { name, status = 'active', workflow = [] } = req.body;
  if (!name) return res.status(400).json({ error: 'Name required' });
  let id;
  db.exec('BEGIN');
  try {
    const r = db.prepare('INSERT INTO automations (user_id, name, status) VALUES (?, ?, ?)').run(req.user.userId, name, status);
    id = r.lastInsertRowid;
    const insertStep = db.prepare(
      'INSERT INTO workflow_steps (automation_id, step_order, type, connector, action, config) VALUES (?, ?, ?, ?, ?, ?)'
    );
    workflow.forEach((step, i) => insertStep.run(id, i, step.type, step.connector, step.action || '', JSON.stringify(step.config || {})));
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: err.message });
  }
  res.status(201).json(hydrate(db.prepare('SELECT * FROM automations WHERE id = ?').get(id)));
});

router.put('/:id', (req, res) => {
  const { name, status, workflow } = req.body;
  const id = req.params.id;
  const existing = db.prepare('SELECT * FROM automations WHERE id = ? AND user_id = ?').get(id, req.user.userId);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  db.exec('BEGIN');
  try {
    db.prepare(`UPDATE automations SET name = ?, status = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(name ?? existing.name, status ?? existing.status, id);
    if (Array.isArray(workflow)) {
      db.prepare('DELETE FROM workflow_steps WHERE automation_id = ?').run(id);
      const insertStep = db.prepare(
        'INSERT INTO workflow_steps (automation_id, step_order, type, connector, action, config) VALUES (?, ?, ?, ?, ?, ?)'
      );
      workflow.forEach((step, i) => insertStep.run(id, i, step.type, step.connector, step.action || '', JSON.stringify(step.config || {})));
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: err.message });
  }
  res.json(hydrate(db.prepare('SELECT * FROM automations WHERE id = ?').get(id)));
});

router.delete('/:id', (req, res) => {
  const r = db.prepare('DELETE FROM automations WHERE id = ? AND user_id = ?').run(req.params.id, req.user.userId);
  if (r.changes === 0) return res.status(404).json({ error: 'Not found' });
  res.status(204).send();
});

router.post('/:id/run', async (req, res) => {
  try {
    const result = await executeAutomation(req.params.id, req.user.userId);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/toggle', (req, res) => {
  const a = db.prepare('SELECT * FROM automations WHERE id = ? AND user_id = ?').get(req.params.id, req.user.userId);
  if (!a) return res.status(404).json({ error: 'Not found' });
  const newStatus = a.status === 'active' ? 'paused' : 'active';
  db.prepare(`UPDATE automations SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(newStatus, req.params.id);
  res.json(hydrate(db.prepare('SELECT * FROM automations WHERE id = ?').get(req.params.id)));
});

router.get('/:id/runs', (req, res) => {
  const a = db.prepare('SELECT id FROM automations WHERE id = ? AND user_id = ?').get(req.params.id, req.user.userId);
  if (!a) return res.status(404).json({ error: 'Not found' });
  res.json(db.prepare('SELECT * FROM runs WHERE automation_id = ? ORDER BY started_at DESC LIMIT 50').all(req.params.id));
});

const connectorsRouter = express.Router();
connectorsRouter.use(requireAuth);

connectorsRouter.get('/', (req, res) => {
  res.json(Object.values(CONNECTOR_REGISTRY).map(c => ({
    name: c.name, icon: c.icon, color: c.color,
    logo: c.logo || null, invert: !!c.invert,
    triggers: c.triggers.map(t => ({ key: t.key, label: t.label })),
    actions: c.actions.map(a => ({ key: a.key, label: a.label })),
  })));
});

connectorsRouter.get('/connections', (req, res) => {
  res.json(db.prepare('SELECT connector, connected_at FROM connector_credentials WHERE user_id = ?').all(req.user.userId));
});

connectorsRouter.post('/connections/:connector', (req, res) => {
  db.prepare(`INSERT INTO connector_credentials (user_id, connector, credentials) VALUES (?, ?, ?)
    ON CONFLICT(user_id, connector) DO UPDATE SET credentials = excluded.credentials, connected_at = datetime('now')`)
    .run(req.user.userId, req.params.connector, JSON.stringify({ stub: true }));
  res.json({ ok: true, connector: req.params.connector });
});

connectorsRouter.delete('/connections/:connector', (req, res) => {
  db.prepare('DELETE FROM connector_credentials WHERE user_id = ? AND connector = ?')
    .run(req.user.userId, req.params.connector);
  res.status(204).send();
});

export default router;
export { connectorsRouter };
