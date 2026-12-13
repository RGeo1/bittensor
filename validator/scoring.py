"""Independent scoring for TAO World submissions.

The scorer reads the Owner-locked answer key and the selected source directly.
It must never call ``agent.extract`` or trust the draft's own claims.
"""

from __future__ import annotations

import re
from datetime import date
from typing import Any

SENTENCE_RE = re.compile(r"[^。！？!?；;\r\n]+[。！？!?；;]*")
UNCERTAIN_RE = re.compile(
    r"预计|预期|传闻|据传|网传|传言|传出|计划|拟于|将于|即将|定于|"
    r"有望|或将|可能|消息人士|尚未|未确认|未经|否认|并未|并非|"
    r"没有|暂未|疑似|预告|据说|如果|假如|假设|示例|猜测|辟谣|[？?]"
)
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

STRUCTURE_POINTS = 20
COMPANY_POINTS = 20
PRODUCT_POINTS = 20
DATE_POINTS = 20
EVIDENCE_POINTS = 20


def _valid_iso_date(value: Any) -> bool:
    if not isinstance(value, str) or not DATE_RE.match(value):
        return False
    try:
        parsed = date.fromisoformat(value)
    except ValueError:
        return False
    return parsed.isoformat() == value


def _sentences(text: str) -> list[str]:
    return [match.group().strip() for match in SENTENCE_RE.finditer(text) if match.group().strip()]


def _date_variants(value: Any) -> list[str]:
    if not _valid_iso_date(value):
        return []
    parsed = date.fromisoformat(value)
    return [
        f"{parsed.year}年{parsed.month}月{parsed.day}日",
        f"{parsed.year}年{parsed.month:02d}月{parsed.day:02d}日",
        f"{parsed.year}-{parsed.month:02d}-{parsed.day:02d}",
    ]


def _check(key: str, points: int, passed: bool, message: str) -> dict:
    return {"key": key, "points": points, "passed": passed, "message": message}


def score_submission(
    *,
    answer_key: dict | None,
    sources: list[dict] | None,
    selected_source_id: str,
    draft: dict | None,
) -> dict:
    """Return ``{score, passed, checks}`` for one draft.

    Five checks worth 20 points each. Passing requires at least 80 total and
    both ``structure`` and ``evidence`` to pass.
    """
    answer_key = answer_key or {}
    sources = sources or []
    source = next((item for item in sources if item.get("id") == selected_source_id), None)
    source_text = source.get("text", "") if isinstance(source, dict) else ""

    draft = draft if isinstance(draft, dict) else {}
    fields = ("company", "product", "eventDate", "sourceId", "quote")
    present = all(isinstance(draft.get(key), str) and draft[key].strip() for key in fields)
    date_ok = present and _valid_iso_date(draft.get("eventDate"))
    source_ok = present and source is not None and draft.get("sourceId") == selected_source_id
    structure_ok = present and date_ok and source_ok

    if structure_ok:
        structure_message = "五个字段完整，日期格式正确，来源有效"
    elif not present:
        structure_message = "五个字段不完整或存在空值"
    elif not date_ok:
        structure_message = "eventDate 不是合法的 YYYY-MM-DD 日期"
    else:
        structure_message = "sourceId 与所选来源不一致或来源不存在"

    company = draft.get("company", "").strip() if isinstance(draft.get("company"), str) else ""
    product = draft.get("product", "").strip() if isinstance(draft.get("product"), str) else ""
    event_date = draft.get("eventDate", "") if isinstance(draft.get("eventDate"), str) else ""
    quote = draft.get("quote", "").strip() if isinstance(draft.get("quote"), str) else ""

    answer_company = str(answer_key.get("company", "")).strip()
    answer_product = str(answer_key.get("product", "")).strip()
    answer_date = answer_key.get("eventDate")

    company_ok = bool(company) and company == answer_company
    product_ok = bool(product) and product == answer_product
    date_match_ok = _valid_iso_date(event_date) and event_date == answer_date

    quote_in_source = bool(quote) and quote in source_text
    complete_sentence = quote in set(_sentences(source_text))
    answer_dates = _date_variants(answer_date)
    supports_event = (
        bool(company) and bool(product)
        and company in quote
        and product in quote
        and any(variant in quote for variant in answer_dates)
        and "发布" in quote
    )
    has_uncertainty = bool(UNCERTAIN_RE.search(quote))
    evidence_ok = quote_in_source and complete_sentence and supports_event and not has_uncertainty

    if evidence_ok:
        evidence_message = "引文逐字出现在所选来源中，是完整句，能支持标准事件"
    elif not quote:
        evidence_message = "缺少证据原句"
    elif not quote_in_source:
        evidence_message = "引文未逐字出现在所选来源中"
    elif not complete_sentence:
        evidence_message = "引文不是来源中的完整句子"
    elif has_uncertainty:
        evidence_message = "引文包含预计、传闻或未确认表述"
    else:
        evidence_message = "引文未包含标准的公司、产品和日期"

    checks = [
        _check("structure", STRUCTURE_POINTS if structure_ok else 0, structure_ok, structure_message),
        _check("company", COMPANY_POINTS if company_ok else 0, company_ok,
               "公司与标准答案一致" if company_ok else "公司与标准答案不一致"),
        _check("product", PRODUCT_POINTS if product_ok else 0, product_ok,
               "产品与标准答案一致" if product_ok else "产品与标准答案不一致"),
        _check("date", DATE_POINTS if date_match_ok else 0, date_match_ok,
               "日期与标准答案一致" if date_match_ok else "日期与标准答案不一致"),
        _check("evidence", EVIDENCE_POINTS if evidence_ok else 0, evidence_ok, evidence_message),
    ]
    score = sum(item["points"] for item in checks)
    passed = score >= 80 and structure_ok and evidence_ok
    return {"score": score, "passed": passed, "checks": checks}
