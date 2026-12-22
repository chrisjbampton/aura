# Responsibility: the "notes" section: markdown text, optionally collapsed behind an expander.
from __future__ import annotations

from .. import markdown
from ..context import Context
from ..errors import SpecError
from ..fields import get

KEYS = {"body", "file", "collapsed"}


def render(section: dict, context: Context, where: str) -> str:
    if ("body" in section) == ("file" in section):
        raise SpecError(where, "needs either 'body' or 'file'")
    if "file" in section:
        path = context.assets.resolve(get(section, "file", str, where, required=True), f"{where}.file")
        text = path.read_text(encoding="utf-8-sig", errors="replace")
    else:
        text = get(section, "body", str, where, required=True)
    html = f'<div class="notes">{markdown.render(text)}</div>'
    if get(section, "collapsed", bool, where, default=False):
        return f'<details class="panel"><summary>Show notes</summary>{html}</details>'
    return f'<div class="panel">{html}</div>'
