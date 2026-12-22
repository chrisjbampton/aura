# Responsibility: the "chart" section: check the data series and draw them, with a legend and a data table.
from __future__ import annotations

from html import escape

from .. import svg
from ..context import Context
from ..errors import SpecError
from ..fields import check_keys, get, items, one_of
from ..widgets import legend

KEYS = {"kind", "x", "series", "x_label", "y_label", "unit"}


def render(section: dict, context: Context, where: str) -> str:
    kind = one_of(section, "kind", ("bar", "line"), where)
    labels = [str(v) for _, v in items(section, "x", where)]
    series = []
    for at, entry in items(section, "series", where, 1, 6):
        check_keys(entry, {"name", "values"}, at)
        values = [v for _, v in items(entry, "values", at)]
        if len(values) != len(labels):
            raise SpecError(f"{at}.values", f"has {len(values)} values for {len(labels)} x labels")
        if not all(v is None or (isinstance(v, (int, float)) and not isinstance(v, bool)) for v in values):
            raise SpecError(f"{at}.values", "must be numbers or null")
        series.append((get(entry, "name", str, at, default=""), values))
    x_label, y_label, unit = (get(section, k, str, where, default="") for k in ("x_label", "y_label", "unit"))
    names = [name for name, _ in series]
    head = "".join(f"<th>{escape(n or y_label or 'Value')}</th>" for n in names)
    rows = "".join(
        f"<tr><th scope=row>{escape(label)}</th>"
        + "".join(f"<td>{'-' if values[i] is None else svg.number(values[i]) + escape(unit)}</td>" for _, values in series)
        + "</tr>" for i, label in enumerate(labels))
    return (f'<figure class="panel">{legend(names)}<div class="scroll">'
            f'{svg.chart(kind, labels, series, x_label, y_label, unit)}</div>'
            f'<details><summary>Data table</summary><div class="scroll"><table><thead><tr><th>{escape(x_label)}</th>{head}</tr></thead>'
            f"<tbody>{rows}</tbody></table></div></details></figure>")
