#!/usr/bin/env python3
"""Generate flatpak npm sources for the uhk-agent monorepo.

flatpak-node-generator skips packages marked "dev": true and raises on
"link": true workspace entries, which silently truncates its output for this
repository (every workspace package installs its dependencies as devDeps).

So for each lockfile we generate from a sanitized copy: "dev" flags removed and
link entries dropped. The lockfiles in the repository are never modified, and
the generated sources are what the Flatpak build consumes.
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(sys.argv[1]).resolve()
OUT = Path(sys.argv[2]).resolve()

lockfiles = [ROOT / "package-lock.json"] + sorted(ROOT.glob("packages/*/package-lock.json"))

merged: dict[str, dict] = {}
for lockfile in lockfiles:
    if not lockfile.exists():
        continue
    data = json.loads(lockfile.read_text())
    for name, entry in list(data.get("packages", {}).items()):
        entry.pop("dev", None)
        if not name or entry.get("link") or "resolved" not in entry:
            del data["packages"][name]
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as handle:
        json.dump(data, handle)
        sanitized = handle.name

    out = Path(tempfile.mkdtemp()) / "sources.json"
    result = subprocess.run(
        ["flatpak-node-generator", "npm", sanitized, "-o", str(out)],
        capture_output=True, text=True,
    )
    if result.returncode != 0:
        print(f"FAILED {lockfile}: {result.stderr[-400:]}", file=sys.stderr)
        sys.exit(1)

    sources = json.loads(out.read_text())
    for source in sources:
        dest = source.get("dest")
        if dest:
            # Inline cacache index entries share a directory and differ only by
            # dest-filename, so the filename has to be part of the key.
            merged[(dest, source.get("dest-filename"))] = source
    print(f"{lockfile.relative_to(ROOT)}: {len(sources)} sources")

OUT.write_text(json.dumps(list(merged.values()), indent=2) + "\n")
print(f"merged: {len(merged)} unique sources -> {OUT}")
