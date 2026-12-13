import json
from pathlib import Path

from agent.extract import extract
from validator.scoring import score_submission

ROOT = Path(__file__).resolve().parents[1]


def load_fixture(name: str) -> dict:
    return json.loads((ROOT / "fixtures" / f"{name}.json").read_text(encoding="utf-8"))


def press_source(task: dict) -> dict:
    return next(source for source in task["sources"] if source["id"] == "press")


def score(task: dict, source_id: str, draft: dict | None) -> dict:
    return score_submission(
        answer_key=task["answerKey"],
        sources=task["sources"],
        selected_source_id=source_id,
        draft=draft,
    )


def test_correct_draft_scores_100() -> None:
    task = load_fixture("launch")
    draft = extract(press_source(task))
    result = score(task, "press", draft)
    assert result["score"] == 100
    assert result["passed"] is True
    assert all(check["passed"] for check in result["checks"])


def test_wrong_date_scores_80_and_passes() -> None:
    task = load_fixture("launch")
    draft = dict(extract(press_source(task)))
    draft["eventDate"] = "2026-12-11"
    result = score(task, "press", draft)
    assert result["score"] == 80
    assert result["passed"] is True
    date_check = next(check for check in result["checks"] if check["key"] == "date")
    assert date_check["passed"] is False


def test_fabricated_quote_is_rejected_even_at_80() -> None:
    task = load_fixture("launch")
    draft = dict(extract(press_source(task)))
    draft["quote"] = "星港科技于2026年12月12日正式发布星环九号。"
    result = score(task, "press", draft)
    assert result["score"] == 80
    assert result["passed"] is False
    evidence = next(check for check in result["checks"] if check["key"] == "evidence")
    assert evidence["passed"] is False


def test_rumor_quote_is_rejected() -> None:
    task = load_fixture("launch")
    rumor = next(source for source in task["sources"] if source["id"] == "wire")
    result = score(
        task,
        "wire",
        {
            "company": "星港科技",
            "product": "星环一号",
            "eventDate": "2026-12-12",
            "sourceId": "wire",
            "quote": "消息人士称，星港科技预计发布星环一号，具体时间尚未确认。",
        },
    )
    assert result["score"] == 80
    assert result["passed"] is False
    evidence = next(check for check in result["checks"] if check["key"] == "evidence")
    assert evidence["passed"] is False


def test_missing_fields_fail_structure() -> None:
    task = load_fixture("launch")
    result = score(task, "press", {"company": "星港科技", "product": "星环一号", "sourceId": "press"})
    structure = next(check for check in result["checks"] if check["key"] == "structure")
    assert structure["passed"] is False
    assert result["passed"] is False


def test_swapped_fixture_follows_text_not_id() -> None:
    task = load_fixture("launch-swapped")
    release = next(source for source in task["sources"] if source["id"] == "wire")
    draft = extract(release)
    assert draft["sourceId"] == "wire"
    assert draft["product"] == "星环二号"
    result = score(task, "wire", draft)
    assert result["score"] == 100
    assert result["passed"] is True
