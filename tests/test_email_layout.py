from core.email_layout import EmailParts, build_message, button, esc, page


def test_build_message_is_multipart_alternative_text_first():
    msg = build_message(EmailParts("S", "pre", "plain body", "<p>html</p>"), "a@x", "b@x")
    assert msg.get_content_type() == "multipart/alternative"
    assert [p.get_content_type() for p in msg.get_payload()] == ["text/plain", "text/html"]
    assert msg["Subject"] == "S"
    assert msg["From"] == "a@x"
    assert msg["To"] == "b@x"


def test_page_has_hidden_preheader_and_dark_mode_block():
    h = page("Site 088 · Jan 13-16", "<p>x</p>", "<p>f</p>")
    assert "Site 088 · Jan 13-16" in h
    assert "display:none" in h
    assert "prefers-color-scheme: dark" in h


def test_page_has_no_images_or_scripts():
    h = page("p", "<p>x</p>", "<p>f</p>")
    assert "<img" not in h
    assert "<script" not in h


def test_page_escapes_preheader():
    h = page("<b>x</b>", "", "")
    assert "&lt;b&gt;x&lt;/b&gt;" in h


def test_button_is_table_cell_with_escaped_href():
    b = button('https://x/?a=1&b="2"', "Go")
    assert "<td" in b
    assert "bgcolor=" in b
    assert 'href="https://x/?a=1&amp;b=&quot;2&quot;"' in b


def test_esc_escapes_quotes():
    assert esc('<a "b">&') == "&lt;a &quot;b&quot;&gt;&amp;"


def test_button_pads_the_cell_for_outlook():
    assert "mso-padding-alt:14px 18px" in button("https://x", "Go")
