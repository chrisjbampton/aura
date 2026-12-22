# Responsibility: assemble the whole page from a spec: header with section index, summary, the "Decide in Aura"
# panel, each section (through the section registry), and the inline CSS, JS and image data.
from __future__ import annotations

import json
import re
from html import escape
from pathlib import Path

from . import markdown
from .context import Context
from .errors import SpecError
from .fields import check_keys, get, items
from .sections import RENDERERS

_ASSETS = Path(__file__).resolve().parent / "assets"
_SCRIPTS = ("core.js", "images.js", "data.js")
_TOP_KEYS = {"title", "summary", "aura", "question", "sections"}
_COMMON_KEYS = {"type", "title", "id", "intro"}
_HEX = re.compile(r"#[0-9a-fA-F]{6}")
_CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'"


def _load(spec_path: Path) -> dict:
    try:
        return json.loads(spec_path.read_text(encoding="utf-8-sig"))
    except FileNotFoundError as error:
        raise SpecError(str(spec_path), "spec file not found") from error
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise SpecError(str(spec_path), f"not valid UTF-8 JSON: {error}") from error


def build(spec_path: Path, brand: str = "AURA", accent: str | None = None) -> str:
    """The page for a spec. brand heads the page; accent (a #rrggbb colour) replaces the theme's accent."""
    spec = _load(spec_path)
    check_keys(spec, _TOP_KEYS, "spec")
    title = get(spec, "title", str, "spec", required=True)
    question = get(spec, "question", dict, "spec")
    context = Context.for_spec(spec_path)
    if question is not None:
        check_keys(question, {"text", "options", "recommended"}, "question")
        context.recommended = get(question, "recommended", str, "question")

    nav, bodies = [], []
    for where, section in items(spec, "sections", "spec"):
        if not isinstance(section, dict):
            raise SpecError(where, "must be an object")
        kind = get(section, "type", str, where, required=True)
        if kind not in RENDERERS:
            raise SpecError(where, f"unknown section type '{kind}'; known: {', '.join(RENDERERS)}")
        renderer = RENDERERS[kind]
        check_keys(section, _COMMON_KEYS | renderer.KEYS, where)
        heading = get(section, "title", str, where, required=True)
        anchor = context.unique_id(get(section, "id", str, where, default=heading))
        context.section_targets[heading] = anchor
        context.section_targets[anchor] = anchor
        if "id" in section:
            context.section_targets[section["id"]] = anchor
        intro = get(section, "intro", str, where, default="")
        nav.append(f'<a href="#{anchor}">{escape(heading)}</a>')
        bodies.append(f'<section id="{anchor}" class="block type-{kind} bg-dark"><h2>{escape(heading)}</h2>'
                      + (f'<div class="intro">{markdown.render(intro)}</div>' if intro else "")
                      + renderer.render(section, context, where) + "</section>")

    summary = get(spec, "summary", str, "spec", default="")
    aura = get(spec, "aura", str, "spec", default="")
    panel = _question_panel(question, context) if question is not None else ""
    css = (_ASSETS / "report.css").read_text(encoding="utf-8")
    if accent is not None:
        if not _HEX.fullmatch(accent):
            raise SpecError("--accent", f"'{accent}' is not a #rrggbb colour")
        css = css.replace("--accent:#efbd67", f"--accent:{accent}", 1)
    script = "\n".join((_ASSETS / name).read_text(encoding="utf-8") for name in _SCRIPTS)
    data = json.dumps(context.assets.uris).replace("<", "\\u003c")
    return "".join([
        "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n",
        f'<meta http-equiv="Content-Security-Policy" content="{_CSP}">\n',
        '<meta name="viewport" content="width=device-width,initial-scale=1">\n',
        f"<title>{escape(title)}</title>\n<link rel=\"icon\" href=\"data:,\">\n<style>\n{css}</style>\n</head>\n<body>\n",
        f'<header id="top"><a class="brand" href="#top">{escape(brand.upper())} <small>Review</small></a>',
        f'<span class="aura" title="Aura work item">{escape(aura)}</span>' if aura else "",
        f'<nav aria-label="Sections">{"".join(nav)}</nav></header>\n<main>\n<h1>{escape(title)}</h1>\n',
        f'<div class="summary">{markdown.render(summary)}</div>\n' if summary else "",
        panel, "\n".join(bodies), "\n</main>\n",
        f'<script type="application/json" id="assets">{data}</script>\n<script>\n{script}</script>\n</body>\n</html>\n',
    ])


def _question_panel(question: dict, context: Context) -> str:
    text = get(question, "text", str, "question", required=True)
    links, labels = [], []
    for where, option in items(question, "options", "question"):
        if isinstance(option, str):
            label, wanted = option, None
        else:
            check_keys(option, {"label", "section"}, where)
            label = get(option, "label", str, where, required=True)
            wanted = get(option, "section", str, where)
        if wanted is not None:
            target = context.section_targets.get(wanted)
        else:
            target = context.option_targets.get(label) or context.section_targets.get(label)
        if target is None:
            raise SpecError(where, f"'{wanted or label}' matches no option card or section; "
                                   'use {"label": ..., "section": <section title or id>}')
        labels.append(label)
        best = label == context.recommended
        badge = '<span class="badge">Recommended</span>' if best else ""
        links.append(f'<li><a class="choice{" best" if best else ""}" href="#{target}"><span>{escape(label)}</span>{badge}</a></li>')
    if context.recommended is not None and context.recommended not in labels:
        raise SpecError("question.recommended", f"'{context.recommended}' is not one of the options")
    return (f'<aside class="decide" aria-label="Decide in Aura"><div class="kicker">Decide in Aura</div>'
            f'<p>{markdown.inline(text)}</p><ul>{"".join(links)}</ul></aside>\n')
