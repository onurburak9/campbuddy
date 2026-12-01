"""Email-safe HTML building blocks shared by CampBuddy's customer emails.

Tables and inline styles only: Gmail strips most <style> rules and Outlook
renders with Word, so every colour is inlined in its light value and the one
<style> block only swaps colours for clients that honour dark mode.
"""

import html
from dataclasses import dataclass
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Optional

FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

PAGE = "#f4f2ee"
CARD = "#ffffff"
BORDER = "#e3dfd8"
TEXT = "#1b2a20"
MUTED = "#5d6b62"
EYEBROW = "#2e6f40"
BUTTON = "#235732"
CHIP = "#eaf3ec"
CHIP_TEXT = "#1b4332"
PANEL = "#faf9f6"

_DARK_CSS = """
:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media (prefers-color-scheme: dark) {
  .cb-page { background: #0f1712 !important; }
  .cb-card { background: #18231c !important; border-color: #2b3a30 !important; }
  .cb-panel { background: #141f18 !important; border-color: #2b3a30 !important; }
  .cb-text { color: #e8efe9 !important; }
  .cb-muted { color: #a3b3a8 !important; }
  .cb-accent { color: #8fc4a0 !important; }
  .cb-btn { background: #3f9a5e !important; }
  .cb-chip { background: #22302a !important; color: #cfe3d5 !important; }
}
"""


@dataclass
class EmailParts:
    subject: str
    preheader: str
    text: str
    html: str


def esc(s: object) -> str:
    return html.escape(str(s), quote=True)


def _font(size: int, weight: int = 400, line: float = 1.5) -> str:
    return f"font-family:{FONT};font-size:{size}px;font-weight:{weight};line-height:{line};"


def para(inner_html: str, *, size: int = 14, muted: bool = False, accent: bool = False,
         weight: int = 400, margin: str = "0", align: str = "left") -> str:
    if accent:
        color, cls = EYEBROW, "cb-accent"
    elif muted:
        color, cls = MUTED, "cb-muted"
    else:
        color, cls = TEXT, "cb-text"
    return (f'<p class="{cls}" align="{align}" style="margin:{margin};{_font(size, weight)}'
            f'text-align:{align};color:{color};">'
            f"{inner_html}</p>")


def link(href: str, label_html: str) -> str:
    return (f'<a class="cb-accent" href="{esc(href)}" '
            f'style="color:{BUTTON};text-decoration:underline;">{label_html}</a>')


def heading(text_html: str, size: int = 26) -> str:
    return (f'<h1 class="cb-text" style="margin:0;{_font(size, 800, 1.25)}color:{TEXT};">'
            f"{text_html}</h1>")


def section_title(eyebrow: Optional[str], title: str) -> str:
    eyebrow_html = ""
    if eyebrow:
        eyebrow_html = (
            f'<p class="cb-accent" style="margin:0;{_font(12, 700, 1.4)}letter-spacing:.06em;'
            f'text-transform:uppercase;color:{EYEBROW};">{esc(eyebrow)}</p>'
        )
    return (f'<div style="margin:22px 0 10px;">{eyebrow_html}'
            f'<p class="cb-text" style="margin:0;{_font(20, 700, 1.3)}color:{TEXT};">{esc(title)}</p></div>')


def chip(text_html: str, side_html: str = "") -> str:
    side = (f'<td class="cb-muted" style="padding-left:10px;{_font(14)}color:{MUTED};">{side_html}</td>'
            if side_html else "")
    return (
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 14px;"><tr>'
        f'<td class="cb-chip" bgcolor="{CHIP}" style="background:{CHIP};color:{CHIP_TEXT};border-radius:6px;'
        f'padding:6px 10px;{_font(14, 600, 1.3)}">{text_html}</td>{side}</tr></table>'
    )


def button(href: str, label: str) -> str:
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
        f'<td class="cb-btn" align="center" bgcolor="{BUTTON}" style="background:{BUTTON};border-radius:8px;'
        # Outlook's Word renderer ignores padding on <a>; mso-padding-alt pads the cell there only.
        'mso-padding-alt:14px 18px;">'
        f'<a href="{esc(href)}" style="display:block;padding:14px 18px;{_font(16, 700, 1.2)}'
        f'color:#ffffff;text-decoration:none;">{esc(label)}</a></td></tr></table>'
    )


def card(inner_html: str) -> str:
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
        f'class="cb-card" bgcolor="{CARD}" style="background:{CARD};border:1px solid {BORDER};'
        f'border-radius:10px;margin:0 0 12px;"><tr><td style="padding:16px 18px;">{inner_html}</td></tr></table>'
    )


def panel(title: str, inner_html: str) -> str:
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
        f'class="cb-panel" bgcolor="{PANEL}" style="background:{PANEL};border:1px solid {BORDER};'
        f'border-radius:10px;margin:8px 0 0;"><tr><td style="padding:16px 18px;">'
        f'{para(esc(title), size=15, weight=700, margin="0 0 10px")}{inner_html}</td></tr></table>'
    )


def bullets(items_html: list[str]) -> str:
    rows = "".join(
        f'<tr><td valign="top" class="cb-accent" style="padding:0 8px 8px 0;{_font(14)}color:{EYEBROW};">&bull;</td>'
        f'<td class="cb-text" style="padding:0 0 8px;{_font(14)}color:{TEXT};">{item}</td></tr>'
        for item in items_html
    )
    return f'<table role="presentation" cellpadding="0" cellspacing="0" border="0">{rows}</table>'


def page(preheader: str, content_html: str, footer_html: str) -> str:
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>CampBuddy</title>
<style>{_DARK_CSS}</style>
</head>
<body class="cb-page" style="margin:0;padding:0;background:{PAGE};">
<span style="display:none !important;visibility:hidden;mso-hide:all;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">{esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="cb-page" bgcolor="{PAGE}" style="background:{PAGE};">
<tr><td align="center" style="padding:24px 12px;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
<tr><td class="cb-accent" style="padding:0 4px 14px;{_font(15, 700)}color:{EYEBROW};">&#9978; CampBuddy</td></tr>
<tr><td style="padding:0 4px;">{content_html}</td></tr>
<tr><td style="padding:20px 4px 4px;">{footer_html}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>
"""


def build_message(parts: EmailParts, sender: str, to: str) -> MIMEMultipart:
    msg = MIMEMultipart("alternative")
    msg["From"] = sender
    msg["To"] = to
    msg["Subject"] = parts.subject
    msg.attach(MIMEText(parts.text, "plain", "utf-8"))
    msg.attach(MIMEText(parts.html, "html", "utf-8"))
    return msg
