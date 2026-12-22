# Responsibility: the small pieces of page markup that several section types share (toolbars, legends, tables).
from __future__ import annotations

from html import escape

# Categorical slots for dark surfaces, in fixed order, validated against the panel colour (dataviz skill).
SERIES = ("#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#008300")


def buttons(label: str, attribute: str, choices: list[tuple[str, str]], active: str) -> str:
    """A segmented control; the page script reacts to the data attribute."""
    out = "".join(
        f'<button type="button" {attribute}="{escape(value)}" aria-pressed="{"true" if value == active else "false"}">'
        f"{escape(text)}</button>" for value, text in choices)
    return f'<div class="seg" role="group" aria-label="{escape(label)}"><span>{escape(label)}</span>{out}</div>'


def backdrop_buttons(active: str) -> str:
    return buttons("Backdrop", "data-bg", [("dark", "Dark"), ("light", "Light"), ("checker", "Checker")], active)


def legend(names: list[str]) -> str:
    if len(names) < 2:
        return ""
    keys = "".join(f'<span><i style="background:{SERIES[i]}"></i>{escape(name)}</span>' for i, name in enumerate(names))
    return f'<div class="legend">{keys}</div>'
