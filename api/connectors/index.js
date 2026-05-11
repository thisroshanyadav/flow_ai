function interpolate(template, context) {
  if (!template || typeof template !== 'string' || !context) return template;
  return template.replace(/\{\{([^}]+)\}\}/g, (_, path) => {
    const keys = path.trim().split('.');
    let val = context;
    for (const k of keys) {
      val = val?.[k];
      if (val === undefined) return '';
    }
    return typeof val === 'object' ? JSON.stringify(val) : String(val);
  });
}

const gmail = {
  name: 'Gmail', icon: '📧', color: '#EA4335',
  logo: 'https://cdn.simpleicons.org/gmail/EA4335',
  invert: false,
  triggers: [{
    key: 'new_email', label: 'New Email',
    async run() {
      return {
        fired: true,
        data: {
          from: 'sender@example.com',
          subject: '[Mock] New email about Q4 planning',
          body: 'Hi team, we need to align on Q4 priorities. Attaching the deck.',
          received_at: new Date().toISOString(),
        },
      };
    },
  }],
  actions: [{
    key: 'send_email', label: 'Send Email',
    async run(config, context) {
      return {
        sent: true,
        to: interpolate(config.to || 'me@example.com', context),
        subject: interpolate(config.subject || 'Hello from Flow', context),
        message_id: `mock-${Date.now()}`,
      };
    },
  }],
};

const notion = {
  name: 'Notion', icon: '📝', color: '#000000',
  logo: 'https://cdn.simpleicons.org/notion',
  invert: true,
  triggers: [],
  actions: [{
    key: 'create_page', label: 'Create Page',
    async run(config, context) {
      const apiKey = process.env.NOTION_API_KEY;
      const parentPageId = config.parent_page_id || process.env.NOTION_PARENT_PAGE_ID;

      const title = interpolate(
        config.title || context?.trigger?.data?.subject || 'Untitled',
        context
      );

      // Build page body — combine config.content with any AI output from previous steps
      let bodyText = interpolate(config.content || '', context);
      if (!bodyText) {
        // No explicit content — try to use the last Claude action's output
        const lastClaude = context?.actions?.slice().reverse().find(a => a?.text);
        if (lastClaude?.text) {
          bodyText = lastClaude.text;
        } else if (context?.trigger?.data) {
          bodyText = JSON.stringify(context.trigger.data, null, 2);
        }
      }

      // No API key → fall back to mock (so workflows still "work" for testing)
      if (!apiKey || !parentPageId) {
        return {
          created: true,
          page_id: `mock-page-${Date.now()}`,
          title,
          mock: true,
          reason: !apiKey
            ? 'NOTION_API_KEY not set in .env'
            : 'NOTION_PARENT_PAGE_ID not set (or pass parent_page_id in step config)',
        };
      }

      try {
        const response = await fetch('https://api.notion.com/v1/pages', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Notion-Version': '2022-06-28',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            parent: { page_id: parentPageId.replace(/-/g, '') },
            properties: {
              title: {
                title: [{ text: { content: title.slice(0, 2000) } }],
              },
            },
            children: bodyText
              ? [{
                  object: 'block',
                  type: 'paragraph',
                  paragraph: {
                    rich_text: [{
                      type: 'text',
                      text: { content: String(bodyText).slice(0, 2000) },
                    }],
                  },
                }]
              : [],
          }),
        });

        if (!response.ok) {
          const errBody = await response.text();
          throw new Error(`Notion API ${response.status}: ${errBody.slice(0, 300)}`);
        }

        const data = await response.json();
        return {
          created: true,
          page_id: data.id,
          url: data.url,
          title,
        };
      } catch (err) {
        throw new Error(`Notion create_page failed: ${err.message}`);
      }
    },
  }],
};

const calendar = {
  name: 'Google Calendar', icon: '📅', color: '#4285F4',
  logo: 'https://cdn.simpleicons.org/googlecalendar/4285F4',
  invert: false,
  triggers: [{
    key: 'event_starts', label: 'Event Starting Soon',
    async run() {
      return { fired: true, data: { event_id: `evt-${Date.now()}`, title: '[Mock] Meeting' } };
    },
  }],
  actions: [{
    key: 'create_event', label: 'Create Event',
    async run(config) {
      return { created: true, event_id: `evt-${Date.now()}`, title: config.title };
    },
  }],
};

const schedule = {
  name: 'Schedule', icon: '⏰', color: '#10B981',
  logo: null, invert: false,
  triggers: [{
    key: 'cron', label: 'On Schedule',
    async run() {
      return { fired: true, data: { triggered_at: new Date().toISOString() } };
    },
  }],
  actions: [],
};

const claudeApi = {
  name: 'Claude API', icon: '🤖', color: '#9333EA',
  logo: 'https://cdn.simpleicons.org/anthropic',
  invert: true,
  triggers: [],
  actions: [
    {
      key: 'generate_text', label: 'Generate Text',
      async run(config, context) {
        const apiKey = process.env.ANTHROPIC_API_KEY;
        const prompt = interpolate(config.prompt || 'Hello!', context);

        if (!apiKey) {
          return { generated: true, text: `[Stub - set ANTHROPIC_API_KEY] You asked: "${prompt}"` };
        }
        try {
          const response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
            body: JSON.stringify({
              model: config.model || 'claude-sonnet-4-6',
              max_tokens: config.max_tokens || 1024,
              messages: [{ role: 'user', content: prompt }],
            }),
          });
          if (!response.ok) {
            const errBody = await response.text();
            throw new Error(`API ${response.status}: ${errBody.slice(0, 300)}`);
          }
          const data = await response.json();
          const text = data.content?.map(c => c.text).filter(Boolean).join('\n') || '';
          return { generated: true, text, model: data.model, usage: data.usage };
        } catch (err) {
          throw new Error(`Claude API: ${err.message}`);
        }
      },
    },
    {
      key: 'summarize', label: 'Summarize',
      async run(config, context) {
        const input = config.input || JSON.stringify(context?.trigger?.data || {});
        return claudeApi.actions[0].run({ ...config, prompt: `Summarize this in 2-3 sentences:\n\n${input}` }, context);
      },
    },
  ],
};

const whatsapp = {
  name: 'WhatsApp', icon: '💬', color: '#25D366',
  logo: 'https://cdn.simpleicons.org/whatsapp/25D366',
  invert: false,
  triggers: [{
    key: 'new_message', label: 'New Message',
    async run() {
      return {
        fired: true,
        data: {
          from: '+919876543210',
          message: '[Mock] Customer inquiry about pricing',
          received_at: new Date().toISOString(),
        },
      };
    },
  }],
  actions: [{
    key: 'send_message', label: 'Send Message',
    async run(config, context) {
      const to = interpolate(config.to || context?.trigger?.data?.from || '', context);
      const message = interpolate(config.message || '', context);
      // Real implementation would call Twilio WhatsApp API here
      return {
        sent: true,
        message_sid: `mock-wa-${Date.now()}`,
        to, message,
        mock: true,
        reason: 'Twilio credentials not yet wired — set TWILIO_* in .env to enable real sending',
      };
    },
  }],
};

export const CONNECTOR_REGISTRY = {
  Gmail: gmail,
  Notion: notion,
  'Google Calendar': calendar,
  Schedule: schedule,
  'Claude API': claudeApi,
  WhatsApp: whatsapp,
};

export function getConnector(name) {
  return CONNECTOR_REGISTRY[name];
}
