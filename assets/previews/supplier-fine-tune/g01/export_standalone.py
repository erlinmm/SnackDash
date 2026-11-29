#!/usr/bin/env python3
"""Reassemble the exact G01 R02 standalone review from the lossless original screenshots."""
from pathlib import Path
import base64
import hashlib
import re
import sys

ROOT = Path(__file__).resolve().parent
EXPECTED = "457a9a980c175c16dbe3f8d77de4d8f852e6144c07b912c98560483cdb2b59b1"

def main():
    output = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "SnackDash_G01_R02_Actual_Scene_Review_standalone.html"
    source = (ROOT / "actual_scene_review_r02.html").read_text(encoding="utf-8")
    def embed(match):
        relative = match.group(1)
        image = (ROOT / relative).read_bytes()
        return '"data:image/webp;base64,' + base64.b64encode(image).decode("ascii") + '"'
    restored, count = re.subn(r'"(screenshots/(?:female|male)_(?:normal|fever|inferno)_(?:baseline|candidate)\.webp)"', embed, source)
    if count != 12:
        raise ValueError(f"Expected 12 screenshot references, found {count}")
    data = restored.encode("utf-8")
    digest = hashlib.sha256(data).hexdigest()
    if digest != EXPECTED:
        raise ValueError(f"Standalone checksum mismatch: {digest}")
    output.write_bytes(data)
    print(f"Verified exact original review: {output} ({len(data):,} bytes)")

if __name__ == "__main__":
    main()
