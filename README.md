# Flow AI — Complete Platform

Your full Flow AI build with the new redesigned dashboard.

```
flow-platform/
├── api/          ← Backend (Node.js). Run this first.
├── marketing/    ← Landing page (open in browser)
└── dashboard/    ← Login + Redesigned dashboard with WhatsApp
```

---

## ⚡ How to run it (3 steps)

### Step 1 — Start the API

```bash
cd api
npm install
npm run dev
```

You should see:
```
🚀 Flow API on http://localhost:4000
   Health: http://localhost:4000/api/health
⏰ Scheduler started
```

**Leave this terminal open.**

### Step 2 — Open the marketing site

Double-click `marketing/index.html` in File Explorer → opens in your browser.

### Step 3 — Sign up

Click **Start free** → enter email + password → Create account → land on dashboard.

---

## 🆕 What's new in this version

**New redesigned dashboard with:**
- Visual flow builder with nodes & connections (canvas-based)
- WhatsApp section with Twilio integration UI + AI message simulator
- AI Assistant chat (helps you design flows)
- Build-in-public tweet generator
- New design system (green #00E887 + purple #7C3AED, Space Grotesk + Tabler icons)

**New backend endpoint:**
- `POST /api/ai/generate` — Backend Claude proxy. Dashboard now calls this instead of Anthropic directly (avoids CORS errors and keeps API key server-side)

**New connector:**
- **WhatsApp** — `new_message` trigger, `send_message` action (Twilio stub for now)

**Auth in dashboard:**
- Reads JWT from localStorage on load
- Redirects to login if missing/expired
- Sidebar shows your email + plan + sign-out button
- "My Flows" page loads real automations from your account

---

## 🛠 What's real and what's stub

| Piece | Status |
|---|---|
| Signup / login / JWT auth | ✅ Real |
| Workflow execution engine | ✅ Real |
| Scheduler (Schedule trigger) | ✅ Real (every minute) |
| Claude API connector & dashboard AI helper | ✅ Real when `ANTHROPIC_API_KEY` set |
| Notion connector | ✅ Real when `NOTION_API_KEY` + `NOTION_PARENT_PAGE_ID` set |
| Gmail / Calendar connectors | 🟡 Mock data |
| WhatsApp connector | 🟡 Mock (Twilio not yet wired) |
| Stripe / PayPal billing | ❌ Not wired |

---

## 🔐 Environment variables

Create `api/.env` (copy `api/.env.example`):

```
PORT=4000
JWT_SECRET=replace-with-a-long-random-string
ANTHROPIC_API_KEY=sk-ant-...
NOTION_API_KEY=ntn_...
NOTION_PARENT_PAGE_ID=
```

**Set the keys to enable real Claude + Notion calls.**

### Get a Notion key:
1. https://www.notion.so/profile/integrations → "+ New integration"
2. Type: **Internal**, then copy the **Internal Integration Secret**
3. Create a Notion page → "..." → **Connections** → connect to your integration
4. Copy the 32-character ID at the end of the page URL

### Get a Claude key:
https://console.anthropic.com/settings/keys

---

## 📂 File map

```
api/
├── server.js              # Express entry, port 4000
├── db/index.js            # SQLite schema (Node 22's node:sqlite)
├── routes/
│   ├── auth.js            # /api/auth/signup, /signin, /me
│   ├── automations.js     # /api/automations + /api/connectors
│   ├── intake.js          # /api/intake (done-for-you form)
│   └── ai.js              # /api/ai/generate (Claude proxy) ← NEW
├── connectors/index.js    # Gmail, Notion, Calendar, Schedule, Claude, WhatsApp
├── engine/executor.js     # Runs workflow steps in order
└── scheduler.js           # Cron — fires scheduled automations every minute

marketing/
└── index.html             # Landing page with brand logos

dashboard/
├── login.html             # Sign in / Sign up
└── dashboard.html         # NEW redesigned app — WhatsApp, Flow Builder, AI Assistant
```

---

## 🚧 Common issues

| Problem | Fix |
|---|---|
| `Sign in failed: Failed to fetch` | API isn't running. `cd api && npm run dev` |
| Dashboard redirects back to login immediately | JWT expired or removed. Sign in again |
| AI Assistant shows fallback messages | `ANTHROPIC_API_KEY` not set in `api/.env` (or the key is invalid) |
| Notion page not appearing | Check `NOTION_PARENT_PAGE_ID` is correct AND the page is shared with your integration |
| Login button does nothing | Browser blocks `file://` fetches. Run `cd marketing && python -m http.server 5173`, open http://localhost:5173 |
| `npm.ps1 cannot be loaded` (Windows) | `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser` (run in admin PowerShell) |
| `node:sqlite not found` | Need Node.js 22+. Run `node --version` |
