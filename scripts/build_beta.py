"""Build a separate same-origin beta without changing the Pages release."""
from pathlib import Path
from tempfile import TemporaryDirectory
from os import getenv
from shutil import copytree, move, rmtree
from build import build
from build_pwa import package

root = Path(__file__).resolve().parents[1]
beta = root / 'beta'


def component(name):
    return (beta / name).read_text(encoding='utf-8')


with TemporaryDirectory() as temp:
    source = Path(temp) / 'base.html'
    build(source)
    page = source.read_text(encoding='utf-8')
    guest = getenv('SNACK_GUEST') == '1'
    page = page.replace('</body>', '<script>' + component('draft.js') + '</script></body>', 1)
    if guest:
        anchor = '<section id="citySkills">'
        if page.count(anchor) != 1:
            raise ValueError('Profile template changed')
        page = page.replace(anchor, '<button id="guestEntry" type="button" role="switch" aria-checked="false" '
                            'aria-describedby="guestSetting" aria-haspopup="dialog"></button>'
                            '<p id="guestSetting" role="status"></p>' + anchor)
        page = page.replace('</head>', '<style>' + component('guest.css') + '</style></head>', 1)
        client = component('guest.js').replace('/* GUEST_FEATURES */ {}', component('features.json'))
        page = page.replace('</body>', component('guest.html') + '<script>' + client + '</script></body>', 1)
    for anchor, addition in [
        ('<div id="avatars">', '<button type="button" id="betaBtn">Cloud beta</button>'),
        ('</head>', '<style>' + component('dialog.css') + '</style>'),
        ('</body>', component('dialog.html') + '<script>' + component('client.js') + '</script>')
    ]:
        if page.count(anchor) != 1:
            raise ValueError('Unexpected game template: ' + anchor)
        page = page.replace(anchor, addition + anchor)
    source.write_text(page, encoding='utf-8')
    target = root / 'dist' / 'aliyun'
    package(source, Path(temp) / 'site')
    target.parent.mkdir(exist_ok=True)
    if target.is_dir():
        rmtree(target)
    move(str(Path(temp) / 'site'), target)
    copytree(beta / 'admin', target / 'admin')
