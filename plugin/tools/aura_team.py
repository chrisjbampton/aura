# Responsibility: command line for a project's Aura team. Resolves the project profile (.aura/project.json) against the
# plugin's generic team (team/team.json), checks it, and lays out the outline of a goal as Aura nodes. The resolved
# structure is what the orchestrator copies onto its scope; instructions stay in files and are listed, never copied.
"""Usage:
  python aura_team.py resolve [--repo DIR]        print the resolved team as JSON (copy it onto the scope as 'profile')
  python aura_team.py check   [--repo DIR]        check the profile; exit 1 and list every problem
  python aura_team.py hash    [--repo DIR]        print the fingerprint of the profile and the team defaults: when it
                                                  differs from the scope's profile.profileHash, resolve again
  python aura_team.py outline --scope KEY --kind KIND --prefix PREFIX --title TITLE [--repo DIR] [--api URL]
                              [--parent KEY] [--dry-run]
                                                  create the goal's epic and one node per step, joined by blocked-by

--repo defaults to the git root of the current folder. The profile format is in team/profile.md.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

PLUGIN = Path(__file__).resolve().parent.parent
TEAM = PLUGIN / "team"
PROFILE = Path(".aura") / "project.json"

PROFILE_KEYS = {"$schema", "$comment", "name", "person", "docs", "process", "instructions", "reviews", "worktrees",
                "branches", "commands", "locks", "limits", "roles", "steps", "outlines"}
ROLE_KEYS = {"agent", "model", "method", "additions", "description", "queue"}
STEP_KEYS = {"id", "title", "role", "model", "gate", "type", "after", "container", "instructions", "brief",
             "replaceInstructions"}
OUTLINE_KEYS = {"title", "base", "steps", "insert", "remove", "patch"}
GATES = {"person", "tests"}


class ProfileError(Exception):
    """Every problem found in a profile, reported together."""

    def __init__(self, problems: list[str]):
        super().__init__("\n".join(problems))
        self.problems = problems


# ---------------------------------------------------------------------------------------------------------------- load

def find_repo(start: Path) -> Path:
    try:
        out = subprocess.run(["git", "-C", str(start), "rev-parse", "--show-toplevel"], capture_output=True, text=True,
                             check=True).stdout.strip()
        return Path(out)
    except (subprocess.CalledProcessError, FileNotFoundError):
        return start


def git_commit(repo: Path) -> tuple[str | None, bool]:
    """The repo's HEAD commit, and whether the working tree has uncommitted changes under .aura or .claude/agents."""
    try:
        head = subprocess.run(["git", "-C", str(repo), "rev-parse", "HEAD"], capture_output=True, text=True,
                              check=True).stdout.strip()
        dirty = subprocess.run(["git", "-C", str(repo), "status", "--porcelain", "--", ".aura", ".claude/agents"],
                               capture_output=True, text=True, check=True).stdout.strip() != ""
        return head, dirty
    except (subprocess.CalledProcessError, FileNotFoundError):
        return None, False


def plugin_version() -> str | None:
    manifest = PLUGIN / ".claude-plugin" / "plugin.json"
    try:
        return json.loads(manifest.read_text(encoding="utf-8")).get("version")
    except (OSError, ValueError):
        return None


def load_json(path: Path) -> dict:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except OSError as error:
        raise ProfileError([f"{path}: cannot read ({error.strerror})"])
    except ValueError as error:
        raise ProfileError([f"{path}: not valid JSON ({error})"])
    if not isinstance(data, dict):
        raise ProfileError([f"{path}: must be a JSON object"])
    return data


# ------------------------------------------------------------------------------------------------------------- resolve

class Resolver:
    """Merges a profile over the team defaults. Collects problems instead of stopping at the first."""

    def __init__(self, repo: Path, team: dict, profile: dict):
        self.repo, self.team, self.profile = repo, team, profile
        self.problems: list[str] = []

    # paths ------------------------------------------------------------------------------------------------------------
    def plugin_file(self, rel: str, what: str) -> dict:
        path = (TEAM / rel).resolve()
        if not path.is_file():
            self.problems.append(f"plugin file missing for {what}: {path}")
        return {"path": path.as_posix(), "from": "plugin", "what": what}

    def project_path(self, value: str) -> Path:
        path = Path(value)
        return path if path.is_absolute() else (self.repo / path)

    def project_file(self, rel: str, what: str) -> dict:
        path = self.project_path(rel).resolve()
        if not path.is_file():
            self.problems.append(f"{what}: file not found: {rel}")
        return {"path": path.as_posix(), "from": "project", "what": what}

    def project_files(self, value, what: str) -> list[dict]:
        if value is None:
            return []
        values = [value] if isinstance(value, str) else value
        if not isinstance(values, list) or not all(isinstance(v, str) for v in values):
            self.problems.append(f"{what}: must be a path or a list of paths")
            return []
        return [self.project_file(v, what) for v in values]

    def agent_exists(self, agent: str) -> bool:
        if agent.startswith("aura:"):
            return (PLUGIN / "agents" / f"{agent[5:]}.md").is_file()
        return any((base / f"{agent}.md").is_file()
                   for base in (self.repo / ".claude" / "agents", Path.home() / ".claude" / "agents"))

    # roles ------------------------------------------------------------------------------------------------------------
    def project_instructions(self) -> list[dict]:
        """The project's files every role reads, after its method."""
        files = []
        if isinstance(self.profile.get("process"), str):
            files.append(self.project_file(self.profile["process"], "project process"))
        files += self.project_files(self.profile.get("instructions"), "project instructions (every role)")
        return files

    def roles(self) -> dict:
        defaults: dict = self.team["roles"]
        overrides = self.profile.get("roles", {})
        if not isinstance(overrides, dict):
            self.problems.append("roles: must be an object of role name to settings")
            overrides = {}
        conventions = [self.plugin_file(p, "Aura agent conventions") for p in self.team.get("instructions", [])]
        project = self.project_instructions()
        resolved = {}
        for name in list(defaults) + [n for n in overrides if n not in defaults]:
            base, over = defaults.get(name, {}), overrides.get(name, {})
            if not isinstance(over, dict):
                self.problems.append(f"roles.{name}: must be an object")
                over = {}
            for key in set(over) - ROLE_KEYS:
                self.problems.append(f"roles.{name}: unknown setting '{key}'")
            agent = over.get("agent", base.get("agent"))
            if not agent:
                self.problems.append(f"roles.{name}: a role the plugin doesn't define needs an 'agent'")
                continue
            if not self.agent_exists(agent):
                self.problems.append(f"roles.{name}: agent '{agent}' not found (plugin agents/, .claude/agents/ or "
                                     f"~/.claude/agents/)")
            method = over.get("method", base.get("method"))
            files = list(conventions)
            if isinstance(method, str):
                files.append(self.plugin_file(method, f"{name} method") if name in defaults and "method" not in over
                             else self.project_file(method, f"{name} method"))
            elif method not in (None, False):
                self.problems.append(f"roles.{name}.method: a path, or false to drop the plugin's method")
            files += project
            files += self.project_files(over.get("additions"), f"{name} additions")
            resolved[name] = {
                "agent": agent,
                "model": over.get("model", base.get("model")),
                "description": over.get("description", base.get("description")),
                "source": "project" if "agent" in over else "plugin",
                "instructions": files,
            } | ({"queue": over["queue"]} if over.get("queue") else {})
        return resolved

    # steps ------------------------------------------------------------------------------------------------------------
    def check_step(self, step: dict, where: str, roles: dict, full: bool) -> None:
        for key in set(step) - STEP_KEYS:
            self.problems.append(f"{where}: unknown step setting '{key}'")
        if full and not isinstance(step.get("id"), str):
            self.problems.append(f"{where}: a step needs an 'id'")
        if "role" in step and step["role"] not in roles:
            self.problems.append(f"{where}: role '{step['role']}' is not a role of this team")
        if "gate" in step and step["gate"] not in GATES:
            self.problems.append(f"{where}: gate must be one of {sorted(GATES)}")

    def apply_patch(self, step: dict, patch: dict, where: str) -> dict:
        merged = dict(step)
        for key, value in patch.items():
            if key in ("instructions", "brief", "replaceInstructions", "id"):
                continue
            merged[key] = value
        files = [] if patch.get("replaceInstructions") else list(step.get("instructions", []))
        files += self.project_files(patch.get("instructions"), f"{where}.instructions")
        merged["instructions"] = files
        briefs = [b for b in (step.get("brief"), patch.get("brief")) if b]
        if patch.get("replaceInstructions"):
            briefs = [patch["brief"]] if patch.get("brief") else []
        if briefs:
            merged["brief"] = "\n\n".join(briefs)
        return merged

    def new_step(self, step: dict, where: str) -> dict:
        """A step the profile defines whole: its files are the project's."""
        bare = {k: v for k, v in step.items() if k not in ("instructions", "brief", "replaceInstructions")}
        return self.apply_patch(bare | {"instructions": []}, step, where)

    def outline_steps(self, kind: str, spec: dict, roles: dict, seen: set[str]) -> list[dict] | None:
        defaults = self.team["outlines"]
        overrides = self.profile.get("outlines", {})
        where = f"outlines.{kind}"
        for key in set(spec) - OUTLINE_KEYS:
            self.problems.append(f"{where}: unknown setting '{key}'")
        if "steps" in spec:
            if "base" in spec:
                self.problems.append(f"{where}: give 'steps' or 'base', not both")
            steps = []
            for i, step in enumerate(spec["steps"]):
                self.check_step(step, f"{where}.steps[{i}]", roles, full=True)
                steps.append(self.new_step(step, f"{where}.steps[{i}]"))
        else:
            base = spec.get("base", kind)
            if base == kind and kind not in defaults:
                self.problems.append(f"{where}: no plugin outline called '{kind}': give 'steps', or 'base'")
                return None
            if base != kind and base in seen:
                self.problems.append(f"{where}: 'base' goes round in a circle")
                return None
            if base == kind:
                steps = [dict(s) | {"instructions": [self.plugin_file(p, f"step {s['id']}") for p in s.get("instructions", [])]}
                         for s in defaults[kind]["steps"]]
            else:
                parent = overrides.get(base) if base in overrides else defaults.get(base)
                if parent is None:
                    self.problems.append(f"{where}.base: no outline called '{base}'")
                    return None
                steps = self.outline_steps(base, parent if base in overrides else {}, roles, seen | {kind})
                if steps is None:
                    return None
        ids = [s["id"] for s in steps]
        for gone in spec.get("remove", []):
            if gone not in ids:
                self.problems.append(f"{where}.remove: no step '{gone}'")
        steps = [s for s in steps if s["id"] not in spec.get("remove", [])]
        for i, ins in enumerate(spec.get("insert", [])):
            iw = f"{where}.insert[{i}]"
            step = ins.get("step") if isinstance(ins, dict) else None
            anchor = ins.get("after") or ins.get("before") if isinstance(ins, dict) else None
            if not isinstance(step, dict) or not anchor:
                self.problems.append(f"{iw}: give 'step' and 'after' or 'before'")
                continue
            self.check_step(step, iw, roles, full=True)
            ids = [s["id"] for s in steps]
            if anchor not in ids:
                self.problems.append(f"{iw}: no step '{anchor}' to insert next to")
                continue
            at = ids.index(anchor) + (1 if "after" in ins else 0)
            steps.insert(at, self.new_step(step, iw))
        for sid, patch in spec.get("patch", {}).items():
            self.check_step(patch, f"{where}.patch.{sid}", roles, full=False)
            match = [i for i, s in enumerate(steps) if s["id"] == sid]
            if not match:
                self.problems.append(f"{where}.patch: no step '{sid}'")
                continue
            steps[match[0]] = self.apply_patch(steps[match[0]], patch, f"{where}.patch.{sid}")
        return steps

    def outlines(self, roles: dict) -> dict:
        defaults = self.team["outlines"]
        overrides = self.profile.get("outlines", {})
        global_patches = self.profile.get("steps", {})
        if not isinstance(overrides, dict) or not isinstance(global_patches, dict):
            self.problems.append("outlines and steps: must be objects")
            return {}
        resolved = {}
        for kind in list(defaults) + [k for k in overrides if k not in defaults]:
            spec = overrides.get(kind, {})
            steps = self.outline_steps(kind, spec, roles, {kind})
            if steps is None:
                continue
            for sid, patch in global_patches.items():
                self.check_step(patch, f"steps.{sid}", roles, full=False)
                steps = [self.apply_patch(s, patch, f"steps.{sid}") if s["id"] == sid else s for s in steps]
            ids = [s["id"] for s in steps]
            if len(set(ids)) != len(ids):
                self.problems.append(f"outlines.{kind}: step ids repeat: {ids}")
            for s in steps:
                for dep in s.get("after", []):
                    if dep not in ids:
                        self.problems.append(f"outlines.{kind}.{s['id']}: 'after' names no step '{dep}'")
            title = spec.get("title") or defaults.get(kind, {}).get("title") or kind
            resolved[kind] = {"title": title, "steps": steps}
        for sid in global_patches:
            if not any(sid == s["id"] for o in resolved.values() for s in o["steps"]):
                self.problems.append(f"steps.{sid}: no outline has a step '{sid}'")
        return resolved

    # all --------------------------------------------------------------------------------------------------------------
    def resolve(self) -> dict:
        p = self.profile
        for key in set(p) - PROFILE_KEYS:
            self.problems.append(f"unknown profile setting '{key}'")
        if not isinstance(p.get("name"), str):
            self.problems.append("name: the project's name is required")
        roles = self.roles()
        outlines = self.outlines(roles)
        commit, dirty = git_commit(self.repo)
        reviews = dict(p.get("reviews", {}))
        for key in ("dir", "shots"):
            if key in reviews:
                reviews[key] = self.project_path(reviews[key]).as_posix()
        report = PLUGIN / "tools" / "review_report.py"
        resolved = {
            "project": p.get("name"),
            "person": p.get("person", "the person"),
            "repo": self.repo.as_posix(),
            "profilePath": (self.repo / PROFILE).as_posix(),
            "profileHash": fingerprint(self.repo),
            "commit": commit,
            "uncommittedChanges": dirty or None,
            "plugin": {"version": plugin_version(), "root": PLUGIN.as_posix()},
            "resolvedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "process": [self.plugin_file("process.md", "generic process")["path"]]
                       + ([self.project_path(p["process"]).as_posix()] if isinstance(p.get("process"), str) else []),
            "docs": self.project_path(p["docs"]).as_posix() if isinstance(p.get("docs"), str) else None,
            "reviews": reviews or None,
            "worktrees": self.project_path(p["worktrees"]).as_posix() if isinstance(p.get("worktrees"), str) else None,
            "branches": p.get("branches"),
            "commands": p.get("commands"),
            "locks": p.get("locks"),
            "limits": p.get("limits"),
            "tools": {"reviewReport": f'python "{report.as_posix()}" --profile "{(self.repo / PROFILE).as_posix()}"'},
            "roles": roles,
            "outlines": outlines,
        }
        if self.problems:
            raise ProfileError(self.problems)
        return {k: v for k, v in resolved.items() if v is not None}


def fingerprint(repo: Path) -> str:
    """A hash of everything the resolved structure is made from: the profile and the plugin's team defaults. The
    instruction files are not included: agents read them live, at their current version."""
    digest = hashlib.sha256()
    for path in (repo / PROFILE, TEAM / "team.json"):
        digest.update(path.as_posix().encode())
        digest.update(path.read_bytes() if path.exists() else b"(none)")
    return digest.hexdigest()[:16]


def resolve(repo: Path) -> dict:
    team = load_json(TEAM / "team.json")
    path = repo / PROFILE
    profile = load_json(path) if path.exists() else {"name": repo.name}
    return Resolver(repo, team, profile).resolve()


# ------------------------------------------------------------------------------------------------------------- outline

class Api:
    def __init__(self, base: str, dry: bool):
        self.base, self.dry = base.rstrip("/"), dry

    def send(self, method: str, path: str, body: dict | None = None) -> dict:
        if self.dry:
            print(f"{method} {path} {json.dumps(body) if body else ''}")
            return {"key": body.get("key") if body else None}
        data = json.dumps(body).encode() if body is not None else None
        request = urllib.request.Request(self.base + path, data=data, method=method,
                                         headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(request) as response:
                return json.loads(response.read() or b"{}")
        except urllib.error.HTTPError as error:
            raise SystemExit(f"{method} {path}: {error.code} {error.read().decode(errors='replace')}")
        except urllib.error.URLError as error:
            raise SystemExit(f"Aura is not reachable at {self.base}: {error.reason}")


def lay_out(team: dict, kind: str, scope: str, parent: str | None, prefix: str, title: str, api: Api) -> list[str]:
    """Create the goal's epic under the scope, then one node per step in the order they run, each blocked by the step
    before it (or by its 'after' steps). Returns the keys created."""
    outline = team["outlines"].get(kind)
    if outline is None:
        raise SystemExit(f"no outline '{kind}'; this team has: {', '.join(team['outlines'])}")
    epic = f"{prefix}"
    api.send("POST", "/api/nodes", {"type": "epic", "title": title, "key": epic, "status": "Pending",
                                    "parentKey": parent or scope,
                                    "properties": {"outline": kind, "scope": scope}})
    keys, previous = [epic], None
    by_id: dict[str, str] = {}
    for step in outline["steps"]:
        key = f"{prefix}-{step['id']}"
        tags = ["gate"] if step.get("gate") else []
        if step.get("gate") == "person":
            tags.append("user")
        props = {"step": step["id"], "outline": kind}
        if step.get("role"):
            props["role"] = step["role"]
        if step.get("gate"):
            props["gateKind"] = step["gate"]
        if step.get("container"):
            props["container"] = True
        name = step.get("title", step["id"])
        api.send("POST", "/api/nodes", {"type": step.get("type", "task"), "title": f"{name}: {title}", "key": key,
                                        "status": "Pending", "parentKey": epic, "tags": ",".join(tags) or None,
                                        "properties": props})
        deps = [by_id[d] for d in step["after"]] if step.get("after") else [previous] if previous else []
        for target in deps:
            api.send("POST", f"/api/nodes/{key}/edges", {"type": "blocked-by", "target": target})
        by_id[step["id"]] = key
        previous = key
        keys.append(key)
    return keys


# ----------------------------------------------------------------------------------------------------------------- cli

def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Resolve, check and lay out a project's Aura team.")
    sub = parser.add_subparsers(dest="command", required=True)
    for name in ("resolve", "check", "hash"):
        s = sub.add_parser(name)
        s.add_argument("--repo", type=Path)
    o = sub.add_parser("outline")
    o.add_argument("--repo", type=Path)
    o.add_argument("--scope", required=True, help="the agentic-workstream the goal belongs to")
    o.add_argument("--parent", help="put the goal's epic here instead of directly under the scope")
    o.add_argument("--kind", required=True, help="the outline: design-goal, system-feature, content-feature, ...")
    o.add_argument("--prefix", required=True, help="key of the goal's epic; step keys are <prefix>-<step id>")
    o.add_argument("--title", required=True)
    o.add_argument("--api", default="http://localhost:5100")
    o.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)
    repo = (args.repo or find_repo(Path.cwd())).resolve()
    if args.command == "hash":
        print(fingerprint(repo))
        return 0
    try:
        team = resolve(repo)
    except ProfileError as error:
        print(f"{repo / PROFILE}: {len(error.problems)} problem(s)", file=sys.stderr)
        for problem in error.problems:
            print(f"  - {problem}", file=sys.stderr)
        return 1
    if args.command == "resolve":
        print(json.dumps(team, indent=2))
    elif args.command == "check":
        roles = ", ".join(f"{n} ({r['agent']})" for n, r in team["roles"].items())
        print(f"ok: {team['project']}: roles {roles}; outlines {', '.join(team['outlines'])}")
    else:
        keys = lay_out(team, args.kind, args.scope, args.parent, args.prefix, args.title, Api(args.api, args.dry_run))
        print("created" if not args.dry_run else "would create", " ".join(keys))
    return 0


if __name__ == "__main__":
    sys.exit(main())
