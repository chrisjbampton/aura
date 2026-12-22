# Responsibility: the "grid" section: a matrix of images (rows by columns), with frame sequences that can be played.
from __future__ import annotations

from html import escape

from ..assets import fit_scale, img
from ..context import Context
from ..errors import SpecError
from ..fields import check_keys, get, items, one_of
from ..widgets import backdrop_buttons, buttons

KEYS = {"columns", "rows", "fps", "backdrop"}
_ROW_KEYS = {"name", "cells", "strip", "frames", "play", "fps"}


def render(section: dict, context: Context, where: str) -> str:
    backdrop = one_of(section, "backdrop", ("dark", "light", "checker"), where, default="checker")
    fps = get(section, "fps", (int, float), where, default=6)
    rows = []
    for at, row in items(section, "rows", where):
        check_keys(row, _ROW_KEYS, at)
        name = get(row, "name", str, at, default="")
        if ("strip" in row) == ("cells" in row):
            raise SpecError(at, "needs either 'cells' or 'strip' with 'frames'")
        if "strip" in row:
            path = get(row, "strip", str, at, required=True)
            count = get(row, "frames", int, at, required=True)
            cells = context.assets.frames(path, count, f"{at}.strip")
        else:
            cells = [None if v is None else context.picture(v, cell).asset
                     for cell, v in items(row, "cells", at)]
        rate = get(row, "fps", (int, float), at, default=fps)
        if not 0 < rate <= 60:
            raise SpecError(f"{at}.fps", "must be above 0 and at most 60")
        rows.append((name, cells, get(row, "play", bool, at, default="strip" in row), rate))
    widest = max(len(cells) for _, cells, _, _ in rows)
    columns = [str(c) for c in get(section, "columns", list, where, default=[str(i + 1) for i in range(widest)])]
    if widest > len(columns):
        raise SpecError(f"{where}.columns", f"a row has {widest} cells but there are {len(columns)} columns")
    playable = any(play for _, _, play, _ in rows)
    group = context.unique_id("grid")
    head = "".join(f"<th>{escape(c)}</th>" for c in columns)
    body = []
    for name, cells, play, rate in rows:
        out = [f'<th scope="row">{escape(name)}</th>']
        if playable:
            out.append('<td class="player">')
            frames = [a for a in cells if a is not None]
            if play and frames:
                first = frames[0]
                scale = fit_scale(max(a.width for a in frames), max(a.height for a in frames), 96)
                out.append(f'<div class="stage preview">{img(first, scale, f"{name} animation", "frame-view")}</div>'
                           f'<button type="button" class="play" aria-pressed="false" data-frames="{",".join(a.key for a in frames)}">Play</button>'
                           f'<label><input type="number" class="fps" min="1" max="60" value="{rate:g}"> fps</label>')
            out.append("</td>")
        for i in range(len(columns)):
            asset = cells[i] if i < len(cells) else None
            if asset is None:
                out.append('<td class="none">-</td>')
                continue
            base = min(1.0, 160 / max(asset.width, asset.height))
            caption = escape(f"{name} / {columns[i]}")
            image = img(asset, base, caption, "zoomable zoom",
                        f'data-base="{base:.4f}" data-group="{group}" data-caption="{caption}" tabindex="0"')
            out.append(f'<td><div class="stage">{image}</div></td>')
        body.append(f"<tr>{''.join(out)}</tr>")
    zoom = buttons("Zoom", "data-zoom", [(z, z + "x") for z in ("1", "2", "4", "8")], "2")
    preview = "<th>Animation</th>" if playable else ""
    return (f'<div class="toolbar">{zoom}{backdrop_buttons(backdrop)}</div>'
            f'<div class="scroll panel"><table class="matrix"><thead><tr><th></th>{preview}{head}</tr></thead>'
            f'<tbody>{"".join(body)}</tbody></table></div>')
