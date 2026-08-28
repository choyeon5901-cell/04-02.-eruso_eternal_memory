from app.api.community import canonical_feedback_status


def test_canonical_feedback_status_pending_aliases():
    assert canonical_feedback_status("pending") == "pending"
    assert canonical_feedback_status("신청") == "pending"
    assert canonical_feedback_status("all") is None
    assert canonical_feedback_status("") is None
    assert canonical_feedback_status(None) is None


def test_canonical_feedback_status_reviewing_is_not_pending():
    assert canonical_feedback_status("reviewing") == "reviewing"
    assert canonical_feedback_status("검토중") == "reviewing"
    assert canonical_feedback_status("검토중") != "pending"
