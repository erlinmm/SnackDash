#!/usr/bin/env python3
"""Verify the accepted R06 binary files and QA packaging metadata."""
import json
import hashlib
import re
from pathlib import Path
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
ART = ROOT / "assets/source/global/athletes/blue/illustrated/r06"
d = json.loads((ART / "manifest.json").read_text(encoding="utf-8"))
def check(p, expected):
    b = p.read_bytes()
    assert hashlib.sha1(f"blob {len(b)}".encode() + bytes([0]) + b).hexdigest() == expected, p
for k,prefix in (("front","F"),("left","L"),("right","R")):
    assert [f["id"] for f in d[k]] == [f"{prefix}{i:02d}" for i in range(1,9)]
    for f in d[k]:
        check(ART / f["image"], f["imageGitBlob"])
        check(ART / f["printMask"], f["printMaskGitBlob"])
        assert len(f["shirtPrint"]) == 3 and len(f["root"]) == 2
    if k != "front":
        progress = [f["laneProgress"] for f in d[k]]
        assert progress[0] == 0 and progress[-1] == 1 and progress == sorted(progress)
check(ROOT / d["scene"]["environment"], d["scene"]["environmentGitBlob"])
check(ROOT / d["scene"]["path"], d["scene"]["gitBlob"])
assert d["defaults"]["liftMode"] == 1.7 and d["defaults"]["paceMode"] == 1.5
html = (HERE/"index.html").read_text(encoding="utf-8")
assert 'value="1.7" selected' in html and 'value="1.5" selected' in html
v = json.loads(re.search(r"const DATA=(\{.*\});\nconst \$=", html).group(1))
for k in ("front","left","right"):
    for a,b in zip(d[k],v[k],strict=True):
        assert b["image"] == "../../../assets/source/global/athletes/blue/illustrated/r06/" + a["image"]
        assert b["printMask"] == "../../../assets/source/global/athletes/blue/illustrated/r06/" + a["printMask"]
        assert all(a[key] == b[key] for key in a if key not in ("image","printMask"))
print("R06: 48 verified binary assets, original scene, matching metadata and Enhanced defaults")
