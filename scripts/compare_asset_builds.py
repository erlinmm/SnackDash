#!/usr/bin/env python3
"""Compare two compiled offline asset payloads without comparing path provenance."""
import argparse
import json
from pathlib import Path

def extract(path):
    text = Path(path).read_text(encoding="utf-8")
    mark = "window.SnackDashAssetPack="
    runtime = "window.SnackDashRuntime="
    decoder = json.JSONDecoder()
    return (decoder.raw_decode(text[text.index(mark)+len(mark):])[0],
            decoder.raw_decode(text[text.index(runtime)+len(runtime):])[0])

def compare(before, after):
    (a, ar), (b, br) = extract(before), extract(after)
    if ar != br:
        raise ValueError("Runtime settings changed")
    for key in ("images", "sprites", "sounds"):
        if a[key] != b[key]:
            raise ValueError("Compiled payload changed: " + key)
    am, bm = a["manifest"].copy(), b["manifest"].copy()
    sources_a, sources_b = am.pop("sourceFiles"), bm.pop("sourceFiles")
    am.pop("runnerAnimationModule", None)
    bm.pop("runnerAnimationModule", None)
    if am != bm:
        fields = sorted(k for k in set(am) | set(bm) if am.get(k) != bm.get(k))
        raise ValueError("Runtime manifest changed: " + ", ".join(fields))
    if {k:v["sha256"] for k,v in sources_a.items()} != {k:v["sha256"] for k,v in sources_b.items()}:
        raise ValueError("Resource source hashes changed")
    return {"resource_count": len(a["sprites"]), "clip_count": len(am["clips"]),
            "frame_count": sum(len(c["frames"]) for c in am["clips"].values()),
            "athlete_count": len(am["actors"]["runners"]), "image_pages": len(a["images"]),
            "sound_count": len(a["sounds"]), "source_hashes_equal": True,
            "compiled_payload_equal": True, "runtime_manifest_equal": True,
            "runtime_settings_equal": True, "before_bytes": Path(before).stat().st_size,
            "after_bytes": Path(after).stat().st_size,
            "source_paths_changed": sum(sources_a[k]["path"] != sources_b[k]["path"] for k in sources_a)}

if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("before"); p.add_argument("after"); p.add_argument("--report", type=Path)
    args = p.parse_args()
    report = json.dumps(compare(args.before, args.after), indent=2)
    print(report)
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(report + "\n")
