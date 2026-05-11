import db from '../db/index.js';
import { getConnector } from '../connectors/index.js';

export async function executeAutomation(automationId, userId) {
  const automation = db.prepare('SELECT * FROM automations WHERE id = ? AND user_id = ?')
    .get(automationId, userId);
  if (!automation) throw new Error('Automation not found');

  const steps = db.prepare(
    'SELECT * FROM workflow_steps WHERE automation_id = ? ORDER BY step_order ASC'
  ).all(automationId);
  if (steps.length === 0) throw new Error('Automation has no workflow steps');

  const runResult = db.prepare(
    `INSERT INTO runs (automation_id, user_id, status) VALUES (?, ?, 'running')`
  ).run(automationId, userId);
  const runId = runResult.lastInsertRowid;

  const log = [];
  const context = { trigger: null, actions: [] };
  let runStatus = 'success';

  try {
    for (const step of steps) {
      const startedAt = new Date().toISOString();
      const connector = getConnector(step.connector);
      if (!connector) throw new Error(`Unknown connector: ${step.connector}`);

      const config = JSON.parse(step.config || '{}');
      const handlers = step.type === 'trigger' ? connector.triggers : connector.actions;
      const handler = handlers.find(h => h.key === step.action || h.label === step.action) || handlers[0];
      if (!handler) throw new Error(`No ${step.type}s for ${step.connector}`);

      try {
        const result = await handler.run(config, context);
        log.push({
          step_order: step.step_order, type: step.type,
          connector: step.connector, action: handler.label || step.action,
          status: 'ok', started_at: startedAt,
          finished_at: new Date().toISOString(), output: result,
        });
        if (step.type === 'trigger') {
          if (!result.fired) { log.push({ status: 'trigger_not_fired' }); break; }
          context.trigger = result;
        } else {
          context.actions.push(result);
        }
      } catch (stepErr) {
        log.push({
          step_order: step.step_order, connector: step.connector,
          action: step.action, status: 'failed', error: stepErr.message,
        });
        throw stepErr;
      }
    }
  } catch (err) {
    runStatus = 'failed';
    log.push({ status: 'failed', error: err.message });
  }

  const finishedAt = new Date().toISOString();
  db.prepare(`UPDATE runs SET status = ?, finished_at = ?, log = ? WHERE id = ?`)
    .run(runStatus, finishedAt, JSON.stringify(log), runId);
  db.prepare(`UPDATE automations SET last_run = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(finishedAt, automationId);

  return { runId, status: runStatus, log };
}
