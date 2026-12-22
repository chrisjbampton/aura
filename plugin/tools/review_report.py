# Responsibility: command line entry for the review-report generator. Reads a JSON spec and writes ONE
# self-contained HTML page (images as data URIs, CSS and JS inline, no network) for the person to look at and choose
# from.
# The choosing happens in Aura; the report only makes the choice easy to see. The code is in review_report_lib/.
"""Usage: python review_report.py <spec.json> [-o out.html] [--profile <repo>/.aura/project.json]
                                [--brand NAME] [--accent #rrggbb]
Default output: the spec name with .html. --profile takes the brand and accent from the profile's "reviews" section;
--brand and --accent override it. Needs Pillow (pip install pillow).

Paths in the spec are relative to the spec file. Unknown keys, unknown section types and missing images are errors.
A full example of every section type is review_report_lib/example/spec.json.

Short example:

    {
      "title": "Borer redesign",
      "aura": "HUB-example-12",
      "summary": "Two new **borer** sprites. Segmented reads best at 1x.",
      "question": {"text": "Which borer?", "options": ["Segmented", "Drill head"], "recommended": "Segmented"},
      "sections": [
        {"type": "options", "title": "Candidates", "items": [
          {"name": "Segmented", "images": ["shots/a.png"], "summary": "Long, ringed body.",
           "pros": ["Readable"], "cons": ["Wide"], "cost": "1 art pass", "scores": {"Clarity": 5, "Mood": 3}},
          {"name": "Drill head", "images": ["shots/b.png"], "scores": {"Clarity": 3, "Mood": 5}}]},
        {"type": "compare", "title": "Before and after",
         "pairs": [{"name": "Borer", "before": "old/borer.png", "after": "new/borer.png"}]}
      ]
    }

Top level: title*, sections*, summary (markdown), aura (work item key), question {text*, options*, recommended}.
  question.options: names of option cards or section titles, or {"label": "...", "section": "<section id or title>"}.
  Markdown: paragraphs, **bold**, *italics*, - and 1. lists, `code`, [links](https://...), # headings.
  An image is "path" or {"src": path, "label", "caption", "tags": [..]} (png, jpg, gif, webp, svg).

Every section has type*, title*, and may have id and intro (markdown). By type (* = required):
  options  items* (2-6): {name*, images, summary, pros, cons, cost, scores {criterion: number}, detail (markdown),
           recommended}; score_max (default 5)
  compare  pairs*: {before*, after*, name, before_label, after_label, note, align: bottom|center|top-left}
  gallery  items*: images (with caption and tags for filtering); backdrop: dark|light|checker
  grid     columns (names), rows*: {name, cells: [image or null]} or {name, strip: image, frames: N} (a horizontal
           sprite strip, cut into N frames); fps (default 6, rows with play: false have no play button); backdrop
  chart    kind*: bar|line, x* (labels), series* (1-6): {name, values (number or null)}; x_label, y_label, unit
  diagram  nodes: {id*, label, note, accent: true}, edges: {from*, to*, label}, direction: down|right;
           or svg: "file.svg" instead of nodes and edges
  table    columns*, rows* (lists as long as columns); click a heading to sort
  notes    body* (markdown) or file* (markdown file); collapsed: true hides it behind an expander
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from review_report_lib.errors import SpecError
from review_report_lib.page import build


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build a self-contained review report from a JSON spec.")
    parser.add_argument("spec", type=Path)
    parser.add_argument("-o", "--out", type=Path, help="output file (default: the spec name with .html)")
    parser.add_argument("--profile", type=Path, help="the project's .aura/project.json, for its brand and accent")
    parser.add_argument("--brand", help="name in the page header (default: the profile's, else AURA)")
    parser.add_argument("--accent", help="accent colour as #rrggbb (default: the profile's, else the theme's)")
    args = parser.parse_args(argv)
    out = args.out or args.spec.with_suffix(".html")
    try:
        if out.resolve() == args.spec.resolve():
            raise SpecError("-o", "the output would overwrite the spec")
        brand, accent = _theme(args.profile)
        page = build(args.spec, args.brand or brand or "AURA", args.accent or accent)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(page, encoding="utf-8")
    except (SpecError, OSError) as error:
        print(f"review_report: {error}", file=sys.stderr)
        return 1
    print(f"wrote {out} ({out.stat().st_size / 1024:.0f} KB)")
    return 0


def _theme(profile: Path | None) -> tuple[str | None, str | None]:
    """The brand and accent a project profile gives its review reports."""
    if profile is None:
        return None, None
    try:
        data = json.loads(profile.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise SpecError("--profile", f"cannot read {profile}: {error}") from error
    reviews = data.get("reviews") or {}
    return reviews.get("brand") or data.get("name"), reviews.get("accent")


if __name__ == "__main__":
    sys.exit(main())
