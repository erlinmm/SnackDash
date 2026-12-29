#!/usr/bin/env python3
"""Build one self-contained, offline Snack Dash HTML file using Python stdlib."""
from pathlib import Path
import argparse
import base64
import hashlib
import json
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SOURCES = {
    '<!-- BUILD:CSS -->': ('src/css/app.css', '<style>\n', '</style>'),
    '<!-- BUILD:ARCADE_CSS -->': ('src/css/arcade.css', '<style>\n', '</style>'),
    '<!-- BUILD:CAPABILITIES -->': ('src/js/capabilities.js', '<script>\n', '</script>'),
    '<!-- BUILD:RULES -->': ('src/js/rules.js', '<script>\n', '</script>'),
    '<!-- BUILD:REPLAY -->': ('src/js/race_replay.js', '<script>\n', '</script>'),
    '<!-- BUILD:PROFILES -->': ('src/js/profile_store.js', '<script>\n', '</script>'),
    '<!-- BUILD:RETENTION -->': ('src/js/retention.js', '<script>\n', '</script>'),
    '<!-- BUILD:CLOUD_PROGRESS -->': ('src/js/cloud_progress.js', '<script>\n', '</script>'),
    '<!-- BUILD:WEEKLY_CSS -->': ('src/css/weekly.css', '<style>\n', '</style>'),
    '<!-- BUILD:WEEKLY -->': ('src/js/weekly.js', '<script>\n', '</script>'),
    '<!-- BUILD:COMPETITION -->': ('src/js/competition.js', '<script>\n', '</script>'),
    '<!-- BUILD:CLOUD_SAVE -->': ('src/js/cloud_save.js', '<script>\n', '</script>'),
    '<!-- BUILD:METRICS -->': ('src/js/metrics_local.js', '<script>\n', '</script>'),
    '<!-- BUILD:I18N -->': ('src/js/i18n.js', '<script>\n', '</script>'),
    '<!-- BUILD:LOCALES -->': ('src/js/locales.js', '<script>\n', '</script>'),
    '<!-- BUILD:MATH -->': ('src/js/math.js', '<script>\n', '</script>'),
    '<!-- BUILD:REACTIONS -->': ('src/js/reactions.js', '<script>\n', '</script>'),
    '<!-- BUILD:PROGRESS -->': ('src/js/progress.js', '<script>\n', '</script>'),
    '<!-- BUILD:PORTRAIT -->': ('src/js/portrait.js', '<script>\n', '</script>'),
    '<!-- BUILD:TUTORIAL -->': ('src/js/tutorial.js', '<script>\n', '</script>'),
    '<!-- BUILD:DAILY -->': ('src/js/daily.js', '<script>\n', '</script>'),
    '<!-- BUILD:COMBO_PUZZLES -->': ('src/js/combo_puzzles.js', '<script>\n', '</script>'),
    '<!-- BUILD:PUZZLES -->': ('src/js/puzzles.js', '<script>\n', '</script>'),
    '<!-- BUILD:CITY_MISSIONS -->': ('src/js/city_missions.js', '<script>\n', '</script>'),
    '<!-- BUILD:MODES -->': ('src/js/modes.js', '<script>\n', '</script>'),
    '<!-- BUILD:ARCADE_RULES -->': ('src/js/arcade_rules.js', '<script>\n', '</script>'),
    '<!-- BUILD:MEGA_EFFECTS -->': ('src/js/mega_effects.js', '<script>\n', '</script>'),
    '<!-- BUILD:AUDIENCE -->': ('src/js/audience.js', '<script>\n', '</script>'),
    '<!-- BUILD:PARADE -->': ('src/js/parade.js', '<script>\n', '</script>'),
    '<!-- BUILD:BEAR -->': ('src/js/bear.js', '<script>\n', '</script>'),
    '<!-- BUILD:BOSS_ART -->': ('src/js/boss_art.js', '<script>\n', '</script>'),
    '<!-- BUILD:BOSS_EVENTS -->': ('src/js/boss_events.js', '<script>\n', '</script>'),
    '<!-- BUILD:HEAT_FX -->': ('src/js/heat_fx.js', '<script>\n', '</script>'),
    '<!-- BUILD:ARCADE -->': ('src/js/arcade.js', '<script>\n', '</script>'),
    '<!-- BUILD:GAME -->': ('src/js/game.js', '<script>\n', '</script>'),
}


def tokyo_renderer(preview=False):
    renderer = (ROOT / 'src/js/tokyo.js').read_text(encoding='utf-8')
    images = {}
    for name in ('normal', 'fever', 'inferno', 'station', 'table', 'rear', 'camera', 'blue', 'sakura', 'runners',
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
    for city in ('tokyo', 'seoul', 'london', 'berlin', 'amsterdam'):
        key = 'locals' if city == 'tokyo' else city + '_locals'
        data = (ROOT / 'assets' / city / 'locals.webp').read_bytes()
        images[key] = 'data:image/webp;base64,' + base64.b64encode(data).decode('ascii')
    data = (ROOT / 'assets/tokyo/visitors.webp').read_bytes()
    images['visitors'] = 'data:image/webp;base64,' + base64.b64encode(data).decode('ascii')
    full = '\n'.join((ROOT / 'src/js' / name).read_text(encoding='utf-8')
                     for name in ('illustrated_runner.js', 'volunteer.js'))
    spec = json.loads((ROOT / 'assets/tokyo/blue.json').read_text(encoding='utf-8'))
    renderer = renderer.replace('/* BLUE_SPEC */ {}', json.dumps(spec))
    # Keep large strings out of the JavaScript parser. Only the opening city's
    # two sheets precede the game. Other data blocks are read on demand.
    opening = ('amsterdam_street','amsterdam_team') if preview else ('normal','station')
    def blocks(keys):
        return ''.join(f'<script type="application/octet-stream" id="sheet-{k}">{images[k]}</script>\n' for k in keys)
    manifest = dict.fromkeys(images, '')
    code = full + '\n' + renderer.replace('/* TOKYO_IMAGES */ {}', json.dumps(manifest))
    return code, blocks(opening), blocks(k for k in images if k not in opening)


PROFILES = ('production', 'preview', 'full-tour')


def secure_page(page: str) -> str:
    """Recompute the inline script allowlist after the last packaging step."""
    hashes = []
    for match in re.finditer(r'<script\b([^>]*)>(.*?)</script>', page, re.DOTALL | re.I):
        attrs, body = match.groups()
        if re.fullmatch(r' type="application/octet-stream" id="sheet-\w+"', attrs):
            continue
        if attrs:
            raise ValueError('Unexpected executable script tag')
        # Only non-secret, offline application code belongs in the distribution.
        if re.search(r'X-SecretKey|DeveloperSecretKey|\.playfabapi\.com|\bBearer\s+[\w.-]{16,}|'
                     r'127\.0\.0\.1|mock(?:Scores|Cloud|Retention)\b|\bsendLocal\b', body, re.I):
            raise ValueError('Server or simulator marker in browser code')
        digest = hashlib.sha256(body.encode('utf-8')).digest()
        hashes.append("'sha256-" + base64.b64encode(digest).decode('ascii') + "'")
    if not hashes:
        raise ValueError('Missing game scripts')
    directive = 'script-src ' + ' '.join(hashes) + ';'
    page, count = re.subn(r'(?<=content=")script-src [^;]+;(?= connect-src)', directive, page)
    if count != 1 or "connect-src 'self';" not in page:
        raise ValueError('Missing browser content policy')
    return page


def build(destination: Path, *, profile='production', brand='SnackDash', mode='tour', tutorial=False, difficulty=False, buffer_input=True, tokyo8_omit=(), curve_v2=False, stamps=None) -> Path:
    omitted=sorted(set(tokyo8_omit))
    if not set(omitted).issubset({7,11,12}):
        raise ValueError('Tokyo 08 introduces only 7, 11 and 12')
    difficulty=bool(omitted) or difficulty
    if stamps is not None and (stamps not in ('trial','rollback') or curve_v2 or tutorial or difficulty
                               or mode!='tour' or profile!='production' or not buffer_input):
        raise ValueError('Build the Tokyo stamp trial or rollback separately')
    if curve_v2 and (tutorial or difficulty or mode!='tour' or profile!='production'):
        raise ValueError('Build the curve trial separately from other experiments')
    if tutorial and (difficulty or mode!='tour'):
        raise ValueError('Choose only one tour experiment')
    if profile not in PROFILES:
        raise ValueError(profile)
    brands = json.loads((ROOT/'src/brands.json').read_text())
    if brand not in brands or (profile != 'preview' and brand != 'SnackDash'):
        raise ValueError('Candidate names require a local preview')
    identity = dict(name=brand, **brands[brand])
    config = dict(brand=identity, options=dict(mode=mode, curveV2=curve_v2, tokyo8Omit=omitted, bufferInput=buffer_input, tutorial=tutorial, difficulty=difficulty),
                  profile=profile, releasedCities=10 if profile=='full-tour' else 5,
                  debug=profile=='preview', namespace='curve-v2:' if curve_v2 else '' if profile=='production' else profile+':')

    if stamps:
        config['options']['stamps']=stamps
        config['namespace']='stamps-v1:'

    page = (ROOT / 'src/index.template.html').read_text(encoding='utf-8')
    page = page.replace('<!-- BRAND:TITLE -->',identity.pop('title')).replace('<!-- BRAND:ICON -->',identity['icon'])
    page = page.replace('@@DISPLAY@@',identity['display'])
    for marker, (filename, prefix, suffix) in SOURCES.items():
        if page.count(marker) != 1:
            raise RuntimeError(f'Expected exactly one {marker} in template')
        content = (ROOT / filename).read_text(encoding='utf-8')
        if filename == 'src/js/game.js':
            renderer, first, rest = tokyo_renderer(profile=='preview')
            content = renderer + '\n' + content
            prefix = first + prefix
            suffix += '\n' + rest
        if filename.endswith('.js') and '</script' in content.lower():
            raise RuntimeError(f'{filename} contains an unsafe script-closing sequence')
        page = page.replace(marker, f'{prefix}{content}{suffix}')
    if any(marker in page for marker in SOURCES):
        raise RuntimeError('Unfilled build marker')
    page = page.replace('<!-- BUILD:CONFIG -->', '<script>window.SnackBuild=Object.freeze(' +
                        json.dumps(config, separators=(',', ':')) + ');</script>')
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(secure_page(page), encoding='utf-8')
    return destination


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT / 'dist/Snack_Dash.html')
    parser.add_argument('--zip', action='store_true', help='Also create dist/Snack_Dash_HTML.zip')
    parser.add_argument('--profile', choices=PROFILES, default='production')
    parser.add_argument('--amsterdam-preview', dest='profile', action='store_const', const='preview')
    parser.add_argument('--brand',default='SnackDash')
    parser.add_argument('--mode',choices=['tour','practice'],default='tour')
    parser.add_argument('--tutorial',action='store_true')
    parser.add_argument('--curve-v2',action='store_true',help='Isolated M3.2.1 difficulty trial')
    parser.add_argument('--stamps',choices=('trial','rollback'),help='Use the isolated passport save or disable new souvenirs there')
    parser.add_argument('--difficulty',action='store_true')
    parser.add_argument('--no-input-buffer',action='store_true')
    parser.add_argument('--tokyo8-omit', type=int, choices=(7,11,12), action='append', default=[])
    args = parser.parse_args()
    if args.zip and (args.no_input_buffer or args.profile!='production' or args.mode!='tour' or args.tutorial or args.difficulty or args.tokyo8_omit or args.curve_v2 or args.stamps):
        parser.error('Only the standard production tour can be zipped')
    output = build(args.output, profile=args.profile, brand=args.brand, mode=args.mode,
                   tutorial=args.tutorial, difficulty=args.difficulty, buffer_input=not args.no_input_buffer, tokyo8_omit=args.tokyo8_omit, curve_v2=args.curve_v2, stamps=args.stamps)
    print(f'Built {output} ({output.stat().st_size:,} bytes)')
    if args.zip:
        archive = output.parent / 'Snack_Dash_HTML.zip'
        with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED) as z:
            z.write(output, 'Snack_Dash.html')
        print(f'Packaged {archive} ({archive.stat().st_size:,} bytes)')


if __name__ == '__main__':
    main()
