# Responsibility: the "options" section: candidate cards side by side, a score chart comparing them, and an
# expandable detail panel for each.
from __future__ import annotations

from html import escape

from .. import markdown, svg
from ..assets import fit_scale, img
from ..context import Context
from ..errors import SpecError
from ..fields import check_keys, get, items
from ..widgets import SERIES, legend

KEYS = {"items", "score_max"}
_ITEM_KEYS = {"name", "images", "summary", "pros", "cons", "cost", "scores", "detail", "recommended"}


def render(section: dict, context: Context, where: str) -> str:
    score_max = get(section, "score_max", (int, float), where, default=5)
    options = [_read(value, context, at, score_max) for at, value in items(section, "items", where, 2, 6)]
    names = [o["name"] for o in options]
    if len(set(names)) != len(names):
        raise SpecError(f"{where}.items", "option names must be different")
    # One thumbnail scale for every card, so the candidates keep their relative sizes.
    sizes = [p.asset for o in options for p in o["pictures"]]
    thumb = fit_scale(max((a.width for a in sizes), default=1), max((a.height for a in sizes), default=1),
                      256 if len(options) <= 3 else 128)
    criteria = list(dict.fromkeys(c for o in options for c in o["scores"]))
    cards, details = [], []
    for index, option in enumerate(options):
        anchor = context.unique_id("option-" + option["name"])
        context.option_targets.setdefault(option["name"], anchor)
        cards.append(_card(option, index, anchor, criteria, score_max, thumb))
        details.append(_detail(option, anchor))
    chart = ""
    if criteria:
        series = [(o["name"], [o["scores"].get(c) for c in criteria]) for o in options]
        chart = (f'<figure class="panel scores"><figcaption>Scores out of {svg.number(score_max)}</figcaption>'
                 f'{legend(names)}<div class="scroll">{svg.chart("bar", criteria, series, y_max=score_max, height=280)}'
                 "</div></figure>")
    return (f'<div class="cards">{"".join(cards)}</div><div class="details">{"".join(details)}</div>{chart}')


def _read(value, context: Context, where: str, score_max: float) -> dict:
    check_keys(value, _ITEM_KEYS, where)
    name = get(value, "name", str, where, required=True)
    scores = get(value, "scores", dict, where, default={})
    for criterion, score in scores.items():
        if isinstance(score, bool) or not isinstance(score, (int, float)) or not 0 <= score <= score_max:
            raise SpecError(f"{where}.scores.{criterion}", f"must be a number from 0 to {score_max}")
    images = get(value, "images", list, where, default=[])
    out = {"name": name, "scores": scores,
           "pictures": [context.picture(v, f"{where}.images[{i}]") for i, v in enumerate(images)],
           "recommended": get(value, "recommended", bool, where, default=False) or name == context.recommended}
    for key in ("summary", "cost", "detail"):
        out[key] = get(value, key, str, where, default="")
    for key in ("pros", "cons"):
        out[key] = [str(v) for v in get(value, key, list, where, default=[])]
    return out


def _card(option: dict, index: int, anchor: str, criteria: list[str], score_max: float,
          thumb: float) -> str:
    name = option["name"]
    thumbs = "".join(img(p.asset, thumb, p.label, "zoomable",
                         f'data-group="{anchor}" data-caption="{escape(p.caption or p.label)}" tabindex="0"')
                     for p in option["pictures"][:4])
    lists = "".join(f'<ul class="{cls}">' + "".join(f"<li>{markdown.inline(v)}</li>" for v in option[key]) + "</ul>"
                    for key, cls in (("pros", "pros"), ("cons", "cons")) if option[key])
    meters = "".join(
        f'<div class="meter" data-tip="{escape(c)}: {svg.number(option["scores"][c])}/{svg.number(score_max)}">'
        f'<span>{escape(c)}</span><i><b style="width:{100 * option["scores"][c] / score_max:.0f}%;'
        f'background:{SERIES[index]}"></b></i><em>{svg.number(option["scores"][c])}</em></div>'
        for c in criteria if c in option["scores"])
    badge = '<span class="badge">Recommended</span>' if option["recommended"] else ""
    cost = f'<p class="cost"><span>Cost</span> {markdown.inline(option["cost"])}</p>' if option["cost"] else ""
    total = ""
    if option["scores"]:
        total = f'<span class="total">Total {svg.number(sum(option["scores"].values()))}</span>'
    return (f'<article class="card{" best" if option["recommended"] else ""}" id="{anchor}" data-detail="{anchor}-detail">'
            f'<h3><i class="key" style="background:{SERIES[index]}"></i>{escape(name)}</h3>{badge}'
            f'<div class="thumbs stage">{thumbs}</div>'
            f'<div class="text">{markdown.render(option["summary"])}</div>{lists}{meters}{cost}'
            f'<footer>{total}<button type="button" class="more" aria-expanded="false" '
            f'aria-controls="{anchor}-detail">Details</button></footer></article>')


def _detail(option: dict, anchor: str) -> str:
    pictures = "".join(
        f'<figure><div class="stage">'
        f'{img(p.asset, fit_scale(p.asset.width, p.asset.height, 288), p.label, "zoomable", f"data-group={anchor}-d data-caption=\"{escape(p.caption or p.label)}\" tabindex=0")}'
        f'</div><figcaption>{escape(p.caption or p.label)}</figcaption></figure>' for p in option["pictures"])
    return (f'<div class="detail panel" id="{anchor}-detail" hidden><h3>{escape(option["name"])}</h3>'
            f'<div class="shots">{pictures}<div class="notes">{markdown.render(option["detail"] or option["summary"])}</div></div></div>')
