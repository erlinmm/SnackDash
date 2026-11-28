#!/usr/bin/env python3
"""Export the R06 checkpoint as a single HTML with verified exact local assets."""
import base64
import hashlib
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
ART = ROOT / "assets/source/global/athletes/blue/illustrated/r06"

def git_sha(data):
    return hashlib.sha1(f"blob {len(data)}".encode() + bytes([0]) + data).hexdigest()

def checked_uri(path, sha, mime):
    data = path.read_bytes()
    if git_sha(data) != sha:
        raise ValueError(f"Asset hash mismatch: {path}")
    return "data:" + mime + ";base64," + base64.b64encode(data).decode("ascii")

def main(output):
    data = json.loads((ART / "manifest.json").read_text(encoding="utf-8"))
    for name in ("front", "left", "right"):
        for frame in data[name]:
            frame["image"] = checked_uri(ART / frame["image"], frame["imageGitBlob"], "image/webp")
            frame["printMask"] = checked_uri(ART / frame["printMask"], frame["printMaskGitBlob"], "image/png")
    html = (HERE / "index.html").read_text(encoding="utf-8")
    m = re.search(r"const DATA=(\{.*\});\nconst \$=", html)
    if not m:
        raise ValueError("DATA marker missing")
    html = html[:m.start(1)] + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + html[m.end(1):]
    env = checked_uri(ROOT / data["scene"]["environment"], data["scene"]["environmentGitBlob"], "image/webp")
    html, count = re.subn(r"const LOCAL_ASSET='[^']*';", lambda _: "const LOCAL_ASSET='" + env + "';", html, count=1)
    if count != 1:
        raise ValueError("LOCAL_ASSET marker missing")
    Path(output).write_text(html, encoding="utf-8")
    print(output)

if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: export_standalone.py OUTPUT.html")
    main(sys.argv[1])
