import os
import json
import logging
from pathlib import Path

logger = logging.getLogger(__name__)

ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")

ANALYSIS_PROMPT = """You are an expert meeting analyst. Analyze the following meeting transcript and extract structured, actionable information.

Return ONLY a valid JSON object with this exact structure (no markdown, no extra text):
{{
  "title": "A concise, descriptive meeting title (max 60 characters)",
  "summary": "A clear 3-5 sentence summary of the meeting. Include the main purpose, key outcomes, and overall tone.",
  "decisions": ["Array of key decisions made during the meeting. Be specific and actionable. Include up to 8 decisions."],
  "action_items": [
    {{
      "description": "Clear, specific task description starting with a verb",
      "assignee": "Person's name or null if not mentioned",
      "due_date": "Due date if mentioned (e.g. 'by Friday', '2024-01-15') or null"
    }}
  ],
  "topics": ["Array of 3-8 main topics or agenda points discussed (short noun phrases)"]
}}

Rules:
- Action items must be concrete tasks, not vague statements
- Extract assignees from context ("John will handle...", "Sarah is responsible for...")
- Topics should be short, keyword-style phrases
- Decisions should capture the actual outcome, not just the discussion

Meeting Transcript:
{transcript}"""

REFINEMENT_PROMPT = """You previously analyzed a meeting and produced this output:

{previous_output}

The user has asked you to adjust it: "{instruction}"

Return the SAME JSON structure but updated according to the instruction:
{{
  "title": "...",
  "summary": "...",
  "decisions": [...],
  "action_items": [...],
  "topics": [...]
}}

Return ONLY valid JSON, no markdown."""


async def transcribe_audio(file_path: str) -> str:
    """
    Transcribe audio with automatic fallback chain:
      1. OpenAI Whisper API  (if OPENAI_API_KEY set and has quota)
      2. Groq Whisper API    (if GROQ_API_KEY set — free tier, 2h/day)
      3. local openai-whisper (if package installed)
    """
    if OPENAI_API_KEY:
        try:
            return await _transcribe_openai_api(file_path)
        except Exception as e:
            if "quota" in str(e).lower() or "429" in str(e) or "insufficient" in str(e).lower():
                logger.warning("OpenAI quota exceeded — trying Groq Whisper")
            else:
                raise

    if GROQ_API_KEY:
        return await _transcribe_groq(file_path)

    return await _transcribe_local(file_path)


async def _transcribe_openai_api(file_path: str) -> str:
    """Transcribe via OpenAI Whisper API (requires billing)."""
    from openai import OpenAI
    client = OpenAI(api_key=OPENAI_API_KEY)

    file_size = Path(file_path).stat().st_size
    MAX_SIZE = 24 * 1024 * 1024

    if file_size > MAX_SIZE:
        raise ValueError(
            f"Audio file is {file_size // (1024 * 1024)} MB — exceeds 24 MB limit. "
            "Please send a shorter recording or paste the transcript as text."
        )

    with open(file_path, "rb") as f:
        response = client.audio.transcriptions.create(
            model="whisper-1",
            file=f,
            response_format="text",
        )
    return response if isinstance(response, str) else response.text


async def _transcribe_groq(file_path: str) -> str:
    """Transcribe via Groq's free Whisper API (whisper-large-v3-turbo)."""
    from groq import Groq
    client = Groq(api_key=GROQ_API_KEY)

    file_size = Path(file_path).stat().st_size
    MAX_SIZE = 25 * 1024 * 1024  # Groq limit is 25 MB

    if file_size > MAX_SIZE:
        raise ValueError(
            f"Audio file is {file_size // (1024 * 1024)} MB — exceeds 25 MB limit. "
            "Please send a shorter recording or paste the transcript as text."
        )

    with open(file_path, "rb") as f:
        response = client.audio.transcriptions.create(
            model="whisper-large-v3-turbo",
            file=f,
            response_format="text",
        )
    return response if isinstance(response, str) else response.text


async def _transcribe_local(file_path: str) -> str:
    """Transcribe using the local openai-whisper model (CPU, no API key needed)."""
    try:
        import whisper
    except ImportError:
        raise RuntimeError(
            "No transcription backend available. "
            "Either add OpenAI billing credits, or run: pip install openai-whisper"
        )

    import asyncio
    import functools

    logger.info("Loading local Whisper model (base) — first run downloads ~145 MB once")
    loop = asyncio.get_event_loop()

    # Run blocking whisper load + transcribe in a thread pool so we don't block the event loop
    def _run():
        model = whisper.load_model("base")
        result = model.transcribe(file_path, fp16=False)
        return result["text"].strip()

    text = await loop.run_in_executor(None, functools.partial(_run))
    logger.info(f"Local transcription complete: {len(text)} chars")
    return text


async def analyze_transcript(transcript: str) -> dict:
    """Analyze transcript with Claude to extract structured meeting notes."""
    if not ANTHROPIC_API_KEY:
        raise ValueError("ANTHROPIC_API_KEY is not configured")

    import anthropic
    client = anthropic.Anthropic(api_key=ANTHROPIC_API_KEY)

    prompt = ANALYSIS_PROMPT.format(transcript=transcript)

    message = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=2048,
        messages=[{"role": "user", "content": prompt}],
    )

    raw = message.content[0].text.strip()
    # Strip markdown code blocks if present
    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.startswith("json"):
            raw = raw[4:]
    raw = raw.strip()

    return json.loads(raw)


async def refine_analysis(previous_output: dict, instruction: str) -> dict:
    """Refine a previous meeting analysis based on user instruction."""
    if not ANTHROPIC_API_KEY:
        raise ValueError("ANTHROPIC_API_KEY is not configured")

    import anthropic
    client = anthropic.Anthropic(api_key=ANTHROPIC_API_KEY)

    prompt = REFINEMENT_PROMPT.format(
        previous_output=json.dumps(previous_output, indent=2),
        instruction=instruction,
    )

    message = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=2048,
        messages=[{"role": "user", "content": prompt}],
    )

    raw = message.content[0].text.strip()
    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.startswith("json"):
            raw = raw[4:]
    raw = raw.strip()

    return json.loads(raw)


def format_meeting_for_telegram(analysis: dict, meeting_id: str, dashboard_url: str = "") -> str:
    """Format the meeting analysis as a clean Telegram message."""
    title = analysis.get("title", "Meeting Notes")
    summary = analysis.get("summary", "")
    decisions = analysis.get("decisions", [])
    action_items = analysis.get("action_items", [])
    topics = analysis.get("topics", [])

    lines = []
    lines.append(f"📋 *{escape_md(title)}*")
    lines.append("━━━━━━━━━━━━━━━━━━━━")
    lines.append("")

    if summary:
        lines.append("📝 *Summary*")
        lines.append(escape_md(summary))
        lines.append("")

    if topics:
        topic_tags = "  ".join(f"`{escape_md(t)}`" for t in topics[:6])
        lines.append(f"🏷 *Topics:* {topic_tags}")
        lines.append("")

    if decisions:
        lines.append("🎯 *Key Decisions*")
        for d in decisions[:8]:
            lines.append(f"• {escape_md(d)}")
        lines.append("")

    if action_items:
        lines.append("✅ *Action Items*")
        for item in action_items:
            desc = escape_md(item.get("description", ""))
            assignee = item.get("assignee")
            due = item.get("due_date")
            parts = [f"• {desc}"]
            if assignee:
                parts.append(f"_→ {escape_md(assignee)}_")
            if due:
                parts.append(f"_\\({escape_md(due)}\\)_")
            lines.append(" ".join(parts))
        lines.append("")

    if dashboard_url:
        lines.append(f"[🔗 View in Dashboard]({dashboard_url}/meetings/{meeting_id})")
    else:
        lines.append("_Saved to dashboard_")

    return "\n".join(lines)


def escape_md(text: str) -> str:
    """Escape special characters for Telegram MarkdownV2."""
    if not text:
        return ""
    special = r"\_*[]()~`>#+-=|{}.!"
    for char in special:
        text = text.replace(char, f"\\{char}")
    return text


REFINEMENT_KEYWORDS = [
    "shorter", "longer", "brief", "concise", "formal", "informal", "casual",
    "focus on", "only show", "emphasize", "remove", "add more", "simplify",
    "action items only", "decisions only", "summary only", "reformat",
    "bullet points", "paragraph", "more detail", "less detail",
]


def is_refinement_request(text: str) -> bool:
    """Detect if a user message is asking for output refinement."""
    text_lower = text.lower().strip()
    return any(kw in text_lower for kw in REFINEMENT_KEYWORDS)


MEETING_CREATION_PROMPT = """You are a meeting scheduling assistant. Parse the following meeting creation request and extract structured meeting information.

Return ONLY a valid JSON object with this exact structure (no markdown, no extra text):
{{
  "title": "Concise meeting title (max 60 characters). Infer from context if not stated.",
  "summary": "1-2 sentence description of the meeting purpose and goals.",
  "topics": ["List of agenda items or discussion points mentioned. Empty array if none."],
  "action_items": []
}}

Rules:
- Infer a clear, descriptive title if one is not explicitly given
- Summary should explain the purpose or goal of the meeting
- Extract any agenda items or topics mentioned into the topics array
- Keep title under 60 characters

User request: {request}"""


MEETING_CREATION_KEYWORDS = [
    "create a meeting", "schedule a meeting", "set up a meeting",
    "book a meeting", "arrange a meeting", "plan a meeting",
    "new meeting", "create meeting", "schedule meeting",
    "set up meeting", "add a meeting", "make a meeting",
]


def is_meeting_creation_request(text: str) -> bool:
    """Detect if a user message is asking to create a new meeting."""
    text_lower = text.lower().strip()
    return any(kw in text_lower for kw in MEETING_CREATION_KEYWORDS)


async def parse_meeting_creation_request(request: str) -> dict:
    """Use Claude to parse a natural language meeting creation request into structured data."""
    if not ANTHROPIC_API_KEY:
        raise ValueError("ANTHROPIC_API_KEY is not configured")

    import anthropic
    client = anthropic.Anthropic(api_key=ANTHROPIC_API_KEY)

    prompt = MEETING_CREATION_PROMPT.format(request=request)

    message = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=1024,
        messages=[{"role": "user", "content": prompt}],
    )

    raw = message.content[0].text.strip()
    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.startswith("json"):
            raw = raw[4:]
    raw = raw.strip()

    return json.loads(raw)
