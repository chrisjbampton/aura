# Responsibility: place a directed graph in layers (top-down or left-right) and route its edges. Pure geometry.
from __future__ import annotations

from dataclasses import dataclass

_LAYER_GAP = 62
_NODE_GAP = 26
_MARGIN = 14


@dataclass(frozen=True)
class Route:
    path: str
    middle: tuple[float, float]


@dataclass(frozen=True)
class Graph:
    width: float
    height: float
    centres: dict
    routes: list


def _back_edges(nodes: list, edges: list) -> set[int]:
    """Edges that close a cycle; they are turned round for layering."""
    out_of: dict = {n: [] for n in nodes}
    for i, (a, b) in enumerate(edges):
        out_of[a].append((i, b))
    state: dict = {}
    back: set[int] = set()
    for root in nodes:
        if root in state:
            continue
        state[root] = 1
        stack = [(root, iter(out_of[root]))]
        while stack:
            node, rest = stack[-1]
            step = next(rest, None)
            if step is None:
                state[node] = 2
                stack.pop()
            elif state.get(step[1]) == 1:
                back.add(step[0])
            elif step[1] not in state:
                state[step[1]] = 1
                stack.append((step[1], iter(out_of[step[1]])))
    return back


def layout(sizes: dict, edges: list, direction: str) -> Graph:
    nodes = list(sizes)
    back = _back_edges(nodes, edges)
    forward = [(b, a) if i in back else (a, b) for i, (a, b) in enumerate(edges)]
    layer = {n: 0 for n in nodes}
    for _ in nodes:
        for a, b in forward:
            if a != b:
                layer[b] = max(layer[b], layer[a] + 1)
    # "along" is the axis layers advance on, "across" the axis nodes of one layer share.
    down = direction == "down"
    along = {n: (s[1] if down else s[0]) for n, s in sizes.items()}
    across = {n: (s[0] if down else s[1]) for n, s in sizes.items()}
    # Edges spanning several layers get a point in each, so they route between boxes.
    chains, links = [], []
    for i, (a, b) in enumerate(forward):
        chain = [a]
        for depth in range(layer[a] + 1, layer[b]):
            dummy = ("dummy", i, depth)
            layer[dummy], along[dummy], across[dummy] = depth, 0, 8
            chain.append(dummy)
        chain.append(b)
        chains.append(chain)
        links += list(zip(chain, chain[1:])) if a != b else []
    ranks = [[n for n in layer if layer[n] == d] for d in range(max(layer.values()) + 1)]
    above: dict = {n: [] for n in layer}
    below: dict = {n: [] for n in layer}
    for a, b in links:
        below[a].append(b)
        above[b].append(a)
    for sweep in range(6):
        order = ranks[1:] if sweep % 2 == 0 else ranks[-2::-1]
        near = above if sweep % 2 == 0 else below
        position = {n: i for rank in ranks for i, n in enumerate(rank)}
        for rank in order:
            rank.sort(key=lambda n: sum(position[m] for m in near[n]) / len(near[n]) if near[n] else position[n])
            position.update({n: i for i, n in enumerate(rank)})
    offset: dict = {}
    for rank in ranks:
        cursor = 0.0
        for n in rank:
            offset[n] = cursor + across[n] / 2
            cursor += across[n] + _NODE_GAP
        for n in rank:
            offset[n] -= (cursor - _NODE_GAP) / 2
    for sweep in range(8):  # pull each node towards its neighbours, keeping order and spacing
        near = above if sweep % 2 == 0 else below
        for rank in ranks:
            want = [sum(offset[m] for m in near[n]) / len(near[n]) if near[n] else offset[n] for n in rank]
            low, high = list(want), list(want)
            for i in range(1, len(rank)):
                low[i] = max(low[i], low[i - 1] + (across[rank[i - 1]] + across[rank[i]]) / 2 + _NODE_GAP)
            for i in range(len(rank) - 2, -1, -1):
                high[i] = min(high[i], high[i + 1] - (across[rank[i + 1]] + across[rank[i]]) / 2 - _NODE_GAP)
            for i, n in enumerate(rank):
                offset[n] = (low[i] + high[i]) / 2
    shift = _MARGIN - min(offset[n] - across[n] / 2 for n in offset)
    depth_at, cursor = [], float(_MARGIN)
    for rank in ranks:
        thickness = max(along[n] for n in rank)
        depth_at.append(cursor + thickness / 2)
        cursor += thickness + (_LAYER_GAP if down else _LAYER_GAP + 24)
    total_along = cursor - (_LAYER_GAP if down else _LAYER_GAP + 24) + _MARGIN
    total_across = max(offset[n] + across[n] / 2 for n in offset) + shift + _MARGIN

    def point(a: float, c: float) -> tuple[float, float]:
        return (c, a) if down else (a, c)

    def text(a: float, c: float) -> str:
        return "{:.1f},{:.1f}".format(*point(a, c))

    routes = []
    for i, chain in enumerate(chains):
        a, b = chain[0], chain[-1]
        if a == b:  # a self loop: a small arc off the side of the box
            d, c = depth_at[layer[a]], offset[a] + shift + across[a] / 2
            total_across = max(total_across, c + 40)
            routes.append(Route(f"M{text(d - 8, c)}C{text(d - 30, c + 40)} {text(d + 30, c + 40)} {text(d + 8, c)}",
                                point(d, c + 30)))
            continue
        points = []
        for j, n in enumerate(chain):
            d, c = depth_at[layer[n]], offset[n] + shift
            if j > 0:
                points.append((d - along[n] / 2, c))
            if j < len(chain) - 1:
                points.append((d + along[n] / 2, c))
        if i in back:
            points.reverse()
        path = "M" + text(*points[0])
        for p, q in zip(points, points[1:]):
            mid = (p[0] + q[0]) / 2
            path += f"C{text(mid, p[1])} {text(mid, q[1])} {text(*q)}"
        p, q = points[len(points) // 2 - 1], points[len(points) // 2]
        routes.append(Route(path, point((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)))
    centres = {n: point(depth_at[layer[n]], offset[n] + shift) for n in nodes}
    width, height = point(total_along, total_across)
    return Graph(width, height, centres, routes)
