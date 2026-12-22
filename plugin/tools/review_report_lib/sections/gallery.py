# Responsibility: the "gallery" section: captioned images with tag filtering, zoom and backdrop controls.
# Clicking an image opens the lightbox (assets/images.js).
from __future__ import annotations

from html import escape

from .. import markdown
from ..assets import img
from ..context import Context
from ..fields import items, one_of
from ..widgets import backdrop_buttons, buttons

KEYS = {"items", "backdrop"}
_LARGE = 300


def render(section: dict, context: Context, where: str) -> str:
    backdrop = one_of(section, "backdrop", ("dark", "light", "checker"), where, default="dark")
    pictures = [context.picture(value, at) for at, value in items(section, "items", where)]
    tags = list(dict.fromkeys(tag for p in pictures for tag in p.tags))
    group = context.unique_id("gallery")
    tools = [buttons("Zoom", "data-zoom", [(z, z + "x") for z in ("1", "2", "4", "8")], "1"), backdrop_buttons(backdrop)]
    if tags:
        tools.insert(0, buttons("Tag", "data-filter", [("", "All")] + [(t, t) for t in tags], ""))
    figures = []
    for p in pictures:
        # Sprites show at true size at 1x; screenshots are first fitted to the card.
        base = min(1.0, _LARGE / max(p.asset.width, p.asset.height))
        chips = "".join(f"<span>{escape(t)}</span>" for t in p.tags)
        image = img(p.asset, base, p.label, "zoomable zoom",
                    f'data-base="{base:.4f}" data-group="{group}" data-caption="{escape(p.caption or p.label)}" tabindex="0"')
        figures.append(
            f'<figure data-tags="{escape("|" + "|".join(p.tags) + "|")}"><div class="stage view">{image}</div>'
            f'<figcaption><strong>{escape(p.label)}</strong> <small>{p.asset.width}x{p.asset.height}</small>'
            f'{markdown.render(p.caption)}<div class="chips">{chips}</div></figcaption></figure>')
    return f'<div class="toolbar">{"".join(tools)}</div><div class="gallery">{"".join(figures)}</div>'
