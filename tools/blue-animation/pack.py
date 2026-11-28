"""Pack genuinely rendered Blue RGBA cels into lossless WebP atlas pages."""
import argparse
import hashlib
import json
import math
from pathlib import Path
from PIL import Image

SIZE = [258, 334]
CLIPS = ('run_front', 'change_left', 'change_right')
ANCHORS = {'bib': 4, 'head': 2, 'forehead': 2, 'hand': 2, 'feet_left': 2, 'feet_right': 2}
PAGE, GUTTER = 2048, 2


def require(condition, message):
    if not condition:
        raise ValueError(message)


def vector(value, length):
    return isinstance(value, list) and len(value) == length and all(type(v) in (int, float) and math.isfinite(v) for v in value)


def pack(raw, out):
    raw, out = Path(raw).resolve(), Path(out).resolve()
    require(not out.exists(), 'Choose a new output directory')
    source = json.loads((raw / 'frames.json').read_text(encoding='utf-8'))
    require(source.get('schemaVersion') == 1 and source.get('actor') == 'blue' and source.get('sourceSize') == SIZE, 'Invalid Blue source')
    require(all(vector(source.get(k), 2) and all(0 <= v <= limit for v, limit in zip(source[k], SIZE)) for k in ('pivot', 'ground')), 'Invalid fixed registration')
    require(all(isinstance(source.get('provenance', {}).get(k), str) and source['provenance'][k].strip() for k in ('master', 'motion', 'rights')), 'Missing provenance')
    require(set(source.get('clips', {})) == set(CLIPS), 'Expected exactly three locomotion clips')
    result = {k: source[k] for k in ('schemaVersion', 'actor', 'sourceSize', 'pivot', 'ground', 'provenance')}
    result.update(pages={}, clips={})
    cells, dimensions = [], None
    for name in CLIPS:
        clip = source['clips'][name]
        loop = name == 'run_front'
        require(clip.get('loop') is loop, f'{name}: bad loop flag')
        dest = {'loop': loop, 'frames': []}
        if not loop:
            for k in ('entryPhase', 'exitPhase'):
                v = clip.get(k)
                require(type(v) in (int, float) and 0 <= v < 1, f'{name}: bad {k}')
                dest[k] = v
        frames = clip['frames']
        require(2 <= len(frames) <= 300, f'{name}: invalid frame count')
        previous, first, progress, elapsed = None, None, 0, 0
        for i, f in enumerate(frames):
            label = f'{name}[{i}]'
            path = (raw / f['file']).resolve()
            require(path.is_relative_to(raw) and path.suffix.lower() == '.png', f'{label}: invalid source path')
            duration = f['durationMs']
            require(type(duration) in (int, float) and math.isfinite(duration) and duration > 0, f'{label}: bad duration')
            elapsed += duration
            for k, n in ANCHORS.items():
                a = f.get('anchors', {}).get(k)
                require(vector(a, n) and all(0 <= v <= limit for v, limit in zip(a[:2], SIZE)), f'{label}: bad {k} anchor')
                if k == 'bib':
                    require(a[2] > 0 and a[3] > 0 and a[2] / 2 <= min(a[0], SIZE[0] - a[0]) and a[3] / 2 <= min(a[1], SIZE[1] - a[1]), f'{label}: invalid bib bounds')
            with Image.open(path) as src:
                require(src.mode == 'RGBA', f'{label}: expected RGBA PNG')
                im = src.copy()
            w, h = im.size
            require([w, h] in (SIZE, [2 * x for x in SIZE]), f'{label}: expected 1x or 2x fixed canvas')
            if dimensions is None:
                dimensions = im.size
            require(im.size == dimensions, f'{label}: inconsistent canvas')
            box = im.getchannel('A').getbbox()
            require(box is not None and box[0] > 0 and box[1] > 0 and box[2] < w and box[3] < h, f'{label}: empty, clipped or opaque-background frame')
            # Ignore hidden RGB in transparent pixels when comparing cels.
            digest = hashlib.sha256(im.convert('RGBa').tobytes()).digest()
            require(digest != previous, f'{label}: duplicate adjacent frame')
            if i == 0:
                first = digest
            previous = digest
            frame = {'durationMs': duration, 'anchors': f['anchors']}
            if not loop:
                q = f.get('laneProgress')
                require(type(q) in (int, float) and progress <= q <= 1, f'{label}: nonmonotonic lane progress')
                require(i != 0 or q == 0, f'{label}: first progress must be 0')
                progress = q
                frame['laneProgress'] = q
            dest['frames'].append(frame)
            cells.append((im, frame))
        require(elapsed <= 10000, f'{name}: too long')
        require(not loop or first != previous, f'{name}: duplicate loop endpoint')
        require(loop or progress == 1, f'{name}: last progress must be 1')
        result['clips'][name] = dest
    w, h = dimensions
    cols, rows = PAGE // (w + GUTTER), PAGE // (h + GUTTER)
    capacity = cols * rows
    out.mkdir(parents=True)
    for offset in range(0, len(cells), capacity):
        group = cells[offset:offset + capacity]
        aw = min(cols, len(group)) * (w + GUTTER) - GUTTER
        ah = math.ceil(len(group) / cols) * (h + GUTTER) - GUTTER
        atlas = Image.new('RGBA', (aw, ah))
        name = f'atlas-{offset // capacity:03}.webp'
        for index, (im, f) in enumerate(group):
            x, y = index % cols * (w + GUTTER), index // cols * (h + GUTTER)
            atlas.paste(im, (x, y))
            f.update(page=name, rect=[x, y, w, h])
        atlas.save(out / name, format='WEBP', lossless=True, exact=True, method=6)
        result['pages'][name] = {'size': [aw, ah]}
    (out / 'manifest.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8')
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('raw', type=Path, help='Blender export directory containing frames.json')
    parser.add_argument('out', type=Path, help='New atlas output directory')
    args = parser.parse_args()
    result = pack(args.raw, args.out)
    print(f"Packed {sum(len(c['frames']) for c in result['clips'].values())} cels into {len(result['pages'])} pages")
