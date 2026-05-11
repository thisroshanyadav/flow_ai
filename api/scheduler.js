import cron from 'node-cron';
import db from './db/index.js';
import { executeAutomation } from './engine/executor.js';

export function startScheduler() {
  cron.schedule('* * * * *', async () => {
    const activeAutos = db.prepare(
      `SELECT a.* FROM automations a
       JOIN workflow_steps ws ON ws.automation_id = a.id
       WHERE a.status = 'active' AND ws.type = 'trigger' AND ws.connector = 'Schedule' AND ws.step_order = 0`
    ).all();

    for (const auto of activeAutos) {
      try {
        console.log(`[scheduler] running automation ${auto.id} (${auto.name})`);
        await executeAutomation(auto.id, auto.user_id);
      } catch (err) {
        console.error(`[scheduler] automation ${auto.id} failed:`, err.message);
      }
    }
  });
  console.log('⏰ Scheduler started');
}
