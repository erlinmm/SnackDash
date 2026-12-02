#!/usr/bin/env python3
"""Fail closed if the standard main2 artifact is not the current landscape pack."""
import argparse
import base64
import io
import hashlib
import json
from pathlib import Path
import zipfile
from PIL import Image
import scene_assets

from build import DEFAULT_CITY, ROOT
from scene_assets import load_pack, runtime_settings
from offline_payload import read_embedded_pack

MARKER = '<meta name="snackdash-renderer" content="landscape-v2">'
PACK_START = '\nwindow.SnackDashAssetPack='
RUNTIME_START = '\nwindow.SnackDashRuntime='


def verify_asset_payload(pack, source):
    """Check all compiled sprites against their original RGBA crops.

    This is intentionally independent of atlas placement. The renderer's
    sprite contract must still reconstruct the same trimmed source pixels.
    """
    required = scene_assets.validate(source)
    if set(pack["sprites"]) != required or set(pack["manifest"]["sourceFiles"]) != required:
        raise ValueError("Compiled resource set differs from required resources")

    pages, page_hashes, image_bytes = {}, {}, {}
    for key, uri in pack["images"].items():
        header, payload = uri.split(",", 1)
        if not header.startswith("data:image/") or not header.endswith(";base64"):
            raise ValueError("Invalid embedded image URI: " + key)
        mime = header[5:-7]
        raw = base64.b64decode(payload, validate=True)
        with Image.open(io.BytesIO(raw)) as im:
            if Image.MIME.get(im.format) != mime:
                raise ValueError("Image MIME mismatch: " + key)
            pages[key] = im.convert("RGBA")
        image_bytes[mime] = image_bytes.get(mime, 0) + len(raw)
        page_hashes[key] = hashlib.sha256(raw).hexdigest()
        if key.startswith("source/") and key != "source/" + page_hashes[key]:
            raise ValueError("Direct atlas identity mismatch: " + key)
        if key.startswith("atlas/") and mime != "image/webp":
            raise ValueError("Generated atlas is not lossless WebP: " + key)

    source_cache = {}
    direct_count = repacked_webp = 0
    for key in sorted(required):
        spec = source["resources"][key]
        image, original, trim, digest = scene_assets.read_image(spec, source_cache)
        sprite = pack["sprites"][key]
        page = sprite["page"]
        provenance = pack["manifest"]["sourceFiles"][key]
        expected_provenance = {"path": spec["path"], "sha256": digest}
        if spec.get("palette"):
            # Reconstruct the declared color variant before comparing pixels.
            # Its original file hash and palette identity must both match.
            from illustrated_athletes import recolor_kit
            image = recolor_kit(image, spec["palette"])
            expected_provenance["palette"] = spec["palette"]["id"]
        if provenance != expected_provenance:
            raise ValueError("Source provenance mismatch: " + key)
        if spec.get("standalone"):
            if page != "single/" + key:
                raise ValueError("Standalone image identity changed: " + key)
            bounds = (0, 0, *image.size)
        else:
            bounds = image.getchannel("A").getbbox() or (0, 0, 1, 1)
        left, top, right, bottom = bounds
        expected_offset = [trim[0]+left, trim[1]+top]
        if sprite["sourceSize"] != original or sprite["trimOffset"] != expected_offset:
            raise ValueError("Sprite geometry changed: " + key)
        x, y, w, h = sprite["rect"]
        sheet = pages[page]
        if (not all(type(z) is int for z in (x, y, w, h)) or min(x, y) < 0
                or (w, h) != (right-left, bottom-top)
                or x+w > sheet.width or y+h > sheet.height):
            raise ValueError("Compiled sprite rectangle is invalid: " + key)
        expected = image.crop(bounds)
        actual = sheet.crop((x, y, x+w, y+h))
        if actual.tobytes() != expected.tobytes():
            raise ValueError("Compiled sprite pixels differ from source: " + key)
        if page.startswith("source/"):
            if spec.get("palette"):
                raise ValueError("Recolored sprite cannot use an unmodified direct atlas: " + key)
            direct_count += 1
            sx, sy = spec["rect"][:2]
            if page_hashes[page] != digest or (x, y) != (sx+left, sy+top):
                raise ValueError("Direct atlas bytes or crop changed: " + key)
        elif spec.get("preserveBytes"):
            if page_hashes[page] != digest:
                raise ValueError("Preserved standalone bytes changed: " + key)
        elif Path(spec["path"]).suffix.lower() == ".webp" and "rect" in spec:
            repacked_webp += 1

    if set(pack["sounds"]) != set(source["sounds"]):
        raise ValueError("Compiled sound set changed")
    audio_bytes = 0
    for key, path in source["sounds"].items():
        raw = base64.b64decode(pack["sounds"][key].split(",", 1)[1], validate=True)
        if raw != scene_assets.local(path).read_bytes():
            raise ValueError("Compiled audio changed: " + key)
        audio_bytes += len(raw)

    source_paths = {source["resources"][key]["path"] for key in required}
    source_paths.update(source["sounds"].values())
    decoded_bytes = sum(im.width*im.height*4 for im in pages.values())
    return {
        "sprites": len(required),
        "source_files": len(source_paths),
        "source_bytes": sum(scene_assets.local(p).stat().st_size for p in source_paths),
        "pages": len(pages),
        "preserved_atlas_pages": sum(k.startswith("source/") for k in pages),
        "preserved_atlas_sprites": direct_count,
        "repacked_webp_sprites": repacked_webp,
        "generated_atlas_pages": sum(k.startswith("atlas/") for k in pages),
        "embedded_image_bytes_by_mime": image_bytes,
        "embedded_audio_bytes": audio_bytes,
        "decoded_rgba_bytes": decoded_bytes,
        "pixel_equivalence": True,
        "audio_equivalence": True,
    }


def verify(directory, city=DEFAULT_CITY):
    html = directory / 'Snack_Dash.html'
    archive = directory / 'Snack_Dash_HTML.zip'
    raw = html.read_bytes()
    text = raw.decode('utf-8')
    if MARKER not in text or PACK_START not in text or RUNTIME_START not in text:
        raise ValueError('Primary HTML is not an asset-driven Landscape V2 build')
    if '<!-- BUILD:' in text or 'id="landscapeHud"' not in text:
        raise ValueError('Incomplete landscape template')
    for module in ('SnackDashCreateRenderer', 'SnackDashCreatePresentation',
                   'SnackDashCreateHUD', 'SnackDashCreateAudio', 'SnackDashAnimation'):
        if module not in text:
            raise ValueError('Primary build lacks ' + module)
    pack, runtime = read_embedded_pack(text)
    manifest = pack['manifest']
    source = load_pack(city)
    for field in ('id', 'schemaVersion', 'raceCityId', 'sourceCommit', 'artRevision', 'reviewStatus'):
        if manifest[field] != source[field]:
            raise ValueError('Primary HTML does not match the current pack: ' + field)
    for field in ('scene', 'actors', 'clips', 'world', 'hud', 'transitions', 'fx', 'supplies'):
        if manifest[field] != source[field]:
            raise ValueError('Compiled pack differs from its source: ' + field)
    if not pack['images'] or not pack['sprites']:
        raise ValueError('Missing embedded image pages or sprites')
    if not all(sprite['page'] in pack['images'] for sprite in pack['sprites'].values()):
        raise ValueError('Unresolved embedded atlas page')
    if runtime != runtime_settings(source):
        raise ValueError('Runtime settings differ from the current pack')
    with zipfile.ZipFile(archive) as z:
        if z.namelist() != ['Snack_Dash.html']:
            raise ValueError('Expected a single standalone HTML in the standard ZIP')
        if hashlib.sha256(z.read('Snack_Dash.html')).digest() != hashlib.sha256(raw).digest():
            raise ValueError('ZIP does not contain the exact tested HTML')
    print('Verified primary landscape artifact:',
          manifest['id'], manifest['artRevision'],
          f'{len(pack["sprites"]):,} sprites / {len(pack["images"]):,} pages',
          f'{len(raw):,} bytes; ZIP matches', flush=True)
    return pack


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--directory', type=Path, default=ROOT / 'dist')
    parser.add_argument('--city', default=DEFAULT_CITY)
    parser.add_argument('--max-html-bytes', type=int)
    parser.add_argument('--max-decoded-rgba-bytes', type=int)
    args = parser.parse_args()
    compiled = verify(args.directory, args.city)
    report = verify_asset_payload(compiled, load_pack(args.city))
    report["html_bytes"] = (args.directory / 'Snack_Dash.html').stat().st_size
    report["zip_bytes"] = (args.directory / 'Snack_Dash_HTML.zip').stat().st_size
    (args.directory / 'atlas-compiler-report.json').write_text(
        json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print("Atlas compiler report:", json.dumps(report, sort_keys=True), flush=True)
    for field, limit in (("html_bytes", args.max_html_bytes),
                         ("decoded_rgba_bytes", args.max_decoded_rgba_bytes)):
        if limit is not None and report[field] > limit:
            raise ValueError(f"Asset budget exceeded: {field} {report[field]:,} > {limit:,}")
