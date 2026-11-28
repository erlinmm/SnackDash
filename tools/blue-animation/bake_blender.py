"""Run inside Blender on an authored Blue master; export full-body transparent cels."""
import argparse
import json
import sys
from pathlib import Path

SIZE = [258, 334]
CLIPS = ('run_front', 'change_left', 'change_right')
NAMES = {'head': 'BlueHead', 'forehead': 'BlueForehead', 'hand': 'BlueHand', 'feet_left': 'BlueFootL', 'feet_right': 'BlueFootR'}


def bake(args):
    import bpy
    from bpy_extras.object_utils import world_to_camera_view

    def projected(scene, depsgraph, name):
        obj = scene.objects.get(name)
        if obj is None or obj.type != 'EMPTY':
            raise ValueError(f'{scene.name}: missing anchor empty {name}')
        co = obj.evaluated_get(depsgraph).matrix_world.translation
        p = world_to_camera_view(scene, scene.camera, co)
        if p.z <= 0 or not (0 <= p.x <= 1 and 0 <= p.y <= 1):
            raise ValueError(f'{scene.name}: anchor outside view: {name}')
        return [round(p.x * SIZE[0], 4), round((1 - p.y) * SIZE[1], 4)]

    out = args.out.resolve()
    if out.exists():
        raise ValueError('Choose a new export directory')
    if not bpy.data.filepath:
        raise ValueError('Open an authored Blue .blend master first')
    if not all(x.strip() for x in (args.master, args.motion, args.rights)):
        raise ValueError('Provide nonempty source and rights labels')
    manifest = {'schemaVersion': 1, 'actor': 'blue', 'sourceSize': SIZE,
                'provenance': {'master': args.master, 'motion': args.motion, 'rights': args.rights}, 'clips': {}}
    scenes = [bpy.data.scenes.get(name) for name in CLIPS]
    if any(s is None for s in scenes):
        raise ValueError('Master needs run_front, change_left and change_right scenes')
    out.mkdir(parents=True)
    for scene in scenes:
        name = scene.name
        if not scene.camera or scene.camera.type != 'CAMERA':
            raise ValueError(f'{name}: missing authored camera')
        if bpy.context.window is not None:
            bpy.context.window.scene = scene
        with bpy.context.temp_override(scene=scene, view_layer=scene.view_layers[0]):
            r = scene.render
            r.resolution_x, r.resolution_y = (v * args.scale for v in SIZE)
            r.resolution_percentage = 100
            r.pixel_aspect_x = r.pixel_aspect_y = 1
            r.use_border = False
            r.film_transparent = True
            r.image_settings.file_format = 'PNG'
            r.image_settings.color_mode = 'RGBA'
            r.image_settings.color_depth = '8'
            r.use_file_extension = True
            fps = r.fps / r.fps_base
            if not 23.9 <= fps <= 30.1:
                raise ValueError(f'{name}: author at 24–30 fps; got {fps}')
            loop = name == 'run_front'
            clip = {'loop': loop, 'frames': []}
            if not loop:
                for field in ('entryPhase', 'exitPhase'):
                    q = scene.get(field)
                    if type(q) not in (int, float) or not 0 <= q < 1:
                        raise ValueError(f'{name}: missing scene property {field}')
                    clip[field] = q
            if scene.frame_end <= scene.frame_start:
                raise ValueError(f'{name}: invalid frame range')
            for number in range(scene.frame_start, scene.frame_end + 1):
                scene.frame_set(number)
                dg = bpy.context.evaluated_depsgraph_get()
                for field, empty in (('pivot', 'BluePivot'), ('ground', 'BlueGround')):
                    pos = projected(scene, dg, empty)
                    if field not in manifest:
                        manifest[field] = pos
                    elif max(abs(a - b) for a, b in zip(pos, manifest[field])) > 0.25:
                        raise ValueError(f'{name} frame {number}: moving registration {empty}')
                anchors = {k: projected(scene, dg, obj) for k, obj in NAMES.items()}
                a = projected(scene, dg, 'BlueBibTL')
                b = projected(scene, dg, 'BlueBibBR')
                anchors['bib'] = [(a[0]+b[0])/2, (a[1]+b[1])/2, abs(b[0]-a[0]), abs(b[1]-a[1])]
                filename = f'{name}-{number-scene.frame_start:04d}.png'
                frame = {'file': filename, 'durationMs': 1000 / fps, 'anchors': anchors}
                if not loop:
                    motion = scene.objects.get('BlueMotion')
                    if motion is None:
                        raise ValueError(f'{name}: missing BlueMotion object')
                    q = motion.evaluated_get(dg).get('laneProgress')
                    if type(q) not in (int, float) or not 0 <= q <= 1:
                        raise ValueError(f'{name}: invalid animated laneProgress at {number}')
                    frame['laneProgress'] = q
                r.filepath = str(out / filename)
                bpy.ops.render.render(write_still=True, scene=name)
                if not (out / filename).is_file():
                    raise RuntimeError(f'Render missing: {filename}')
                clip['frames'].append(frame)
            manifest['clips'][name] = clip
    (out / 'frames.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--out', type=Path, required=True)
    p.add_argument('--master', required=True, help='Versioned Blue master identifier')
    p.add_argument('--motion', required=True, help='Capture source and clip identifiers')
    p.add_argument('--rights', required=True, help='Original or documented licensing')
    p.add_argument('--scale', type=int, choices=(1, 2), default=2)
    args = p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    bake(args)


if __name__ == '__main__':
    main()
