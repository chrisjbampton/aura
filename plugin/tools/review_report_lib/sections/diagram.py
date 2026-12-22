# Responsibility: the "diagram" section: read nodes and edges (or a ready-made SVG file) and draw the laid-out
# graph as inline SVG. Positions come from diagram_layout; highlighting is in assets/data.js.
from __future__ import annotations

import textwrap
from html import escape

from ..assets import img
from ..context import Context
from ..errors import SpecError
from ..fields import check_keys, get, items, one_of
from .diagram_layout import layout

KEYS = {"nodes", "edges", "direction", "svg"}
_LINE = 17


def render(section: dict, context: Context, where: str) -> str:
    if "svg" in section:
        if "nodes" in section or "edges" in section:
            raise SpecError(where, "give either 'svg' or 'nodes' and 'edges'")
        asset = context.assets.load(get(section, "svg", str, where, required=True), f"{where}.svg")
        image = img(asset, 1.0, section["title"], "zoomable vector",
                    f'data-group="{context.unique_id("diagram")}" data-caption="{escape(section["title"])}" tabindex="0"')
        return f'<div class="panel scroll">{image}</div>'
    direction = one_of(section, "direction", ("down", "right"), where, default="down")
    nodes, lines, sizes = {}, {}, {}
    for at, node in items(section, "nodes", where):
        check_keys(node, {"id", "label", "note", "accent"}, at)
        key = get(node, "id", str, at, required=True)
        if key in nodes:
            raise SpecError(f"{at}.id", f"duplicate node id '{key}'")
        label = get(node, "label", str, at, default=key)
        lines[key] = textwrap.wrap(label, 20) or [key]
        sizes[key] = (max(64, max(map(len, lines[key])) * 7.8 + 26), len(lines[key]) * _LINE + 18)
        nodes[key] = (get(node, "note", str, at, default=""), get(node, "accent", bool, at, default=False))
    edges = []
    for at, edge in (items(section, "edges", where, 0) if "edges" in section else []):
        check_keys(edge, {"from", "to", "label"}, at)
        ends = []
        for end in ("from", "to"):
            key = get(edge, end, str, at, required=True)
            if key not in nodes:
                raise SpecError(f"{at}.{end}", f"no node with id '{key}'")
            ends.append(key)
        edges.append((ends[0], ends[1], get(edge, "label", str, at, default="")))
    graph = layout(sizes, [(a, b) for a, b, _ in edges], direction)
    marker = context.unique_id("arrow")
    out = [f'<svg class="diagram" viewBox="0 0 {graph.width:.0f} {graph.height:.0f}" width="{graph.width:.0f}" '
           f'height="{graph.height:.0f}" role="group" aria-label="{escape(section["title"])}">'
           f'<defs><marker id="{marker}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">'
           f'<path d="M0,0L10,5L0,10Z" fill="context-stroke"/></marker></defs>']
    labels = []
    for (start, end, label), route in zip(edges, graph.routes):
        data = f'data-from="{escape(start)}" data-to="{escape(end)}"'
        out.append(f'<path class="edge" {data} d="{route.path}" marker-end="url(#{marker})"/>')
        if label:
            x, y = route.middle
            width = len(label) * 6.6 + 10
            labels.append(f'<g class="edge-label" {data}><rect x="{x - width / 2:.1f}" y="{y - 10:.1f}" width="{width:.1f}" height="19" rx="4"/>'
                          f'<text x="{x:.1f}" y="{y + 4:.1f}" text-anchor="middle">{escape(label)}</text></g>')
    out += labels
    for key, (note, accent) in nodes.items():
        x, y = graph.centres[key]
        width, height = sizes[key]
        tip = f' data-tip="{escape(note)}"' if note else ""
        text = "".join(f'<text x="{x:.1f}" y="{y - (len(lines[key]) - 1) * _LINE / 2 + i * _LINE + 5:.1f}" text-anchor="middle">{escape(t)}</text>'
                       for i, t in enumerate(lines[key]))
        out.append(f'<g class="node{" accent" if accent else ""}" data-id="{escape(key)}" tabindex="0"{tip}>'
                   f'<rect x="{x - width / 2:.1f}" y="{y - height / 2:.1f}" width="{width:.1f}" height="{height:.1f}" rx="7"/>{text}</g>')
    out.append("</svg>")
    return f'<div class="panel scroll">{"".join(out)}</div><p class="hint">Hover a box to see its connections; click to keep them lit.</p>'
