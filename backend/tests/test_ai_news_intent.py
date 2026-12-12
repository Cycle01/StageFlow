"""`news` intent: rules, card and reply (organizer news + curated social feed)."""

from app.ai import intent_rules, phrasing


def test_news_intent_rules():
    for text in ("anything new?", "what's new at the festival", "ce e nou?", "ce s-a anuntat pe instagram", "line-up 2027 announcements"):
        assert intent_rules.parse(text).intent == "news", text
    assert intent_rules.parse("ce e nou?").language == "ro"
    # Queue questions still win where they should.
    assert intent_rules.parse("how long is the queue at the burger").intent == "queue_status"


def test_news_reply():
    card = {"type": "news", "items": [{"title": "Becky G · Lucenzo"}], "actions": []}
    assert phrasing.render("en", "news", [card]) == "What's new: Becky G · Lucenzo."
    assert phrasing.render("ro", "news", [card]).startswith("Ce e nou:")
    assert phrasing.render("en", "news", [{"type": "news", "items": [], "actions": []}]).startswith("No news yet")
