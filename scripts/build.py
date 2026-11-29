#!/usr/bin/env python3
"""Standard main2 build: illustrated Landscape V2; legacy portrait is opt-in."""
from pathlib import Path
import argparse
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_CITY = 'tokyo-integration'
SOURCES = {
    '<!-- BUILD:CSS -->': ('src/css/app.css', '<style>\n', '</style>'),
    '<!-- BUILD:I18N -->': ('src/js/i18n.js', '<script>\n', '</script>'),
    '<!-- BUILD:LOCALES -->': ('src/js/locales.js', '<script>\n', '</script>'),
    '<!-- BUILD:MATH -->': ('src/js/math.js', '<script>\n', '</script>'),
    '<!-- BUILD:REACTIONS -->': ('src/js/reactions.js', '<script>\n', '</script>'),
    '<!-- BUILD:GAME -->': ('src/js/game.js', '<script>\n', '</script>'),
}


def build_legacy(destination: Path) -> Path:
    """Retain the original portrait implementation for explicit regressions."""
    page = (ROOT / 'src/index.template.html').read_text(encoding='utf-8')
    for marker, (filename, prefix, suffix) in SOURCES.items():
        if page.count(marker) != 1:
            raise RuntimeError(f'Expected exactly one {marker} in template')
        content = (ROOT / filename).read_text(encoding='utf-8')
        if filename.endswith('.js') and '</script' in content.lower():
            raise RuntimeError(f'{filename} contains an unsafe script-closing sequence')
        page = page.replace(marker, f'{prefix}{content}{suffix}')
    if any(marker in page for marker in SOURCES):
        raise RuntimeError('Unfilled build marker')
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(page, encoding='utf-8')
    return destination


def build(destination: Path, *, city=DEFAULT_CITY, legacy=False, release=False) -> Path:
    """Build the selected asset pack, never silently fall back to portrait."""
    if legacy:
        if release:
            raise ValueError('main2 releases require an approved landscape asset pack')
        return build_legacy(destination)
    from build_city import build as build_landscape
    return build_landscape(destination, city=city, release=release)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--city', default=DEFAULT_CITY, help='Landscape asset pack (default: tokyo-integration)')
    parser.add_argument('--legacy', action='store_true', help='Build the original portrait regression target')
    parser.add_argument('--release', action='store_true', help='Require approved landscape artwork')
    parser.add_argument('--zip', action='store_true', help='Also create Snack_Dash_HTML.zip next to the HTML')
    args = parser.parse_args()
    if args.legacy and args.release:
        parser.error('--release cannot be used with --legacy')
    destination = args.output or ROOT / ('dist/legacy/Snack_Dash.html' if args.legacy else 'dist/Snack_Dash.html')
    output = build(destination, city=args.city, legacy=args.legacy, release=args.release)
    print('Build target:', 'legacy-portrait' if args.legacy else args.city)
    print(f'Built {output} ({output.stat().st_size:,} bytes)')
    if args.zip:
        archive = output.parent / 'Snack_Dash_HTML.zip'
        with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED) as z:
            z.write(output, 'Snack_Dash.html')
        print(f'Packaged {archive} ({archive.stat().st_size:,} bytes)')


if __name__ == '__main__':
    main()
