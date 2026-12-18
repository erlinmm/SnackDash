#!/usr/bin/env python3
"""Build one self-contained, offline Snack Dash HTML file using Python stdlib."""
from pathlib import Path
import argparse
import base64
import json
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SOURCES = {
    '<!-- BUILD:CSS -->': ('src/css/app.css', '<style>\n', '</style>'),
    '<!-- BUILD:I18N -->': ('src/js/i18n.js', '<script>\n', '</script>'),
    '<!-- BUILD:LOCALES -->': ('src/js/locales.js', '<script>\n', '</script>'),
    '<!-- BUILD:MATH -->': ('src/js/math.js', '<script>\n', '</script>'),
    '<!-- BUILD:REACTIONS -->': ('src/js/reactions.js', '<script>\n', '</script>'),
    '<!-- BUILD:GAME -->': ('src/js/game.js', '<script>\n', '</script>'),
}


def tokyo_renderer() -> str:
    renderer = (ROOT / 'src/js/tokyo.js').read_text(encoding='utf-8')
    images = {}
    for name in ('normal', 'fever', 'inferno', 'station', 'table', 'rear', 'camera', 'blue', 'sakura',
                 'team0', 'team1', 'team2', 'team3', *(f'run{i}' for i in range(1, 12))):
        data = (ROOT / 'assets/tokyo' / f'{name}.webp').read_bytes()
        images[name] = 'data:image/webp;base64,' + base64.b64encode(data).decode('ascii')
    for name in ('normal', 'fever', 'inferno', 'summer', 'sunset', 'night', 'lanterns'):
        data = (ROOT / 'assets/seoul' / f'{name}.webp').read_bytes()
        images['seoul_' + name] = 'data:image/webp;base64,' + base64.b64encode(data).decode('ascii')
    renderer = (ROOT / 'src/js/seoul.js').read_text(encoding='utf-8') + '\n' + renderer
    for name in ('street', 'team', 'crowd', 'fish', 'angel'):
        data = (ROOT / 'assets/london' / f'{name}.webp').read_bytes()
        images['london_' + name] = 'data:image/webp;base64,' + base64.b64encode(data).decode('ascii')
    renderer = (ROOT / 'src/js/london.js').read_text(encoding='utf-8') + '\n' + renderer
    for name in ('street', 'team'):
        data = (ROOT / 'assets/berlin' / f'{name}.webp').read_bytes()
        images['berlin_' + name] = 'data:image/webp;base64,' + base64.b64encode(data).decode('ascii')
    renderer = (ROOT / 'src/js/berlin.js').read_text(encoding='utf-8') + '\n' + renderer
    for name in ('street', 'team'):
        data = (ROOT / 'assets/amsterdam' / f'{name}.webp').read_bytes()
        images['amsterdam_' + name] = 'data:image/webp;base64,' + base64.b64encode(data).decode('ascii')
    renderer = (ROOT / 'src/js/amsterdam.js').read_text(encoding='utf-8') + '\n' + renderer
    full = (ROOT / 'src/js/illustrated_runner.js').read_text(encoding='utf-8')
    spec = json.loads((ROOT / 'assets/tokyo/blue.json').read_text(encoding='utf-8'))
    renderer = renderer.replace('/* BLUE_SPEC */ {}', json.dumps(spec))
    return full + '\n' + renderer.replace('/* TOKYO_IMAGES */ {}', json.dumps(images))


def build(destination: Path, *, amsterdam_preview=False) -> Path:
    page = (ROOT / 'src/index.template.html').read_text(encoding='utf-8')
    for marker, (filename, prefix, suffix) in SOURCES.items():
        if page.count(marker) != 1:
            raise RuntimeError(f'Expected exactly one {marker} in template')
        content = (ROOT / filename).read_text(encoding='utf-8')
        if filename == 'src/js/game.js':
            content = tokyo_renderer() + '\n' + content
        if filename.endswith('.js') and '</script' in content.lower():
            raise RuntimeError(f'{filename} contains an unsafe script-closing sequence')
        page = page.replace(marker, f'{prefix}{content}{suffix}')
    if any(marker in page for marker in SOURCES):
        raise RuntimeError('Unfilled build marker')
    if amsterdam_preview:
        # A standalone review copy, isolated from the regular tour save.
        page = page.replace('snackDashSaveV', 'snackDashAmsterdamPreviewV')
        page = page.replace('let debugMode=false;', 'let debugMode=true;')
        page = page.replace('selectedCity=clamp(prefs.selectedCity||0,0,availableCities()-1);', 'selectedCity=4;')
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(page, encoding='utf-8')
    return destination


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT / 'dist/Snack_Dash.html')
    parser.add_argument('--zip', action='store_true', help='Also create dist/Snack_Dash_HTML.zip')
    parser.add_argument('--amsterdam-preview', action='store_true')
    args = parser.parse_args()
    output = build(args.output, amsterdam_preview=args.amsterdam_preview)
    print(f'Built {output} ({output.stat().st_size:,} bytes)')
    if args.zip:
        archive = output.parent / 'Snack_Dash_HTML.zip'
        with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED) as z:
            z.write(output, 'Snack_Dash.html')
        print(f'Packaged {archive} ({archive.stat().st_size:,} bytes)')


if __name__ == '__main__':
    main()
