from core.pii import mask_email


def test_an_email_is_masked_but_still_recognisable():
    assert mask_email("onurburak9@gmail.com") == "o***@gmail.com"


def test_a_one_letter_local_part_is_masked_too():
    assert mask_email("a@b.co") == "a***@b.co"


def test_non_emails_are_masked_entirely():
    assert mask_email("not-an-email") == "***"


def test_none_stays_none():
    assert mask_email(None) is None
