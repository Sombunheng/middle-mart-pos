"""
Send short alerts to the shop's Telegram: staff requests (day off, borrow money,
problems), staff check-in / check-out, and new or cancelled online orders.

Set up once:
  1. In Telegram, open @BotFather, send /newbot and follow the steps.
     It gives you a bot token like 123456:ABC-DEF...
  2. Add the bot to the admin group (or open a chat with the bot) and send it
     any message.
  3. Open https://api.telegram.org/bot<TOKEN>/getUpdates in a browser and copy
     the "chat":{"id": ...} number.
  4. Put both in backend/.env as TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID and
     restart the POS.
  5. Test it: cd backend && venv/bin/python -m app.services.telegram_service

Without them, alerts are simply skipped. Sending happens in the background,
so a slow or missing internet connection never slows the app down.
"""

import json
import logging
import threading
import urllib.error
import urllib.request

from app.core.config import TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID

log = logging.getLogger(__name__)


def is_configured() -> bool:
    return bool(TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID)


_HINTS = {
    400: "TELEGRAM_CHAT_ID is wrong, or the group was upgraded and got a new id; get it again from getUpdates",
    401: "TELEGRAM_BOT_TOKEN is wrong; copy it again from @BotFather",
    403: "the bot can't post in that chat: press Start in the bot's chat, or add the bot back to the group",
}


def _send(text: str) -> None:
    try:
        body = json.dumps({"chat_id": TELEGRAM_CHAT_ID, "text": text}).encode()
        req = urllib.request.Request(
            f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage",
            data=body,
            headers={"Content-Type": "application/json"},
        )
        urllib.request.urlopen(req, timeout=10).close()
    except urllib.error.HTTPError as e:
        # Telegram explains the problem in the reply, e.g. "bot was kicked from the group chat"
        try:
            reason = json.loads(e.read().decode()).get("description") or str(e)
        except Exception:
            reason = str(e)
        log.warning("Telegram alert not sent: %s (%s)", reason, _HINTS.get(e.code, "check the bot token and chat id"))
    except Exception as e:  # never let an alert break anything
        log.warning("Telegram alert not sent: %s", e)


def notify(text: str) -> None:
    """Send a message to the shop's Telegram chat, if one is set up."""
    if is_configured():
        threading.Thread(target=_send, args=(text[:4000],), daemon=True).start()


if __name__ == "__main__":
    # Check the setup:  python -m app.services.telegram_service
    if not is_configured():
        raise SystemExit("Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in backend/.env first.")
    _send("✅ Middle Mart POS: Telegram alerts are working.")
    print("Test message sent. Check the Telegram chat.")
