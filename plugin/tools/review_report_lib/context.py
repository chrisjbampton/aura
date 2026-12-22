# Responsibility: the state one build shares between section renderers: the asset store, unique element ids,
# the in-page targets the question panel links to, and the recommended option.
from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

from .assets import Asset, AssetStore
from .errors import SpecError
from .fields import check_keys, get

_IMAGE_KEYS = {"src", "label", "caption", "tags"}


@dataclass(frozen=True)
class Picture:
    asset: Asset
    label: str
    caption: str
    tags: tuple[str, ...]


@dataclass
class Context:
    assets: AssetStore
    recommended: str | None = None
    option_targets: dict[str, str] = field(default_factory=dict)
    section_targets: dict[str, str] = field(default_factory=dict)
    _ids: set[str] = field(default_factory=set)

    @classmethod
    def for_spec(cls, spec_path: Path) -> "Context":
        return cls(AssetStore(spec_path.resolve().parent))

    def unique_id(self, text: str) -> str:
        base = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "item"
        candidate, n = base, 2
        while candidate in self._ids:
            candidate, n = f"{base}-{n}", n + 1
        self._ids.add(candidate)
        return candidate

    def picture(self, value, where: str) -> Picture:
        """An image in the spec: a path, or an object with src and optional label, caption, tags."""
        if isinstance(value, str):
            value = {"src": value}
        check_keys(value, _IMAGE_KEYS, where)
        src = get(value, "src", str, where, required=True)
        tags = get(value, "tags", list, where, default=[])
        if not all(isinstance(tag, str) for tag in tags):
            raise SpecError(f"{where}.tags", "must be a list of strings")
        stem = Path(src).stem
        return Picture(self.assets.load(src, where), get(value, "label", str, where, default=stem),
                       get(value, "caption", str, where, default=""), tuple(tags))
