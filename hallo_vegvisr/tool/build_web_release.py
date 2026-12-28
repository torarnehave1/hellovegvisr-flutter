"""Pipe the current Cloudflare Worker version detail JSON into this production build.
Promote only if the staged Worker number matches the printed release.
"""
import json
from pathlib import Path
import subprocess
import sys

version = json.load(sys.stdin)
number = version.get("result", version)["number"]
if type(number) is not int or number < 1:
    sys.exit("Invalid Cloudflare version")
app = Path(__file__).resolve().parent.parent
stamp = next(line.split()[1] for line in (app / "pubspec.yaml").read_text().splitlines()
             if line.startswith("version:"))
print(f"Building {stamp}, web release {number + 1}", flush=True)
subprocess.run(["flutter", "--no-version-check", "build", "web", "--no-pub",
                "--wasm", "--no-web-resources-cdn",
                f"--dart-define=HALLO_WEB_RELEASE={number + 1}",
                f"--dart-define=HALLO_APP_VERSION={stamp}"], cwd=app, check=True)
info = json.loads((app / "build/web/version.json").read_text())
if stamp != info["version"] + "+" + info["build_number"]:
    sys.exit("Version mismatch")

# App versions can span many web deployments. Compare the exact release
# compiled into Dart with the release served by this hostname.
info["web_release"] = number + 1
(app / "build/web/version.json").write_text(json.dumps(info) + "\n")
