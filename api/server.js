import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import './db/index.js';

import authRouter from './routes/auth.js';
import automationsRouter, { connectorsRouter } from './routes/automations.js';
import intakeRouter from './routes/intake.js';
import aiRouter from './routes/ai.js';
import { startScheduler } from './scheduler.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'flow-api', time: new Date().toISOString() });
});

app.use('/api/auth', authRouter);
app.use('/api', intakeRouter);
app.use('/api/automations', automationsRouter);
app.use('/api/connectors', connectorsRouter);
app.use('/api/ai', aiRouter);

app.use((err, req, res, next) => {
  console.error('[error]', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`\n🚀 Flow API on http://localhost:${PORT}`);
  console.log(`   Health: http://localhost:${PORT}/api/health\n`);
  startScheduler();
});
