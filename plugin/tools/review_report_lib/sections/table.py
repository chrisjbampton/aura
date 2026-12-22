# Responsibility: the "table" section: a table whose columns sort on click (assets/data.js).
from __future__ import annotations

from .. import markdown
from ..context import Context
from ..errors import SpecError
from ..fields import items

KEYS = {"columns", "rows"}


def render(section: dict, context: Context, where: str) -> str:
    columns = [str(v) for _, v in items(section, "columns", where)]
    head = "".join(f'<th aria-sort="none"><button type="button" class="sort">{markdown.inline(c)}</button></th>' for c in columns)
    body = []
    for at, row in items(section, "rows", where):
        if not isinstance(row, list) or len(row) != len(columns):
            raise SpecError(at, f"must be a list of {len(columns)} values")
        cells = []
        for value in row:
            if value is None:
                cells.append("<td>-</td>")
            else:
                number = isinstance(value, (int, float)) and not isinstance(value, bool)
                cells.append(f'<td class="num">{value}</td>' if number else f"<td>{markdown.inline(value)}</td>")
        body.append(f"<tr>{''.join(cells)}</tr>")
    return (f'<div class="scroll panel"><table class="sortable"><thead><tr>{head}</tr></thead>'
            f'<tbody>{"".join(body)}</tbody></table></div>')
