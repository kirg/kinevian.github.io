#!/usr/bin/env python3
"""Stamp Pi by Heart with a build number and time (shown in Settings), and give the service worker a new cache name.

  python3 docs/pi/stamp_version.py        # run before every commit that changes pi/

build number = number of commits on the branch + 1 (the commit you are about to make).
"""
import re
import subprocess
from datetime import datetime, timezone
from pathlib import Path

root = Path(__file__).resolve().parents[2]
app = root / "pi"
n = int(subprocess.run(["git", "rev-list", "--count", "HEAD"], cwd=root, capture_output=True, text=True, check=True).stdout.strip()) + 1
now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
(app / "js" / "version.js").write_text(
    "/* written by docs/pi/stamp_version.py: build number and time of this version of the app */\n"
    f"window.PI_VERSION = {{ build: {n}, builtAt: \"{now}\" }};\n", encoding="utf-8")
sw = app / "sw.js"
s = sw.read_text(encoding="utf-8")
s = re.sub(r"const CACHE = '[^']*';", f"const CACHE = 'pi-b{n}';", s, count=1)
sw.write_text(s, encoding="utf-8")
print(f"stamped build {n} at {now}")
