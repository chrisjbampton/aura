# Responsibility: load the images a spec names, once each, as data URIs with their pixel sizes, and write the
# <img> tags that refer to them (the page script fills in each src, so a repeated image is embedded once).
from __future__ import annotations

import base64
import io
import re
import xml.etree.ElementTree as ElementTree
from dataclasses import dataclass
from html import escape
from pathlib import Path

from PIL import Image

from .errors import SpecError

_MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
         ".webp": "image/webp", ".svg": "image/svg+xml"}


@dataclass(frozen=True)
class Asset:
    key: str
    width: int
    height: int


def fit_scale(width: int, height: int, box: int) -> float:
    """Whole-number enlargement for small art (pixels stay square), shrink to fit for large images."""
    longest = max(width, height)
    return box // longest if longest <= box else box / longest


class AssetStore:
    def __init__(self, base: Path):
        self.base = base
        self.uris: dict[str, str] = {}
        self._by_uri: dict[str, Asset] = {}

    def resolve(self, path: str, where: str) -> Path:
        full = (self.base / path).resolve()
        if not full.is_file():
            raise SpecError(where, f"file not found: {path} (looked at {full})")
        return full

    def _add(self, data: bytes, mime: str, width: int, height: int) -> Asset:
        uri = f"data:{mime};base64,{base64.b64encode(data).decode('ascii')}"
        if uri not in self._by_uri:
            asset = Asset(f"a{len(self.uris) + 1}", width, height)
            self.uris[asset.key] = uri
            self._by_uri[uri] = asset
        return self._by_uri[uri]

    def load(self, path: str, where: str) -> Asset:
        full = self.resolve(path, where)
        mime = _MIME.get(full.suffix.lower())
        if mime is None:
            raise SpecError(where, f"unsupported image type '{full.suffix}': {path}")
        try:
            if full.suffix.lower() == ".svg":
                width, height = _svg_size(full)
            else:
                with Image.open(full) as image:
                    width, height = image.size
        except (OSError, ValueError, ElementTree.ParseError) as error:
            raise SpecError(where, f"cannot read image {path}: {error}") from error
        return self._add(full.read_bytes(), mime, width, height)

    def frames(self, path: str, count: int, where: str) -> list[Asset]:
        """Cut a horizontal sprite strip into `count` equal frames."""
        full = self.resolve(path, where)
        try:
            with Image.open(full) as image:
                strip = image.convert("RGBA")
        except OSError as error:
            raise SpecError(where, f"cannot read image {path}: {error}") from error
        if count < 1 or strip.width % count:
            raise SpecError(where, f"{path} is {strip.width}px wide, which does not divide into {count} frames")
        width = strip.width // count
        out = []
        for i in range(count):
            buffer = io.BytesIO()
            strip.crop((i * width, 0, (i + 1) * width, strip.height)).save(buffer, "PNG")
            out.append(self._add(buffer.getvalue(), "image/png", width, strip.height))
        return out


def img(asset: Asset, scale: float, alt: str = "", cls: str = "", attrs: str = "") -> str:
    """An <img> at `scale` times its own size. Enlarged and shrunk art is never smoothed (CSS .px)."""
    width, height = max(1, round(asset.width * scale)), max(1, round(asset.height * scale))
    return (f'<img class="px {cls}" data-a="{asset.key}" data-w="{asset.width}" data-h="{asset.height}" '
            f'data-scale="{scale:.4f}" width="{width}" height="{height}" alt="{escape(alt, quote=True)}" {attrs}>')


def _svg_size(path: Path) -> tuple[int, int]:
    root = ElementTree.fromstring(path.read_bytes())
    box = (root.get("viewBox") or "").replace(",", " ").split()
    if len(box) == 4:
        return max(1, round(float(box[2]))), max(1, round(float(box[3])))
    sizes = [re.match(r"[\d.]+", root.get(name) or "") for name in ("width", "height")]
    if all(sizes):
        return max(1, round(float(sizes[0][0]))), max(1, round(float(sizes[1][0])))
    raise ValueError("the SVG has no viewBox or width and height")
