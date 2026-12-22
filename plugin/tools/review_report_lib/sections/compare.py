# Responsibility: the "compare" section: before/after image pairs with a drag slider overlay and a side-by-side view.
from __future__ import annotations

from html import escape

from .. import markdown
from ..assets import fit_scale, img
from ..context import Context
from ..fields import check_keys, get, items, one_of
from ..widgets import backdrop_buttons, buttons

KEYS = {"pairs", "backdrop"}
_PAIR_KEYS = {"name", "before", "after", "before_label", "after_label", "note", "align"}
_MAX_WIDTH = 560
_MAX_HEIGHT = 320


def render(section: dict, context: Context, where: str) -> str:
    backdrop = one_of(section, "backdrop", ("dark", "light", "checker"), where, default="checker")
    out = [f'<div class="toolbar">{buttons("View", "data-view", [("slider", "Slider"), ("side", "Side by side")], "slider")}'
           f'{backdrop_buttons(backdrop)}</div>']
    for at, pair in items(section, "pairs", where):
        check_keys(pair, _PAIR_KEYS, at)
        before = context.picture(get(pair, "before", (str, dict), at, required=True), f"{at}.before")
        after = context.picture(get(pair, "after", (str, dict), at, required=True), f"{at}.after")
        name = get(pair, "name", str, at, default=after.label)
        labels = (get(pair, "before_label", str, at, default="Before"), get(pair, "after_label", str, at, default="After"))
        align = one_of(pair, "align", ("bottom", "center", "top-left"), at, default="bottom")
        note = get(pair, "note", str, at, default="")
        width = max(before.asset.width, after.asset.width)
        height = max(before.asset.height, after.asset.height)
        # One scale for both, so a size change shows as a size change.
        scale = min(fit_scale(width, 1, _MAX_WIDTH), fit_scale(1, height, _MAX_HEIGHT))
        stage = f"width:{round(width * scale)}px;aspect-ratio:{width}/{height}"
        group = context.unique_id("compare-" + name)
        layers, sides = [], []
        for side, picture, label in zip(("before", "after"), (before, after), labels):
            size = f"{picture.asset.width}x{picture.asset.height}"
            share = f'style="width:{100 * picture.asset.width / width:.3f}%"'  # shrinks with the stage
            layers.append(f'<div class="layer {side}">{img(picture.asset, scale, label, attrs=share)}</div>')
            sides.append(f'<figure style="width:{round(width * scale)}px"><div class="stage frame {align}" style="{stage}">'
                         + img(picture.asset, scale, label, "zoomable",
                               f'{share} data-group="{group}" data-caption="{escape(name)}: {escape(label)}" tabindex="0"')
                         + f"</div><figcaption>{escape(label)} <small>{size}</small></figcaption></figure>")
        out.append(
            f'<div class="pair panel"><h3>{escape(name)}</h3>'
            f'<div class="slider"><div class="tags" style="max-width:{round(width * scale)}px"><span>{escape(labels[0])}</span><span>{escape(labels[1])}</span></div>'
            f'<div class="stage overlay frame {align}" style="{stage}">'
            f'{"".join(layers)}<div class="divider"></div>'
            f'<input type="range" min="0" max="100" step="0.5" value="50" aria-label="Slide between {escape(labels[0])} and {escape(labels[1])}"></div></div>'
            f'<div class="side" hidden>{"".join(sides)}</div>'
            + (f'<div class="note">{markdown.render(note)}</div>' if note else "") + "</div>")
    return "".join(out)
