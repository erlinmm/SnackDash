#!/usr/bin/env python3
"""Export an offline Blue QA HTML; verify all embedded retained art by Git blob hash."""
import base64
import hashlib
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
ART = ROOT / "assets/source/global/athletes/blue/illustrated"
TOKYO = ROOT / "assets/source/cities/tokyo/landscape"

def git_sha(data):
    return hashlib.sha1(f"blob {len(data)}".encode() + bytes([0]) + data).hexdigest()

def checked_uri(path, sha, mime):
    data = path.read_bytes()
    if git_sha(data) != sha:
        raise ValueError(f"Asset hash mismatch: {path}")
    return f"data:{mime};base64," + base64.b64encode(data).decode("ascii")

def dump(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")

def main(output):
    html = (HERE / "index.html").read_text(encoding="utf-8")
    match = re.search(r"const DATA=(\{.*\});\nconst \$=", html)
    if not match:
        raise ValueError("Missing DATA marker")
    data = json.loads(match[1])
    for sub, names in (("r06", ("front", "left", "right")), ("r09-interactions", ("catch",)), ("r11-miss", ("miss",)), ("r12-powered", ("fever", "inferno"))):
        folder = ART / sub
        source = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
        if sub == "r12-powered":
            if data["poweredCues"] != source["cues"] or data["poweredLabels"] != source["labels"] or data["fastRunMs"] != source["fastRun"]["periodMs"]:
                raise ValueError("R12 timing / labels differ from registered manifest")
        for name in names:
            by_id = {f["id"]: f for f in source[name]}
            if {f["id"] for f in data[name]} != set(by_id):
                raise ValueError(f"QA and manifest frame IDs disagree: {name}")
            for f in data[name]:
                approved = by_id[f["id"]]
                if name == "miss" and approved.get("artRevision") == "r11-right-forehead-candidate":
                    for key in ("foreheadRight", "rightHand", "faceCenter", "shirtPrint", "printScale", "artRevision"):
                        if f.get(key) != approved.get(key):
                            raise ValueError(f"R11 QA metadata mismatch: {f['id']} {key}")
                if name in ("fever", "inferno"):
                    for key in ("shirtPrint", "printScale", "hand", "registrationX", "width", "artRevision"):
                        if f.get(key) != approved.get(key):
                            raise ValueError(f"R12 QA metadata mismatch: {f['id']} {key}")
                f["image"] = checked_uri(folder / approved["image"], approved["imageGitBlob"], "image/webp")
                f["printMask"] = checked_uri(folder / approved["printMask"], approved["printMaskGitBlob"], "image/png")
    html = html[:match.start(1)] + dump(data) + html[match.end(1):]
    hashes = {
        "normal": "60588c58778072eeee7375a85c4081a885c1955d",
        "fever": "0f6e77273aab10b0094f4d09cf9d35b118602457",
        "inferno": "18bd898a509c24e03d015f6c4d65728d0969f360",
    }
    embedded = {
        "lighting": json.loads((TOKYO / "lighting.json").read_text(encoding="utf-8")),
        "backgrounds": {
            mode: checked_uri(TOKYO / mode / "environment_plate.webp", sha, "image/webp")
            for mode, sha in hashes.items()
        },
        "supply": checked_uri(ROOT / "assets/source/global/supplies/shared/retained_atlases/supplies.webp",
                              "0961ee4326e2aedd4c3571d03018029153c56cf3", "image/webp"),
    }
    for marker, source in (
        ('<script src="../../../src/landscape/city_lighting.js"></script>', ROOT / "src/landscape/city_lighting.js"),
        ('<script src="effects.js"></script>', HERE / "effects.js"),
    ):
        if html.count(marker) != 1:
            raise ValueError(f"Missing script marker: {marker}")
        js = source.read_text(encoding="utf-8")
        if "</script" in js.lower():
            raise ValueError("Unsafe script source")
        html = html.replace(marker, "<script>\n" + js + "\n</script>")
    html = html.replace("<script>'use strict';const DATA=", "<script>window.SnackDashEmbeddedQA=" + dump(embedded) + ";</script>\n<script>'use strict';const DATA=", 1)
    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(html, encoding="utf-8")
    print(f"{output} ({output.stat().st_size:,} bytes)")

if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: export_standalone.py OUTPUT.html")
    main(sys.argv[1])
