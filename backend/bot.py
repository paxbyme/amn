"""
Telegram bot for MeetingMind.
Accepts voice, audio, and text; returns structured meeting notes.
"""
import os
import asyncio
import logging
import tempfile
from datetime import datetime

from telegram import Update, constants
from telegram.ext import (
    Application,
    CommandHandler,
    MessageHandler,
    ContextTypes,
    filters,
)

from ai_processor import (
    transcribe_audio,
    analyze_transcript,
    refine_analysis,
    format_meeting_for_telegram,
    is_refinement_request,
    is_meeting_creation_request,
    parse_meeting_creation_request,
)
from database import SessionLocal
from crud import create_meeting, create_action_item, get_open_items_by_assignee
from schemas import MeetingCreate, ActionItemCreate

logger = logging.getLogger(__name__)
DASHBOARD_URL = os.getenv("DASHBOARD_URL", "http://localhost:5173")

# In-memory state per chat: last processed meeting context for refinement
user_context: dict[str, dict] = {}


# ─── Helpers ────────────────────────────────────────────────────────────────

async def send_typing(update: Update, context: ContextTypes.DEFAULT_TYPE):
    await context.bot.send_chat_action(
        chat_id=update.effective_chat.id,
        action=constants.ChatAction.TYPING,
    )


async def save_meeting_to_db(analysis: dict, transcript: str, source: str, update: Update) -> str:
    db = SessionLocal()
    try:
        user = update.effective_user
        meeting_data = MeetingCreate(
            title=analysis.get("title"),
            date=datetime.utcnow(),
            summary=analysis.get("summary"),
            decisions=analysis.get("decisions", []),
            topics=analysis.get("topics", []),
            transcript=transcript,
            source=source,
            telegram_user_id=str(user.id) if user else None,
            telegram_chat_id=str(update.effective_chat.id),
            telegram_username=user.username if user else None,
        )
        meeting = create_meeting(db, meeting_data)

        for item_data in analysis.get("action_items", []):
            create_action_item(
                db,
                meeting.id,
                ActionItemCreate(
                    description=item_data.get("description", ""),
                    assignee=item_data.get("assignee"),
                    due_date=item_data.get("due_date"),
                ),
            )
        return meeting.id
    finally:
        db.close()


# ─── Commands ────────────────────────────────────────────────────────────────

async def cmd_start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    name = update.effective_user.first_name or "there"
    text = (
        f"👋 *Welcome to MeetingMind, {name}\\!*\n\n"
        "I turn your meeting recordings into structured, actionable notes\\.\n\n"
        "*Here's what I can do:*\n"
        "🎙 Send a *voice message* or *audio file* — I'll transcribe and analyze it\n"
        "📝 Paste a *text transcript* — I'll extract decisions and action items\n"
        "📅 Say *\"create a meeting…\"* or use /newmeeting — I'll create it on the dashboard\n"
        "✏️ Ask me to *refine* the output: \"make it shorter\", \"more formal\", etc\\.\n\n"
        "*Commands:*\n"
        "/newmeeting — create a new meeting on the web dashboard\n"
        "/digest — weekly digest of all open action items\n"
        "/help — show this message\n\n"
        "_All meetings are saved to your team dashboard\\._"
    )
    await update.message.reply_text(text, parse_mode="MarkdownV2")


async def cmd_help(update: Update, context: ContextTypes.DEFAULT_TYPE):
    await cmd_start(update, context)


async def cmd_digest(update: Update, context: ContextTypes.DEFAULT_TYPE):
    await send_typing(update, context)
    db = SessionLocal()
    try:
        grouped = get_open_items_by_assignee(db)
    finally:
        db.close()

    if not grouped:
        await update.message.reply_text(
            "✅ *All clear\\!* No open action items\\.",
            parse_mode="MarkdownV2",
        )
        return

    total = sum(len(items) for items in grouped.values())
    lines = [f"📊 *Weekly Digest* — {total} open action items\n━━━━━━━━━━━━━━━━━━━━\n"]

    for person, items in grouped.items():
        lines.append(f"\n👤 *{escape_telegram(person)}* \\({len(items)} items\\)")
        for item in items[:5]:  # Max 5 per person to avoid flood
            status_emoji = {"in_progress": "🔄", "blocked": "🚫", "todo": "⬜"}.get(
                item["status"], "⬜"
            )
            desc = escape_telegram(item["description"][:80])
            due = f" _\\({escape_telegram(item['due_date'])}\\)_" if item.get("due_date") else ""
            lines.append(f"  {status_emoji} {desc}{due}")
        if len(items) > 5:
            lines.append(f"  _\\+{len(items) - 5} more…_")

    lines.append(f"\n[🔗 Open Dashboard]({DASHBOARD_URL}/action-items)")
    await update.message.reply_text(
        "\n".join(lines), parse_mode="MarkdownV2", disable_web_page_preview=True
    )


# ─── Meeting creation ─────────────────────────────────────────────────────────

async def _create_meeting_from_description(description: str, update: Update) -> None:
    """Parse a natural language description and create a meeting in the database."""
    status_msg = await update.message.reply_text(
        "📅 *Creating your meeting…*",
        parse_mode="MarkdownV2",
    )
    try:
        analysis = await parse_meeting_creation_request(description)
        meeting_id = await save_meeting_to_db(analysis, description, "manual", update)

        chat_id = str(update.effective_chat.id)
        user_context[chat_id] = {
            "meeting_id": meeting_id,
            "analysis": analysis,
            "transcript": description,
        }

        title = escape_telegram(analysis.get("title", "New Meeting"))
        summary = escape_telegram(analysis.get("summary", ""))
        topics = analysis.get("topics", [])

        lines = [f"✅ *Meeting created\\!*\n", f"📋 *{title}*"]
        if summary:
            lines.append(f"_{summary}_")
        if topics:
            topic_tags = "  ".join(f"`{escape_telegram(t)}`" for t in topics[:5])
            lines.append(f"🏷 {topic_tags}")
        lines.append("")
        lines.append(f"[🔗 View in Dashboard]({DASHBOARD_URL}/meetings/{meeting_id})")

        await status_msg.edit_text(
            "\n".join(lines),
            parse_mode="MarkdownV2",
            disable_web_page_preview=True,
        )

    except Exception as e:
        logger.exception("Meeting creation failed")
        await status_msg.edit_text(
            f"❌ *Failed to create meeting:* `{escape_telegram(str(e)[:200])}`",
            parse_mode="MarkdownV2",
        )


async def cmd_newmeeting(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle /newmeeting [description] — create a meeting from natural language."""
    description = " ".join(context.args).strip() if context.args else ""

    if not description:
        chat_id = str(update.effective_chat.id)
        user_context.setdefault(chat_id, {})["awaiting_meeting_creation"] = True
        await update.message.reply_text(
            "📅 *Create a new meeting*\n\n"
            "Describe the meeting you want to schedule\\. For example:\n"
            "• _Q1 Planning with the product team_\n"
            "• _Weekly sync — discuss sprint progress and blockers_\n"
            "• _Design review for the new onboarding flow_\n\n"
            "Just send your description and I'll create it\\!",
            parse_mode="MarkdownV2",
        )
        return

    await _create_meeting_from_description(description, update)


# ─── Audio/Voice handlers ────────────────────────────────────────────────────

async def handle_audio(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle voice messages and audio file uploads."""
    message = update.message

    # Pick the right file object
    if message.voice:
        file_obj = message.voice
        source = "audio"
    elif message.audio:
        file_obj = message.audio
        source = "audio"
    else:
        return

    # Status update
    status_msg = await message.reply_text(
        "⏳ *Received your recording\\!* Transcribing…",
        parse_mode="MarkdownV2",
    )

    try:
        # Download file
        tg_file = await context.bot.get_file(file_obj.file_id)
        suffix = ".ogg" if message.voice else (
            f".{file_obj.mime_type.split('/')[-1]}" if file_obj.mime_type else ".mp3"
        )
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
            tmp_path = tmp.name

        await tg_file.download_to_drive(tmp_path)

        # Transcribe
        transcript = await transcribe_audio(tmp_path)

        if not transcript or not transcript.strip():
            await status_msg.edit_text("❌ Could not transcribe the audio\\. Please try again\\.", parse_mode="MarkdownV2")
            return

        # Update status
        await status_msg.edit_text(
            "🧠 *Transcription done\\!* Analyzing meeting…",
            parse_mode="MarkdownV2",
        )

        # Analyze
        analysis = await analyze_transcript(transcript)

        # Save to DB
        meeting_id = await save_meeting_to_db(analysis, transcript, source, update)

        # Cache for potential refinement
        chat_id = str(update.effective_chat.id)
        user_context[chat_id] = {
            "meeting_id": meeting_id,
            "analysis": analysis,
            "transcript": transcript,
        }

        # Format and send result
        formatted = format_meeting_for_telegram(analysis, meeting_id, DASHBOARD_URL)
        await status_msg.edit_text(formatted, parse_mode="MarkdownV2", disable_web_page_preview=True)

        # Tip for follow-up
        await message.reply_text(
            "💬 _Need adjustments? Try: \"make it shorter\", \"more formal\", or \"focus on action items\"_",
            parse_mode="MarkdownV2",
        )

    except Exception as e:
        logger.exception("Audio processing failed")
        await status_msg.edit_text(
            f"❌ *Something went wrong:*\n`{escape_telegram(str(e)[:200])}`",
            parse_mode="MarkdownV2",
        )
    finally:
        try:
            import os as _os
            _os.unlink(tmp_path)
        except Exception:
            pass


# ─── Text message handler ─────────────────────────────────────────────────────

async def handle_text(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle text messages — either transcripts or refinement requests."""
    text = update.message.text.strip()
    chat_id = str(update.effective_chat.id)

    # Skip commands
    if text.startswith("/"):
        return

    ctx = user_context.get(chat_id, {})

    # Check if user is replying to a /newmeeting prompt
    if ctx.get("awaiting_meeting_creation"):
        user_context[chat_id].pop("awaiting_meeting_creation", None)
        await _create_meeting_from_description(text, update)
        return

    # Check if the message is a meeting creation request
    if is_meeting_creation_request(text):
        await _create_meeting_from_description(text, update)
        return

    # Check if it's a refinement request
    if is_refinement_request(text) and chat_id in user_context:
        ctx = user_context[chat_id]
        status_msg = await update.message.reply_text(
            "✏️ *Refining your notes…*",
            parse_mode="MarkdownV2",
        )
        try:
            new_analysis = await refine_analysis(ctx["analysis"], text)

            # Update in DB
            from database import SessionLocal as SL
            from crud import update_meeting, list_action_items, delete_action_item
            from schemas import MeetingUpdate
            db = SL()
            try:
                update_meeting(
                    db,
                    ctx["meeting_id"],
                    MeetingUpdate(
                        title=new_analysis.get("title"),
                        summary=new_analysis.get("summary"),
                        decisions=new_analysis.get("decisions", []),
                        topics=new_analysis.get("topics", []),
                    ),
                )
                # Replace action items
                old_items = list_action_items(db, meeting_id=ctx["meeting_id"])
                for old in old_items:
                    delete_action_item(db, old.id)
                for item_data in new_analysis.get("action_items", []):
                    create_action_item(
                        db,
                        ctx["meeting_id"],
                        ActionItemCreate(
                            description=item_data.get("description", ""),
                            assignee=item_data.get("assignee"),
                            due_date=item_data.get("due_date"),
                        ),
                    )
            finally:
                db.close()

            user_context[chat_id]["analysis"] = new_analysis
            formatted = format_meeting_for_telegram(new_analysis, ctx["meeting_id"], DASHBOARD_URL)
            await status_msg.edit_text(formatted, parse_mode="MarkdownV2", disable_web_page_preview=True)

        except Exception as e:
            logger.exception("Refinement failed")
            await status_msg.edit_text(
                f"❌ *Refinement failed:* `{escape_telegram(str(e)[:200])}`",
                parse_mode="MarkdownV2",
            )
        return

    # Treat as a text transcript — must be long enough to be a meeting
    if len(text) < 50:
        await update.message.reply_text(
            "👋 Send me a *voice message*, *audio file*, or paste a *meeting transcript* \\(min\\. 50 characters\\)\\.\n\nType /help for more info\\.",
            parse_mode="MarkdownV2",
        )
        return

    status_msg = await update.message.reply_text(
        "📄 *Got your transcript\\!* Analyzing…",
        parse_mode="MarkdownV2",
    )

    try:
        analysis = await analyze_transcript(text)
        meeting_id = await save_meeting_to_db(analysis, text, "text", update)

        user_context[chat_id] = {
            "meeting_id": meeting_id,
            "analysis": analysis,
            "transcript": text,
        }

        formatted = format_meeting_for_telegram(analysis, meeting_id, DASHBOARD_URL)
        await status_msg.edit_text(formatted, parse_mode="MarkdownV2", disable_web_page_preview=True)

        await update.message.reply_text(
            "💬 _Need adjustments? Try: \"make it shorter\", \"more formal\", or \"focus on action items\"_",
            parse_mode="MarkdownV2",
        )

    except Exception as e:
        logger.exception("Text processing failed")
        await status_msg.edit_text(
            f"❌ *Analysis failed:* `{escape_telegram(str(e)[:200])}`",
            parse_mode="MarkdownV2",
        )


def escape_telegram(text: str) -> str:
    if not text:
        return ""
    special = r"\_*[]()~`>#+-=|{}.!"
    for char in special:
        text = text.replace(char, f"\\{char}")
    return text


# ─── App factory ─────────────────────────────────────────────────────────────

def create_application() -> Application:
    token = os.getenv("TELEGRAM_BOT_TOKEN", "")
    if not token:
        raise ValueError("TELEGRAM_BOT_TOKEN environment variable is required")

    app = Application.builder().token(token).build()
    app.add_handler(CommandHandler("start", cmd_start))
    app.add_handler(CommandHandler("help", cmd_help))
    app.add_handler(CommandHandler("newmeeting", cmd_newmeeting))
    app.add_handler(CommandHandler("digest", cmd_digest))
    app.add_handler(MessageHandler(filters.VOICE | filters.AUDIO, handle_audio))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, handle_text))
    return app


def run_bot():
    """Entry point for running the bot in its own thread with its own event loop."""
    import asyncio

    async def _run():
        app = create_application()
        async with app:
            await app.start()
            await app.updater.start_polling(drop_pending_updates=True)
            logger.info("Telegram bot polling started")
            # Keep running until the thread is killed
            await asyncio.Event().wait()

    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    try:
        loop.run_until_complete(_run())
    except (KeyboardInterrupt, SystemExit):
        pass
    finally:
        loop.close()
