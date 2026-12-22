# Responsibility: draw data charts as inline SVG (grouped bars and lines on one value axis) with hover values.
from __future__ import annotations

import math
from html import escape

from .widgets import SERIES

_LEFT, _RIGHT, _TOP, _BOTTOM = 58, 16, 14, 52


def number(value: float) -> str:
    return f"{value:,.4f}".rstrip("0").rstrip(".")


def _ticks(low: float, high: float, count: int = 5) -> list[float]:
    span = (high - low) or 1
    raw = span / count
    magnitude = 10 ** math.floor(math.log10(raw))
    step = next(m * magnitude for m in (1, 2, 2.5, 5, 10) if m * magnitude >= raw)
    first, last = math.floor(low / step), math.ceil(high / step)
    return [round(i * step, 10) for i in range(first, last + 1)]


def chart(kind: str, labels: list[str], series: list[tuple[str, list]], x_label: str = "", y_label: str = "",
          unit: str = "", y_max: float | None = None, width: int = 920, height: int = 340) -> str:
    values = [v for _, data in series for v in data if v is not None]
    low, high = min(0, *values, 0), max(0, *values, 0)
    if y_max is not None:
        high = max(high, y_max)
    ticks = _ticks(low, high if high > low else low + 1)
    low, high = ticks[0], ticks[-1]
    plot_w, plot_h = width - _LEFT - _RIGHT, height - _TOP - _BOTTOM
    slot = plot_w / len(labels)

    def y(value: float) -> float:
        return _TOP + plot_h * (high - value) / (high - low)

    def tip(name: str, label: str, value: float) -> str:
        head = f"{name} | {label}" if name else label
        return f'data-tip="{escape(f"{head}: {number(value)}{unit}")}" tabindex="0"'

    out = [f'<svg class="chart" viewBox="0 0 {width} {height}" style="min-width:{min(width, 520)}px" role="img" '
           f'aria-label="{escape(y_label or "Chart")}">']
    for tick in ticks:
        out.append(f'<line class="gridline" x1="{_LEFT}" x2="{width - _RIGHT}" y1="{y(tick):.1f}" y2="{y(tick):.1f}"/>'
                   f'<text x="{_LEFT - 8}" y="{y(tick) + 4:.1f}" text-anchor="end">{number(tick)}</text>')
    every = max(1, math.ceil(len(labels) * 64 / plot_w))
    for i, label in enumerate(labels):
        if i % every == 0:
            short = label if len(label) <= 18 else label[:17] + "…"
            out.append(f'<text x="{_LEFT + slot * (i + 0.5):.1f}" y="{_TOP + plot_h + 18}" text-anchor="middle">'
                       f'{escape(short)}</text>')
    if kind == "bar":
        bar = max(1.0, min(36.0, (slot * 0.8 - 2 * (len(series) - 1)) / len(series)))
        group = bar * len(series) + 2 * (len(series) - 1)
        for s, (name, data) in enumerate(series):
            for i, value in enumerate(data):
                if value is None:
                    continue
                x = _LEFT + slot * i + (slot - group) / 2 + s * (bar + 2)
                out.append(_bar(x, bar, y(0), y(value), SERIES[s], tip(name, labels[i], value)))
    else:
        for s, (name, data) in enumerate(series):
            path, pen = "", "M"
            for i, value in enumerate(data):
                if value is None:
                    pen = "M"
                    continue
                path += f"{pen}{_LEFT + slot * (i + 0.5):.1f},{y(value):.1f}"
                pen = "L"
            out.append(f'<path d="{path}" fill="none" stroke="{SERIES[s]}" stroke-width="2"/>')
            for i, value in enumerate(data):
                if value is not None:
                    cx, cy = _LEFT + slot * (i + 0.5), y(value)
                    out.append(f'<g class="point" {tip(name, labels[i], value)}><circle cx="{cx:.1f}" cy="{cy:.1f}" r="11" '
                               f'fill="transparent"/><circle class="dot" cx="{cx:.1f}" cy="{cy:.1f}" r="4" fill="{SERIES[s]}"/></g>')
    out.append(f'<line class="axis" x1="{_LEFT}" x2="{width - _RIGHT}" y1="{y(0):.1f}" y2="{y(0):.1f}"/>')
    if x_label:
        out.append(f'<text class="title" x="{_LEFT + plot_w / 2}" y="{height - 8}" text-anchor="middle">{escape(x_label)}</text>')
    if y_label:
        out.append(f'<text class="title" transform="translate(14 {_TOP + plot_h / 2}) rotate(-90)" text-anchor="middle">'
                   f'{escape(y_label)}</text>')
    out.append("</svg>")
    return "".join(out)


def _bar(x: float, width: float, base: float, end: float, colour: str, tip: str) -> str:
    """A bar rounded at its data end only, anchored to the baseline."""
    sign = -1 if end < base else 1
    r = min(4.0, width / 2, abs(end - base))
    return (f'<path class="bar" fill="{colour}" {tip} d="M{x:.1f},{base:.1f}V{end - sign * r:.1f}'
            f'Q{x:.1f},{end:.1f} {x + r:.1f},{end:.1f}H{x + width - r:.1f}'
            f'Q{x + width:.1f},{end:.1f} {x + width:.1f},{end - sign * r:.1f}V{base:.1f}Z"/>')
