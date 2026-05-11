// Proxy endpoint for Claude API — used by the dashboard so the API key
// never goes to the browser, and CORS is handled.
import express from 'express';
import { requireAuth } from './auth.js';

const router = express.Router();

router.post('/generate', requireAuth, async (req, res, next) => {
  try {
    const { prompt, system, max_tokens } = req.body || {};
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'prompt is required' });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      // Graceful fallback so the UI still works without a key
      return res.json({
        text: `[Stub] Set ANTHROPIC_API_KEY in api/.env to enable real AI responses. Your prompt was: "${prompt.slice(0, 100)}"`,
        stub: true,
      });
    }

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: Math.min(Number(max_tokens) || 1024, 4096),
        ...(system ? { system } : {}),
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) {
      const errBody = await response.text();
      return res.status(response.status).json({
        error: `Claude API error: ${errBody.slice(0, 300)}`,
      });
    }

    const data = await response.json();
    const text = data.content?.map(c => c.text).filter(Boolean).join('\n') || '';
    res.json({ text, model: data.model, usage: data.usage });
  } catch (err) {
    next(err);
  }
});

export default router;
