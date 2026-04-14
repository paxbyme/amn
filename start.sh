#!/bin/bash
# MeetingMind — start backend + frontend

set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"

# ── check .env ────────────────────────────────────────────────────────────────
if [ ! -f "$BACKEND/.env" ]; then
  echo "⚠️  No .env found — copying example"
  cp "$BACKEND/.env.example" "$BACKEND/.env"
  echo "→ Edit $BACKEND/.env and add your API keys, then re-run this script."
  exit 1
fi

# ── backend ───────────────────────────────────────────────────────────────────
cd "$BACKEND"
if [ ! -d "venv" ]; then
  echo "▶ Creating Python venv…"
  python3 -m venv venv
fi
source venv/bin/activate
echo "▶ Installing backend dependencies…"
pip install -q -r requirements.txt

echo "▶ Starting backend (port 8000)…"
python main.py &
BACKEND_PID=$!

# ── frontend ──────────────────────────────────────────────────────────────────
cd "$FRONTEND"
if [ ! -d "node_modules" ]; then
  echo "▶ Installing frontend dependencies…"
  npm install --silent
fi

echo "▶ Starting frontend (port 5173)…"
npm run dev &
FRONTEND_PID=$!

# ── cleanup on exit ───────────────────────────────────────────────────────────
trap "echo ''; echo 'Stopping…'; kill $BACKEND_PID $FRONTEND_PID 2>/dev/null" INT TERM

echo ""
echo "✅ MeetingMind running"
echo "   Dashboard → http://localhost:5173"
echo "   API docs  → http://localhost:8000/docs"
echo ""
echo "Press Ctrl+C to stop."
wait
