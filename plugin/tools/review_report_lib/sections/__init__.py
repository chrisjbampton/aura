# Responsibility: the registry of section types. A new type is a module with KEYS and render(), listed here.
from . import chart, compare, diagram, gallery, grid, notes, options, table

RENDERERS = {
    "options": options, "compare": compare, "gallery": gallery, "grid": grid,
    "chart": chart, "diagram": diagram, "table": table, "notes": notes,
}
