# Responsibility: turn the small markdown subset used in specs (paragraphs, headings, bold, italics, lists,
# inline code, links) into safe HTML. All other markup is escaped.
from __future__ import annotations

import re
from html import escape

_ITEM = re.compile(r"^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$")
_HEADING = re.compile(r"^(#{1,4})\s+(.*)$")
_LINK = re.compile(r"\[([^\]]+)\]\(([^)\s]+)\)")


def inline(text: str) -> str:
    """Bold, italics, code and links within one line."""
    held: list[str] = []

    def hold(html: str) -> str:
        held.append(html)
        return f"\0{len(held) - 1}\0"

    def link(match: re.Match) -> str:
        label, url = match[1], match[2]
        if not re.match(r"(https?:|mailto:|#)", url):
            return match[0]
        target = "" if url.startswith("#") else ' target="_blank" rel="noreferrer"'
        return hold(f'<a href="{escape(url)}"{target}>{_emphasis(escape(label))}</a>')

    text = str(text).replace("\0", "")
    text = re.sub(r"`([^`]+)`", lambda m: hold(f"<code>{escape(m[1])}</code>"), text)
    text = _LINK.sub(link, text)
    text = _emphasis(escape(text))
    while "\0" in text:
        text = re.sub(r"\0(\d+)\0", lambda m: held[int(m[1])], text)
    return text


def _emphasis(text: str) -> str:
    text = re.sub(r"\*\*(?=\S)(.+?)(?<=\S)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"(?<![*\w])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![*\w])", r"<em>\1</em>", text)
    return re.sub(r"(?<![\w_])_(?=\S)(.+?)(?<=\S)_(?![\w_])", r"<em>\1</em>", text)


def render(text: str) -> str:
    out: list[str] = []
    paragraph: list[str] = []
    entries: list[str] = []
    list_tag = ""

    def flush() -> None:
        nonlocal list_tag
        if paragraph:
            out.append(f"<p>{inline(' '.join(paragraph))}</p>")
            paragraph.clear()
        if entries:
            out.append(f"<{list_tag}>" + "".join(f"<li>{inline(e)}</li>" for e in entries) + f"</{list_tag}>")
            entries.clear()
        list_tag = ""

    for line in str(text).splitlines():
        item, heading = _ITEM.match(line), _HEADING.match(line)
        if not line.strip():
            flush()
        elif heading:
            flush()
            level = min(len(heading[1]) + 2, 5)
            out.append(f"<h{level}>{inline(heading[2])}</h{level}>")
        elif item:
            tag = "ul" if item[1] else "ol"
            if paragraph or (list_tag and list_tag != tag):
                flush()
            list_tag = tag
            entries.append(item[3])
        elif entries and line[:1].isspace():
            entries[-1] += " " + line.strip()
        else:
            if entries:
                flush()
            paragraph.append(line.strip())
    flush()
    return "".join(out)
