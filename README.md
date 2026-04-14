# MeetingMind

Turn meeting recordings into structured, actionable notes — with a Telegram bot and a team dashboard.

## Architecture

```
AMN/
├── backend/          FastAPI + Telegram bot (Python)
└── frontend/         React + Vite dashboard
```

## Prerequisites

- Python 3.11+
- Node.js 18+
- A Telegram bot token (from [@BotFather](https://t.me/BotFather))
- Anthropic API key (for Claude — meeting analysis)
- OpenAI API key (for Whisper — audio transcription)

## Setup

### 1. Backend

```bash
cd backend
cp .env.example .env
# Edit .env with your API keys

python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt

python main.py
# → API at http://localhost:8000
# → Telegram bot starts automatically
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
# → Dashboard at http://localhost:5173
```

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | Yes | From @BotFather |
| `ANTHROPIC_API_KEY` | Yes | Claude API key |
| `OPENAI_API_KEY` | Yes | Whisper transcription |
| `DASHBOARD_URL` | No | Dashboard base URL for bot links (default: http://localhost:5173) |
| `API_PORT` | No | API port (default: 8000) |

## Telegram Bot Commands

| Command | Description |
|---|---|
| `/start` | Welcome & instructions |
| `/help` | Show help |
| `/digest` | Weekly digest of all open action items, grouped by person |

**Bot accepts:**
- Voice messages (any length)
- Audio file uploads (.mp3, .m4a, .wav, etc.)
- Text transcripts (paste directly)
- Follow-up refinements: "make it shorter", "more formal", "focus on action items"

## Dashboard Pages

| Page | URL |
|---|---|
| Overview | `/` |
| Meetings list | `/meetings` |
| Meeting detail | `/meetings/:id` |
| Action Items | `/action-items` |
| Analytics | `/analytics` |

## Bonus Feature: Weekly Digest

The `/digest` command (in Telegram) or "Weekly Digest" button (in dashboard) generates a
formatted snapshot of all open action items, grouped by assignee. Copy-paste it into any
team chat to run a quick Monday morning standup.

## API Reference

```
GET    /api/meetings                    List meetings (search, date_from, date_to)
GET    /api/meetings/:id                Get meeting with action items
POST   /api/meetings                    Create meeting
PATCH  /api/meetings/:id                Update meeting
DELETE /api/meetings/:id                Delete meeting + items

GET    /api/action-items                List all action items (status, assignee filters)
POST   /api/meetings/:id/action-items   Add action item
PATCH  /api/action-items/:id            Update item (status, assignee, etc.)
DELETE /api/action-items/:id            Delete item

GET    /api/analytics                   Dashboard analytics
GET    /api/digest                      Open items grouped by assignee
```
# amn
