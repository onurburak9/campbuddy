import logging
import smtplib
from datetime import datetime, timezone
from email.mime.text import MIMEText
from typing import Optional

import requests

# NotificationPayload is re-exported: runner and cli import it from here.
from core.alerts import (
    AlertScan, NotificationPayload, availability_email, availability_telegram, digest_email,
    digest_telegram, scan_paused_email, scan_stopped_email,
)
from core.email_layout import build_message
from core.pii import mask_email

logger = logging.getLogger(__name__)

# Seconds before a silent mail server gives up; without it, one stuck
# connection freezes the scan that sent it (#152).
SMTP_TIMEOUT_S = 30


def _smtp_send(msg, to: str, settings) -> None:
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=SMTP_TIMEOUT_S) as server:
        server.starttls()
        server.login(settings.smtp_user, settings.smtp_password)
        server.sendmail(settings.smtp_from, to, msg.as_string())


def send_password_reset_email(to: str, reset_url: str, settings) -> None:
    body = (
        "A password reset was requested for your CampBuddy account.\n\n"
        f"Reset your password: {reset_url}\n\n"
        "This link expires in 30 minutes. If you didn't request this, ignore this email.\n"
    )
    msg = MIMEText(body, "plain", "utf-8")
    msg["From"] = settings.smtp_from
    msg["To"] = to
    msg["Subject"] = "Reset your CampBuddy password"

    _smtp_send(msg, to, settings)
    logger.info("Password reset email sent to %s", mask_email(to))


def send_feedback_email(to: str, page_path: str, user_email: str, message: str, settings) -> None:
    submitted_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    body = (
        f"Page: {page_path}\n"
        f"From: {user_email}\n"
        f"Submitted: {submitted_at}\n\n"
        f"{message}\n"
    )
    msg = MIMEText(body, "plain", "utf-8")
    msg["From"] = settings.smtp_from
    msg["To"] = to
    msg["Subject"] = f"CampBuddy feedback from {user_email}"

    _smtp_send(msg, to, settings)
    logger.info("Feedback email sent to %s", mask_email(to))


def send_scan_stopped_email(to: str, scan: AlertScan, settings) -> None:
    parts = scan_stopped_email(scan, settings.app_base_url)
    _smtp_send(build_message(parts, settings.smtp_from, to), to, settings)
    logger.info("Scan-stopped email sent to %s", mask_email(to))


def notify_scan_stopped(scan, settings) -> None:
    if scan.notify_via_email and scan.user.email:
        try:
            send_scan_stopped_email(scan.user.email, AlertScan.from_scan(scan), settings)
        except Exception as e:
            logger.error("Scan-stopped email failed: %s", e)


def notify_scan_paused(scan, reason: str, settings) -> None:
    # Sent even when the scan's availability emails are off: the owner has to
    # act, and this is the only place they would learn why it stopped.
    if not scan.user.email:
        return
    try:
        parts = scan_paused_email(AlertScan.from_scan(scan), reason, settings.app_base_url)
        _smtp_send(build_message(parts, settings.smtp_from, scan.user.email), scan.user.email, settings)
        logger.info("Scan-paused email sent to %s", mask_email(scan.user.email))
    except Exception as e:
        logger.error("Scan-paused email failed: %s", e)


def send_email_digest(to: str, payloads: list[NotificationPayload], settings, scan: AlertScan) -> None:
    if not payloads:
        return
    parts = digest_email(payloads, scan, settings.app_base_url)
    _smtp_send(build_message(parts, settings.smtp_from, to), to, settings)
    logger.info("Digest email sent to %s (%d sites)", mask_email(to), len(payloads))


def send_telegram_digest(chat_id: str, payloads: list[NotificationPayload], settings, scan: AlertScan) -> None:
    if not payloads:
        return
    if not settings.telegram_bot_token:
        logger.warning("Telegram token not set, skipping digest")
        return
    _telegram_post(chat_id, digest_telegram(payloads, scan, settings.app_base_url), settings)
    logger.info("Digest Telegram sent to %s (%d sites)", chat_id, len(payloads))


def send_email_available(to: str, payloads: list[NotificationPayload], settings, scan: AlertScan) -> None:
    if not payloads:
        return
    parts = availability_email(payloads, scan, settings.app_base_url)
    _smtp_send(build_message(parts, settings.smtp_from, to), to, settings)
    logger.info("Available email sent to %s (%d sites)", mask_email(to), len(payloads))


def _telegram_post(chat_id: str, text: str, settings) -> None:
    url = f"https://api.telegram.org/bot{settings.telegram_bot_token}/sendMessage"
    resp = requests.post(url, json={"chat_id": chat_id, "text": text}, timeout=10)
    if not resp.ok:
        raise RuntimeError(f"Telegram API returned {resp.status_code}")


def send_telegram_available(chat_id: str, payloads: list[NotificationPayload], settings, scan: AlertScan) -> None:
    if not payloads or not settings.telegram_bot_token:
        return
    _telegram_post(chat_id, availability_telegram(payloads, scan, settings.app_base_url), settings)


def notify_available(scan, payloads: list[NotificationPayload], settings) -> bool:
    """True if the alert reached the user on at least one channel."""
    if not payloads:
        return False
    delivered = False
    if scan.notify_via_email and scan.user.email:
        try:
            send_email_available(scan.user.email, payloads, settings, AlertScan.from_scan(scan))
            delivered = True
        except Exception as e:
            logger.error("Available email failed: %s", e)
    # Without a bot token send_telegram_available sends nothing, so it can't count as delivered.
    if scan.notify_via_telegram and scan.user.telegram_chat_id and settings.telegram_bot_token:
        try:
            send_telegram_available(scan.user.telegram_chat_id, payloads, settings, AlertScan.from_scan(scan))
            delivered = True
        except Exception as e:
            logger.error("Available Telegram failed: %s", e)
    return delivered


def notify_cart_results(scan, payloads: list[NotificationPayload], settings, sidecar_available: bool = True) -> None:
    if not payloads:
        return
    if not sidecar_available:
        # notify_available already sent the alert; repeating it would only duplicate it.
        logger.info("Sidecar down for scan %s; user was already alerted, skipping cart-results notice", scan.id)
        return
    if scan.notify_via_email and scan.user.email:
        try:
            send_email_digest(scan.user.email, payloads, settings, AlertScan.from_scan(scan))
        except Exception as e:
            logger.error("Cart-results email failed: %s", e)
    if scan.notify_via_telegram and scan.user.telegram_chat_id:
        try:
            send_telegram_digest(scan.user.telegram_chat_id, payloads, settings, AlertScan.from_scan(scan))
        except Exception as e:
            logger.error("Cart-results Telegram failed: %s", e)
