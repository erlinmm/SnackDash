#!/usr/bin/env python3
"""Build the standalone impact lab using the exact pack from a built game."""
from pathlib import Path
import argparse
ROOT = Path(__file__).resolve().parents[1]
def build(game, output):
    html = Path(game).read_text(encoding="utf-8")
    start = html.index("window.SnackDashAssetPack=")
    stop = html.index("</script>", start)
    pack = html[start:stop].strip()
    source = (ROOT / "src/landscape/vfx.js").read_text(encoding="utf-8")
    if "</script" in source.lower():
        raise ValueError("Unsafe engine source")
    page = (ROOT / "tools/vfx_qa.template.html").read_text(encoding="utf-8")
    for marker, value in (("PACK", pack), ("ENGINE", source)):
        token = "<!-- VFX:"+marker+" -->"
        if page.count(token) != 1:
            raise ValueError("Invalid lab marker: "+marker)
        page = page.replace(token, "<script>\n"+value+"\n</script>")
    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(page, encoding="utf-8")
    print(f"Built {output}: {output.stat().st_size:,} bytes")
if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game", default=ROOT/"dist/Snack_Dash.html")
    parser.add_argument("--output", default=ROOT/"dist/SnackDash_Impact_Lab.html")
    args = parser.parse_args()
    build(args.game, args.output)
