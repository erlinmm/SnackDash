#!/usr/bin/env python3
"""Build a small standalone Impact Lab from exact pixels in the game artifact."""
from pathlib import Path
import argparse
import base64
import io
from copy import deepcopy
from PIL import Image
from offline_payload import metadata_js, payload_html, read_embedded_pack
from scene_assets import webp, encode

ROOT = Path(__file__).resolve().parents[1]
PAGE = 2048

def select_assets(pack):
    m = pack["manifest"]
    actor = m["actors"]["runners"][0]
    actions = {k: actor["illustrated"]["actions"][k] for k in ("catch","fever","inferno")}
    clips = {cid: m["clips"][cid] for cid in actions.values()}
    street = next(n for n in m["world"]["nodes"] if n["role"] == "street")
    keys = {v if isinstance(v,str) else v["normal"] for v in street["images"].values()}
    keys.update(f["image"] for clip in clips.values() for f in clip["frames"])
    return actor, actions, clips, street, keys

def slim_pack(pack):
    """Repack only the exact trimmed sprite rectangles drawn by the lab.

    Do not rescale, recolor or change registration. Preserve transparency,
    with an extruded-free transparent gutter to prevent atlas sampling bleed.
    """
    actor, actions, clips, street, keys = select_assets(pack)
    original = pack["sprites"]
    sprites, images, decoded = {}, {}, {}
    sheet = None
    x = y = row = used_w = used_h = 0
    page = None
    def flush():
        nonlocal sheet
        if sheet is not None:
            images[page] = encode(webp(sheet.crop((0,0,used_w,used_h))),"image/webp")
            sheet = None
    def start():
        nonlocal sheet,x,y,row,used_w,used_h,page
        sheet = Image.new("RGBA",(PAGE,PAGE))
        x=y=row=used_w=used_h=0
        page = "lab/atlas/"+str(len(images))
    for key in sorted(keys,key=lambda k:(-original[k]["rect"][3],-original[k]["rect"][2],k)):
        s = original[key]
        src = s["page"]
        if src not in decoded:
            raw=base64.b64decode(pack["images"][src].split(",",1)[1],validate=True)
            with Image.open(io.BytesIO(raw)) as im:
                decoded[src]=im.convert("RGBA")
        a,b,w,h=s["rect"]
        image=decoded[src].crop((a,b,a+w,b+h))
        meta=deepcopy(s)
        if w+2>PAGE or h+2>PAGE:
            dest="lab/single/"+key
            images[dest]=encode(webp(image),"image/webp")
            meta.update(page=dest,rect=[0,0,w,h])
        else:
            if sheet is None:start()
            if x+w+2>PAGE:x=0;y+=row;row=0
            if y+h+2>PAGE:flush();start()
            sheet.paste(image,(x+1,y+1))
            meta.update(page=page,rect=[x+1,y+1,w,h])
            x+=w+2;row=max(row,h+2)
            used_w=max(used_w,x);used_h=max(used_h,y+h+2)
        sprites[key]=meta
    flush()
    minimal_actor={"id":actor["id"],"illustrated":{"actions":actions}}
    manifest={"id":pack["manifest"]["id"],"scene":{"impactVfx":pack["manifest"]["scene"]["impactVfx"]},
              "actors":{"runners":[minimal_actor]},"clips":clips,"world":{"nodes":[street]}}
    return {"manifest":manifest,"sprites":sprites,"images":images,"sounds":{}}

def verify_pixels(full, lab):
    caches={}
    def crop(pack,key,label):
        s=pack["sprites"][key];page=s["page"];cache_key=(label,page)
        if cache_key not in caches:
            with Image.open(io.BytesIO(base64.b64decode(pack["images"][page].split(",",1)[1]))) as im:
                caches[cache_key]=im.convert("RGBA")
        x,y,w,h=s["rect"]
        return caches[cache_key].crop((x,y,x+w,y+h)).tobytes()
    for key,s in lab["sprites"].items():
        old=full["sprites"][key]
        if s["sourceSize"]!=old["sourceSize"] or s["trimOffset"]!=old["trimOffset"] or crop(full,key,"full")!=crop(lab,key,"lab"):
            raise ValueError("Lab sprite differs from game: "+key)

def build(game, output):
    full,runtime=read_embedded_pack(Path(game).read_text(encoding="utf-8"))
    pack=slim_pack(full)
    verify_pixels(full,pack)
    source=(ROOT/"src/landscape/vfx.js").read_text(encoding="utf-8")
    startup=(ROOT/"src/landscape/startup.js").read_text(encoding="utf-8")
    page=(ROOT/"tools/vfx_qa.template.html").read_text(encoding="utf-8")
    for marker,value in (("STARTUP",startup),("PACK",metadata_js(pack,runtime)),("ENGINE",source)):
        if "</script" in value.lower():raise ValueError("Unsafe inline code")
        token="<!-- VFX:"+marker+" -->"
        if page.count(token)!=1:raise ValueError("Invalid lab marker: "+marker)
        page=page.replace(token,"<script>\n"+value+"\n</script>")
    token="<!-- VFX:PAYLOAD -->"
    if page.count(token)!=1:raise ValueError("Invalid lab payload marker")
    page=page.replace(token,payload_html(pack))
    output=Path(output);output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(page,encoding="utf-8")
    print(f"Built {output}: {output.stat().st_size:,} bytes, {len(pack['sprites'])} exact sprites, {len(pack['images'])} pages (was {len(full['sprites'])} sprites, {len(full['images'])} pages)",flush=True)
    return output

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game",default=ROOT/"dist/Snack_Dash.html")
    parser.add_argument("--output",default=ROOT/"dist/SnackDash_Impact_Lab.html")
    args=parser.parse_args()
    build(args.game,args.output)
