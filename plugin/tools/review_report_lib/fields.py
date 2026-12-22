# Responsibility: read values out of the spec with type checks and clear errors. Knows nothing about sections.
from __future__ import annotations

from .errors import SpecError

_NAMES = {str: "a string", list: "a list", dict: "an object", bool: "true or false", (int, float): "a number", int: "a whole number"}


def check_keys(obj, allowed: set[str], where: str) -> None:
    if not isinstance(obj, dict):
        raise SpecError(where, "must be an object")
    unknown = sorted(set(obj) - allowed)
    if unknown:
        raise SpecError(where, f"unknown key(s) {', '.join(unknown)}; allowed: {', '.join(sorted(allowed))}")


def get(obj: dict, key: str, kind, where: str, default=None, required: bool = False):
    value = obj.get(key)
    if value is None:
        if required:
            raise SpecError(where, f"missing '{key}'")
        return default
    if not isinstance(value, kind) or (isinstance(value, bool) and kind is not bool):
        raise SpecError(f"{where}.{key}", f"must be {_NAMES.get(kind, kind)}")
    return value


def items(obj: dict, key: str, where: str, minimum: int = 1, maximum: int | None = None) -> list[tuple[str, object]]:
    """A required list, as (location, value) pairs."""
    values = get(obj, key, list, where, required=True)
    if len(values) < minimum or (maximum is not None and len(values) > maximum):
        wanted = f"{minimum} to {maximum}" if maximum is not None else f"at least {minimum}"
        raise SpecError(f"{where}.{key}", f"needs {wanted} entries, has {len(values)}")
    return [(f"{where}.{key}[{i}]", value) for i, value in enumerate(values)]


def one_of(obj: dict, key: str, choices: tuple[str, ...], where: str, default: str | None = None) -> str:
    value = get(obj, key, str, where, default=default, required=default is None)
    if value not in choices:
        raise SpecError(f"{where}.{key}", f"'{value}' is not one of {', '.join(choices)}")
    return value
