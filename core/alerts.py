"""What CampBuddy's alerts say: the email parts and Telegram text for each alert.

Sending lives in core.notifier; this module only composes content.
"""

from dataclasses import dataclass, field
from datetime import date
from typing import Optional

from core.booking_links import dated_booking_url
from core.email_layout import (
    EmailParts, bullets, button, card, chip, esc, heading, link, page, panel, para, section_title,
)


@dataclass
class NotificationPayload:
    facility_name: str
    site_name: str
    campsite_type: str
    booking_date: date
    booking_end_date: date
    booking_url: str
    cart_added: bool
    nights: int
    recreation_area: Optional[str] = None
    # "Has full shade and lakefront" / "Missing drive-in", from core.site_fit.
    # Empty when the scan has no site preferences, so alerts look as before.
    fit_reasons: list[str] = field(default_factory=list)


@dataclass
class AlertScan:
    id: int
    name: Optional[str]
    windows: list[tuple[date, date]]
    nights: int

    @classmethod
    def from_scan(cls, scan) -> "AlertScan":
        windows = [
            (date.fromisoformat(str(w["start_date"])), date.fromisoformat(str(w["end_date"])))
            for w in (scan.search_windows or [])
        ]
        return cls(id=scan.id, name=scan.name, windows=windows, nights=scan.nights)


HOW_THIS_WORKS_TITLE = "How this works"
_HOW_THIS_WORKS = [
    ("Cancelled sites go fast.", " Open the link as soon as you can."),
    ("", "On Recreation.gov, press Add to Cart and sign in if asked. Your dates are already filled in. "
         "The cart holds the site for 15 minutes while you check out."),
    ("", "CampBuddy only spots openings. It never books, holds or charges anything; "
         "you finish the reservation on Recreation.gov."),
    ("", "Site gone when you get there? Someone else got it first. "
         "CampBuddy keeps watching and will alert you if another opens."),
]
NOT_AFFILIATED = "CampBuddy is not affiliated with Recreation.gov."
# Gmail clips HTML bodies past ~102 KB, hiding everything below the cut (the
# How-this-works box and the pause link). Each card is ~2.2 KB, so cap them.
MAX_EMAIL_CARDS = 25
BOOK_BUTTON = "Book this site now →"


def location_label(p: NotificationPayload) -> str:
    if p.recreation_area and p.recreation_area != p.facility_name:
        return f"{p.facility_name}, {p.recreation_area}"
    return p.facility_name


def _eyebrow(p: NotificationPayload) -> Optional[str]:
    if p.recreation_area and p.recreation_area != p.facility_name:
        return p.recreation_area
    return None


def short_range(start: date, end: date) -> str:
    if start.month == end.month:
        return f"{start.strftime('%b')} {start.day}-{end.day}"
    return f"{start.strftime('%b')} {start.day}-{end.strftime('%b')} {end.day}"


def single_range(payloads: list[NotificationPayload]) -> Optional[tuple[date, date]]:
    ranges = list(dict.fromkeys((p.booking_date, p.booking_end_date) for p in payloads))
    return ranges[0] if len(ranges) == 1 else None


def date_suffix(payloads: list[NotificationPayload]) -> str:
    r = single_range(payloads)
    return f" [{short_range(*r)}]" if r else ""


def _day(d: date) -> str:
    return f"{d.strftime('%a, %b')} {d.day}"


def format_stay(start: date, end: date) -> str:
    if start.year == end.year:
        return f"{_day(start)} → {_day(end)}, {end.year}"
    return f"{_day(start)}, {start.year} → {_day(end)}, {end.year}"


def nights_label(n: int) -> str:
    return f"{n} night" if n == 1 else f"{n} nights"


def _sites(n: int) -> str:
    return f"{n} site" if n == 1 else f"{n} sites"


def group_by_facility(payloads: list[NotificationPayload]) -> list[tuple[str, list[NotificationPayload]]]:
    groups: dict[str, list[NotificationPayload]] = {}
    for p in payloads:
        groups.setdefault(p.facility_name, []).append(p)
    return list(groups.items())


def _where(groups) -> str:
    return groups[0][0] if len(groups) == 1 else f"{len(groups)} campgrounds"


def _mdy(d: date) -> str:
    return d.strftime("%m/%d/%Y")


_KEEP_UPPER = {"rv", "ada"}


def _type_label(p: NotificationPayload) -> str:
    words = (p.campsite_type or "").lower().split()
    words = [w.upper() if w in _KEEP_UPPER else w for w in words]
    if words and words[0].lower() not in _KEEP_UPPER:
        words[0] = words[0].capitalize()
    return " ".join(words)


def _window(start: date, end: date) -> str:
    s = f"{start.strftime('%b')} {start.day}"
    e = f"{end.strftime('%b')} {end.day}, {end.year}"
    return f"{s} – {e}" if start.year == end.year else f"{s}, {start.year} – {e}"


def _windows_label(scan: AlertScan) -> str:
    windows = "; ".join(_window(s, e) for s, e in scan.windows)
    nights = nights_label(scan.nights)
    return f"{windows} · {nights}" if windows else nights


def scan_url(base_url: str, scan_id: int, tab: Optional[str] = None) -> str:
    url = f"{base_url.rstrip('/')}/scans/{scan_id}"
    return f"{url}/{tab}" if tab else url


def site_link(p: NotificationPayload) -> str:
    return dated_booking_url(p.booking_url, p.booking_date, p.booking_end_date)


def _found_by_html(scan: AlertScan) -> str:
    return f"Found by your scan <b>{esc(scan.name)}</b>" if scan.name else "Found by your CampBuddy scan"


def _found_by_text(scan: AlertScan) -> str:
    return f'Found by your scan "{scan.name}"' if scan.name else "Found by your CampBuddy scan"


def footer_html(scan: AlertScan, base_url: str) -> str:
    who = f"your scan <b>{esc(scan.name)}</b>" if scan.name else "your CampBuddy scan"
    edit = link(scan_url(base_url, scan.id, "settings"), "Pause or edit this scan")
    return para(
        f"You're getting this because {who} ({esc(_windows_label(scan))}) is watching these campgrounds. "
        f"{edit}.<br>{esc(NOT_AFFILIATED)}",
        size=13, muted=True,
    )


def footer_text(scan: AlertScan, base_url: str) -> list[str]:
    who = f'your scan "{scan.name}"' if scan.name else "your CampBuddy scan"
    return [
        "--",
        f"You're getting this because {who} ({_windows_label(scan)}) is watching these campgrounds.",
        "Pause or edit this scan:",
        scan_url(base_url, scan.id, "settings"),
        NOT_AFFILIATED,
    ]


def _site_card(p: NotificationPayload, badge_html: str = "", button_label: str = BOOK_BUTTON) -> str:
    type_html = para(esc(_type_label(p)), muted=True, margin="2px 0 0") if p.campsite_type else ""
    fit_html = "".join(para(esc(line), size=13, margin="4px 0 0") for line in p.fit_reasons)
    return card(
        badge_html
        + para(f"Site {esc(p.site_name)}", size=18, weight=600)
        + type_html
        + fit_html
        + chip(esc(format_stay(p.booking_date, p.booking_end_date)), esc(nights_label(p.nights)))
        + button(site_link(p), button_label)
        + para(
            f"Dates are filled in for you: <b>{_mdy(p.booking_date)} – {_mdy(p.booking_end_date)}</b>",
            size=13, muted=True, margin="8px 0 0", align="center",
        )
    )


def _site_text(p: NotificationPayload, status: str = "", button_label: str = "Book this site now:") -> list[str]:
    head = f"Site {p.site_name}" + (f" ({_type_label(p)})" if p.campsite_type else "")
    lines = [status] if status else []
    return lines + [
        head,
        *p.fit_reasons,
        f"{format_stay(p.booking_date, p.booking_end_date)} · {nights_label(p.nights)}",
        f"Dates: {_mdy(p.booking_date)} – {_mdy(p.booking_end_date)}",
        button_label,
        site_link(p),
        "",
    ]


def _group_text_header(p: NotificationPayload) -> list[str]:
    label = location_label(p)
    return [label, "-" * len(label)]


def _capped_cards(groups, render, base_url: str, scan: AlertScan) -> str:
    html_out, shown = "", 0
    total = sum(len(g) for _, g in groups)
    for facility, group in groups:
        if shown >= MAX_EMAIL_CARDS:
            break
        html_out += section_title(_eyebrow(group[0]), facility)
        for p in group[: MAX_EMAIL_CARDS - shown]:
            html_out += render(p)
            shown += 1
    if total > shown:
        more = link(scan_url(base_url, scan.id, "results"), "see them all on your scan")
        html_out += para(f"…and {total - shown} more sites — {more}.", margin="4px 0 12px")
    return html_out


def _preheader(payloads: list[NotificationPayload], tail: str) -> str:
    who = f"Site {payloads[0].site_name}" if len(payloads) == 1 else _sites(len(payloads))
    r = single_range(payloads)
    when = f" · {short_range(*r)}" if r else ""
    return f"{who}{when}. {tail}"


def availability_email(payloads: list[NotificationPayload], scan: AlertScan, base_url: str) -> EmailParts:
    groups = group_by_facility(payloads)
    n = len(payloads)
    title = f"{_sites(n)} just opened at {_where(groups)}"
    subject_where = location_label(payloads[0]) if len(groups) == 1 else _where(groups)
    subject = f"{_sites(n)} just opened — {subject_where}{date_suffix(payloads)}"
    preheader = _preheader(payloads, "Open the link and press Add to Cart. Cancelled sites go fast.")
    view_url = scan_url(base_url, scan.id)

    content = heading(esc(title)) + para(
        f"{_found_by_html(scan)} · {link(view_url, 'View scan')}", muted=True, margin="8px 0 0",
    )
    content += _capped_cards(groups, _site_card, base_url, scan)
    how_items = [
        (f"<b>{esc(lead)}</b>{esc(rest)}" if lead else esc(rest)).replace("Add to Cart", "<b>Add to Cart</b>")
        for lead, rest in _HOW_THIS_WORKS
    ]
    content += panel(HOW_THIS_WORKS_TITLE, bullets(how_items))
    html_body = page(preheader, content, footer_html(scan, base_url))

    text = [title, _found_by_text(scan), "View scan:", view_url, ""]
    for _, group in groups:
        text += _group_text_header(group[0])
        for p in group:
            text += _site_text(p)
    text += [HOW_THIS_WORKS_TITLE, "-" * len(HOW_THIS_WORKS_TITLE)]
    text += [f"- {lead}{rest}" for lead, rest in _HOW_THIS_WORKS]
    text += [""] + footer_text(scan, base_url)

    return EmailParts(subject=subject, preheader=preheader, text="\n".join(text) + "\n", html=html_body)


TELEGRAM_LIMIT = 4000
_TELEGRAM_SUFFIX_RESERVE = 80
TELEGRAM_CLOSING = "👉 Open the link and press Add to Cart now. Cancelled sites go fast."


def _telegram_site_line(p: NotificationPayload) -> str:
    mark = "✅ " if p.cart_added else ""
    line = f"{mark}Site {p.site_name} · {_day(p.booking_date)} – {_day(p.booking_end_date)} ({nights_label(p.nights)})"
    return line + "".join(f"\n{r}" for r in p.fit_reasons)


def _telegram_blocks(payloads: list[NotificationPayload]) -> list[str]:
    groups = group_by_facility(payloads)
    blocks = []
    for _, group in groups:
        for i, p in enumerate(group):
            pin = f"📍 {location_label(p)}\n" if len(groups) > 1 and i == 0 else ""
            blocks.append(f"{pin}{_telegram_site_line(p)}\n{site_link(p)}\n")
    return blocks


def _telegram_truncate(header: str, blocks: list[str], footer: str, more_url: str,
                       limit: int = TELEGRAM_LIMIT) -> str:
    full = "\n".join([header, "", *blocks, footer])
    if len(full) <= limit:
        return full
    kept: list[str] = []
    used = len(header) + 2
    for block in blocks:
        if used + len(block) + 1 + _TELEGRAM_SUFFIX_RESERVE + len(more_url) > limit:
            break
        kept.append(block)
        used += len(block) + 1
    remaining = len(blocks) - len(kept)
    # The footer is dropped here: the "see all" link does the same job. It points at
    # the scan, not the email, because Telegram-only users get no email.
    return "\n".join([header, "", *kept]) + f"\n... and {remaining} more — see all: {more_url}"


def availability_telegram(payloads: list[NotificationPayload], scan: AlertScan, base_url: str) -> str:
    header = f"🏕 {_sites(len(payloads))} just opened at {_where(group_by_facility(payloads))}"
    return _telegram_truncate(header, _telegram_blocks(payloads), TELEGRAM_CLOSING,
                              scan_url(base_url, scan.id, "results"))


def cart_count_label(payloads: list[NotificationPayload]) -> str:
    carted = sum(1 for p in payloads if p.cart_added)
    verb = "is" if carted == 1 else "are"
    return f"{carted} of {_sites(len(payloads))} {verb} in your Recreation.gov cart"


def digest_telegram(payloads: list[NotificationPayload], scan: AlertScan, base_url: str) -> str:
    carted = sum(1 for p in payloads if p.cart_added)
    header = f"🏕 {cart_count_label(payloads)}"
    footer = (
        "✅ In your Recreation.gov cart — check out within ~15 min"
        if carted else "👉 Open the links and press Add to Cart."
    )
    return _telegram_truncate(header, _telegram_blocks(payloads), footer, scan_url(base_url, scan.id, "results"))


CARTED_BADGE = "In your cart — check out within ~15 min"
NOT_CARTED_BADGE = "Not carted — book it yourself"
CART_NOTE = ("Sign in on Recreation.gov and open your cart to check out. "
             "Holds last 15 minutes from when the site was added.")


def _digest_subject(payloads: list[NotificationPayload]) -> str:
    groups = group_by_facility(payloads)
    where = location_label(payloads[0]) if len(groups) == 1 else _where(groups)
    return f"{_sites(len(payloads))} available — {where}{date_suffix(payloads)}"


def _badge(p: NotificationPayload) -> str:
    text = CARTED_BADGE if p.cart_added else NOT_CARTED_BADGE
    return para(esc(text), size=13, weight=700, margin="0 0 8px", accent=True)


def digest_email(payloads: list[NotificationPayload], scan: AlertScan, base_url: str) -> EmailParts:
    groups = group_by_facility(payloads)
    title = cart_count_label(payloads)
    preheader = _preheader(payloads, "Sign in on Recreation.gov and open your cart to check out.")
    view_url = scan_url(base_url, scan.id)

    content = heading(esc(title)) + para(
        f"{_found_by_html(scan)} · {link(view_url, 'View scan')}", muted=True, margin="8px 0 0",
    ) + para(esc(CART_NOTE), margin="12px 0 0")
    content += _capped_cards(
        groups,
        lambda p: _site_card(p, _badge(p), "Open on Recreation.gov →" if p.cart_added else BOOK_BUTTON),
        base_url, scan,
    )
    html_body = page(preheader, content, footer_html(scan, base_url))

    text = [title, _found_by_text(scan), "View scan:", view_url, "", CART_NOTE, ""]
    for _, group in groups:
        text += _group_text_header(group[0])
        for p in group:
            if p.cart_added:
                text += _site_text(p, f"[{CARTED_BADGE}]", "Open on Recreation.gov:")
            else:
                text += _site_text(p, f"[{NOT_CARTED_BADGE}]")
    text += footer_text(scan, base_url)

    return EmailParts(subject=_digest_subject(payloads), preheader=preheader,
                      text="\n".join(text) + "\n", html=html_body)


def scan_stopped_email(scan: AlertScan, base_url: str) -> EmailParts:
    label = scan.name or "Your scan"
    reason = f"{label} has been stopped because all of its search dates are now in the past."
    next_step = "Edit the scan with new dates and reactivate it to keep searching."
    edit_url = scan_url(base_url, scan.id, "settings")

    content = (
        heading(esc("No upcoming dates left"))
        + para(esc(reason), margin="12px 0 0")
        + para(esc(next_step), margin="8px 0 16px")
        + button(edit_url, "Edit scan →")
    )
    footer = para(esc(NOT_AFFILIATED), size=13, muted=True)
    text = ["No upcoming dates left", "", reason, next_step, "", "Edit scan:", edit_url, "", "--", NOT_AFFILIATED]
    return EmailParts(
        subject=f"{label}: no upcoming dates left",
        preheader=f"{reason} {next_step}",
        text="\n".join(text) + "\n",
        html=page(f"{reason} {next_step}", content, footer),
    )


# Errors that come from how a scan is set up, not from Recreation.gov being
# down: they repeat every run until the owner changes the scan (#152). Keyed
# by a fragment of the error message, so past runs' stored messages match too.
_SETUP_PROBLEMS = [
    ("No campgrounds found to search",
     "None of the campgrounds in this scan can be booked on Recreation.gov right now, so there is "
     "nothing to check. They may be first come, first served, or closed for the season."),
    ("No search days configured",
     "None of the scan's dates fall on the days of the week it is limited to, so there is nothing to check."),
    ("Unsupported provider",
     "This scan uses a booking site CampBuddy can't check."),
    ("has no targeting",
     "This scan has no area, campground or campsite to watch."),
]


def setup_problem(error_message: Optional[str]) -> Optional[str]:
    """The plain-language reason for a setup error, or None for anything else."""
    for fragment, reason in _SETUP_PROBLEMS:
        if error_message and fragment in error_message:
            return reason
    return None


def scan_paused_email(scan: AlertScan, reason: str, base_url: str) -> EmailParts:
    label = scan.name or "Your scan"
    intro = f"We paused {label} because its last few checks all failed the same way:"
    next_step = "Change it in the scan's settings, then press Resume."
    edit_url = scan_url(base_url, scan.id, "settings")
    content = (
        heading(esc(f"{label} is paused"))
        + para(esc(intro), margin="12px 0 0")
        + para(esc(reason), margin="8px 0 0")
        + para(esc(next_step), margin="8px 0 16px")
        + button(edit_url, "Open scan settings →")
    )
    footer = para(esc(NOT_AFFILIATED), size=13, muted=True)
    text = [f"{label} is paused", "", intro, reason, next_step, "", "Scan settings:", edit_url, "", "--", NOT_AFFILIATED]
    return EmailParts(
        subject=f"{label} paused: it needs a change",
        preheader=f"{reason} {next_step}",
        text="\n".join(text) + "\n",
        html=page(f"{reason} {next_step}", content, footer),
    )
