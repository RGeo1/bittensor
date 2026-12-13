"""Offline product launch extraction. Only the selected source is input."""
import re
from datetime import date

_SENTENCES = re.compile(r"[^。！？!?；;\r\n]+[。！？!?；;]*")
_UNCERTAIN = re.compile(
    r"预计|预期|传闻|据传|网传|传言|传出|计划|拟于|有望|或将|可能|"
    r"消息人士|尚未|未确认|未经|否认|并未|并非|没有|暂未|将于|"
    r"疑似|预告|打算|据说|如果|假如|假设|示例|猜测|辟谣|[？?]"
)
_LAUNCH = re.compile(
    r"(?P<company>[\w·（）()& -]{1,80}?)\s*于\s*"
    r"(?P<year>[0-9]{4})年\s*(?P<month>[0-9]{1,2})月\s*(?P<day>[0-9]{1,2})日"
    r"\s*(?:已)?正式发布(?:了)?\s*(?P<product>[^，,：:。；;！!?？\r\n]{1,100}?)"
    r"\s*[。！!；;]*"
)


def extract(source):
    """Return the five-field draft or NO_EVIDENCE, never inspect labels or keys."""
    if isinstance(source, dict) and isinstance(source.get("text"), str) and (
        isinstance(source.get("id"), str) and source["id"].strip()
    ):
        for match in _SENTENCES.finditer(source["text"]):
            quote = match.group().strip()
            if _UNCERTAIN.search(quote):
                continue
            event = _LAUNCH.fullmatch(quote)
            if not event:
                continue
            try:
                when = date(*(int(event[k]) for k in ("year", "month", "day")))
            except ValueError:
                continue
            company, product = event["company"].strip(), event["product"].strip()
            if company and product:
                return dict(company=company, product=product, eventDate=when.isoformat(),
                            sourceId=source["id"], quote=quote)
    return {"error": "NO_EVIDENCE"}
