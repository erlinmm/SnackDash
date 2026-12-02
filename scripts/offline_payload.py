"""Offline asset container. Keep executable metadata separate from binary text.

The reader accepts both legacy single-object builds and split-payload builds,
so release verification and comparisons still operate on the actual bytes.
"""
import json
import re
from html import escape, unescape

PACK_MARKER = "window.SnackDashAssetPack="
RUNTIME_MARKER = "window.SnackDashRuntime="
KINDS = ("images", "sounds")
BLOCK = re.compile(r'<script type="application/octet-stream" data-sd-kind="(images|sounds)" data-sd-key="([^"]+)">([^<]*)</script>')

def dump(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

def metadata_js(pack, runtime):
    meta = dict(pack)
    for kind in KINDS:
        meta[kind] = dict.fromkeys(pack[kind])
    return (PACK_MARKER + dump(meta) + ";\n" + RUNTIME_MARKER + dump(runtime)
            + ";\nwindow.SnackDashStartup.install(window.SnackDashAssetPack);\n")

def payload_html(pack):
    blocks = []
    for kind in KINDS:
        for key, uri in pack[kind].items():
            if not isinstance(uri, str) or not uri.startswith("data:") or "<" in uri:
                raise ValueError("Invalid embedded payload: " + key)
            blocks.append('<script type="application/octet-stream" data-sd-kind="'+kind+
                          '" data-sd-key="'+escape(key, quote=True)+'">'+uri+'</script>')
    blocks.append("<script>window.SnackDashStartup.finishPayload();</script>")
    return "\n".join(blocks)

def read_embedded_pack(text):
    decoder = json.JSONDecoder()
    pack, _ = decoder.raw_decode(text[text.index(PACK_MARKER)+len(PACK_MARKER):])
    runtime, _ = decoder.raw_decode(text[text.index(RUNTIME_MARKER)+len(RUNTIME_MARKER):])
    if any(value is None for kind in KINDS for value in pack[kind].values()):
        seen = set()
        for kind, key, uri in BLOCK.findall(text):
            key = unescape(key)
            if key not in pack[kind] or pack[kind][key] is not None or (kind, key) in seen:
                raise ValueError("Unexpected or duplicate payload: "+kind+"/"+key)
            if not uri.startswith("data:"):
                raise ValueError("Invalid payload: "+kind+"/"+key)
            pack[kind][key] = uri
            seen.add((kind,key))
        if any(v is None for kind in KINDS for v in pack[kind].values()):
            raise ValueError("Incomplete embedded asset payload")
    return pack, runtime
