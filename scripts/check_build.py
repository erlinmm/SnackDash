#!/usr/bin/env python3
"""Fail closed if the standard main2 artifact is not the current landscape pack."""
import argparse
import hashlib
import json
from pathlib import Path
import zipfile

from build import DEFAULT_CITY, ROOT
from scene_assets import load_pack, runtime_settings

MARKER = '<meta name="snackdash-renderer" content="landscape-v2">'
PACK_START = '\nwindow.SnackDashAssetPack='
RUNTIME_START = '\nwindow.SnackDashRuntime='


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
    decoder = json.JSONDecoder()
    pack, _ = decoder.raw_decode(text[text.index(PACK_START) + len(PACK_START):])
    runtime, _ = decoder.raw_decode(text[text.index(RUNTIME_START) + len(RUNTIME_START):])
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


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--directory', type=Path, default=ROOT / 'dist')
    parser.add_argument('--city', default=DEFAULT_CITY)
    args = parser.parse_args()
    verify(args.directory, args.city)
