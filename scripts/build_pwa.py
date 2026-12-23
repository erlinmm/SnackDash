"""Package a tested offline HTML build as an installable web app."""
import base64
import hashlib
import json
import sys
import re
from pathlib import Path

from build import secure_page
from pwa_icon import icon


def package(source, site):
    site.mkdir(parents=True,exist_ok=True)
    page=source.read_text(encoding='utf-8')
    # Extract the exact bytes from the verified offline artifact. Immutable
    # names let a new build reuse unchanged sheets without mixing versions.
    files = {}
    art = site/'art'
    art.mkdir(exist_ok=True)
    def extract(match):
        key, encoded = match.groups()
        data = base64.b64decode(encoded, validate=True)
        name = key+'-'+hashlib.sha256(data).hexdigest()[:20]+'.webp'
        (art/name).write_bytes(data)
        files[key] = './art/'+name
        return ''
    page = re.sub(r'<script type="application/octet-stream" id="sheet-(\w+)">data:image/webp;base64,([A-Za-z0-9+/=]+)</script>',extract,page)
    marker = re.search(r'const sources = (\{"normal": [^;]+\});',page)
    if not marker or set(json.loads(marker[1]))!=set(files):
        raise ValueError('Incomplete game art in offline build')
    page = page[:marker.start(1)]+json.dumps(files)+page[marker.end(1):]
    brand=json.loads(re.search(r'window.SnackBuild=Object.freeze\((.+?)\);',page)[1])['brand']
    if brand['iconSet']!='banana':
        raise ValueError('Unknown PWA icon set')
    head='<link rel="manifest" href="./manifest.webmanifest"><link rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png"><link rel="icon" type="image/png" sizes="192x192" href="./icon-192.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="default">'
    manifest={'id':'./','name':brand['name'],'short_name':brand['name'],'start_url':'./','scope':'./','display':'standalone','orientation':'portrait','background_color':'#fff9ed','theme_color':'#fff8ec','icons':[{'src':f'icon-{n}.png','sizes':f'{n}x{n}','type':'image/png','purpose':'any'} for n in (192,512)]+[{'src':'icon-maskable-512.png','sizes':'512x512','type':'image/png','purpose':'maskable'}]}
    (site/'manifest.webmanifest').write_text(json.dumps(manifest),encoding='utf-8')
    for n in (192,512):
        (site/f'icon-{n}.png').write_bytes(icon(n))
    (site/'apple-touch-icon.png').write_bytes(icon(180))
    (site/'icon-maskable-512.png').write_bytes(icon(512, maskable=True))
    templates=Path(__file__).resolve().parents[1]/'src'/'pwa'
    client=(templates/'update.js').read_text(encoding='utf-8')
    css=(templates/'update.css').read_text(encoding='utf-8')
    worker=(templates/'sw.js').read_text(encoding='utf-8')
    worker=worker.replace('/* WEBP_ASSETS */ []',json.dumps(list(files.values())))
    payload=(page+head+client+css+worker).encode('utf-8')
    version=hashlib.sha256(payload+b''.join((site/f).read_bytes() for f in ('manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png','icon-maskable-512.png'))).hexdigest()[:16]
    meta=f'<meta name="snackdash-version" content="{version}">'
    page=page.replace('</head>',head+meta+'<style>'+css+'</style></head>',1).replace('</body>','<script>'+client+'</script></body>',1)
    (site/'index.html').write_text(secure_page(page),encoding='utf-8')
    (site/'sw.js').write_text(worker.replace('__BUILD_VERSION__',version),encoding='utf-8')


if __name__=='__main__':
    package(Path(sys.argv[1]),Path(sys.argv[2]))
