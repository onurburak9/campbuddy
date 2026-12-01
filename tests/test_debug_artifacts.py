"""Local-only evidence of what the browser showed. None of it goes to Grafana:
a screenshot of a logged-in page shows the account holder's name, and a trace
holds session cookies."""
import os
import time

import pytest

from playwright_service import debug_artifacts as da


def test_debug_dir_is_created_and_returned(tmp_path, monkeypatch):
    target = tmp_path / "debug"
    monkeypatch.setenv(da.DEBUG_DIR_ENV, str(target))
    assert da.debug_dir() == target
    assert target.is_dir()


@pytest.mark.skipif(hasattr(os, "geteuid") and os.geteuid() == 0,
                    reason="root ignores directory permissions")
def test_an_unwritable_debug_dir_disables_capture(tmp_path, monkeypatch):
    target = tmp_path / "ro"
    target.mkdir()
    target.chmod(0o500)
    monkeypatch.setenv(da.DEBUG_DIR_ENV, str(target))
    try:
        assert da.debug_dir() is None
    finally:
        target.chmod(0o700)


def test_a_debug_dir_that_cannot_be_created_disables_capture(tmp_path, monkeypatch):
    blocker = tmp_path / "file"
    blocker.write_text("x")
    monkeypatch.setenv(da.DEBUG_DIR_ENV, str(blocker / "sub"))
    assert da.debug_dir() is None


def test_video_and_trace_are_off_by_default(monkeypatch):
    monkeypatch.delenv(da.DEBUG_MODES_ENV, raising=False)
    assert da.enabled_modes() == set()


def test_modes_are_parsed_leniently(monkeypatch):
    monkeypatch.setenv(da.DEBUG_MODES_ENV, " Video , trace,bogus,")
    assert da.enabled_modes() == {"video", "trace"}


def test_session_ids_sort_by_time_and_are_unique():
    a, b = da.new_session_id(), da.new_session_id()
    assert a != b
    assert a[:16] <= b[:16]


def test_prune_keeps_only_the_newest_files_per_kind(tmp_path):
    now = time.time()
    for i in range(5):
        p = tmp_path / f"s{i}-login.png"
        p.write_text("x")
        os.utime(p, (now + i, now + i))
    (tmp_path / "keep.json").write_text("{}")
    da.prune(tmp_path, {".png": 2})
    assert sorted(p.name for p in tmp_path.glob("*.png")) == ["s3-login.png", "s4-login.png"]
    assert (tmp_path / "keep.json").exists()


def test_files_are_written_owner_only(tmp_path):
    """A trace holds session cookies; the restricted deploy user reads them
    through `docker compose cp`, not the bind mount."""
    path = da.write_json(tmp_path, "s1-login.json", {"a": 1})
    assert oct(path.stat().st_mode & 0o777) == "0o600"


def test_describe_reports_dir_and_modes(tmp_path, monkeypatch):
    monkeypatch.setenv(da.DEBUG_DIR_ENV, str(tmp_path))
    monkeypatch.setenv(da.DEBUG_MODES_ENV, "trace")
    line = da.describe()
    assert "event=debug_artifacts" in line
    assert "writable=true" in line
    assert "modes=trace" in line
