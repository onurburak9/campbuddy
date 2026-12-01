"""Keep personal data out of logs that ship to Grafana Cloud."""
import re

_EMAIL = re.compile(r"^([^@\s])[^@\s]*(@[^@\s]+)$")


def mask_email(value: str | None) -> str | None:
    """`onurburak9@gmail.com` -> `o***@gmail.com`: enough to tell users
    apart in a log, not enough to contact them."""
    if value is None:
        return None
    m = _EMAIL.match(value.strip())
    return f"{m.group(1)}***{m.group(2)}" if m else "***"
