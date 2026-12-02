"""Build-only loader for complete registered full-body illustrated runner packs.

A city opts into exactly one runner engine. Source image and mask Git blob
identities are checked; a palette variant is compiled to raster atlas pages.
"""
import base64
import colorsys
import hashlib
import math
from pathlib import Path

from PIL import Image

REQUIRED = {"run", "fast_run", "lane_left", "lane_right", "catch", "miss", "fever", "inferno"}

def git_sha(raw):
    return hashlib.sha1(f"blob {len(raw)}".encode() + b"\0" + raw).hexdigest()

def recolor_kit(image, palette):
    """Keep alpha, skin, hair, bib, headband and shoes; recolor blue kit region.

    HSV criteria plus registered torso window avoid recoloring background and
    warm skin. Wristbands which overlap the kit window can also be recolored.
    """
    hsv = image.convert("RGB").convert("HSV")
    h, s, v = hsv.split()
    hp, sp = h.load(), s.load()
    alpha = image.getchannel("A")
    ap = alpha.load()
    y0, y1 = palette["kitY"]
    cx = palette["centerX"]
    half = palette["kitHalfWidth"]
    for y in range(max(0, y0), min(image.height, y1 + 1)):
        for x in range(max(0, int(cx-half)), min(image.width, int(cx+half+1))):
            if ap[x,y] and palette["hueMin"] <= hp[x,y] <= palette["hueMax"] and sp[x,y] >= palette["saturationMin"]:
                hp[x,y] = (hp[x,y]+palette["hueShift"]) % 256
    # Only copy changed RGB pixels, retaining exact originals elsewhere.
    rgb = Image.merge("HSV", (h,s,v)).convert("RGB")
    out = image.copy()
    outp, newp = out.load(), rgb.load()
    original_h = hsv.getchannel("H").load()
    for y in range(max(0, y0), min(image.height, y1 + 1)):
        for x in range(max(0, int(cx-half)), min(image.width, int(cx+half+1))):
            if hp[x,y] != original_h[x,y]:
                outp[x,y] = (*newp[x,y], ap[x,y])
    return out

def load_catalog(catalog_path, result, root, read_json, part_path, require, merge_disjoint):
    catalog=read_json(catalog_path)
    require(catalog.get("schemaVersion")==1 and catalog.get("engine")=="full-cel-v1", "Invalid illustrated catalog")
    require(catalog.get("reviewStatus") in ("review","approved"),"Invalid illustrated review status")
    require(result["reviewStatus"] != "approved" or catalog["reviewStatus"]=="approved", "Unapproved illustrated integration")
    require("runners" not in result["actors"] and "runnerAnimationModule" not in result, "Mixed runner engines prohibited")
    library_root=catalog_path.parent
    actors=[];ids=set();resources={};clips={};silhouettes={}
    def silhouette(path,sha):
        if sha in silhouettes:return silhouettes[sha]
        with Image.open(root/path) as im:
            alpha=im.getchannel("A");cols=math.ceil(im.width/4);rows=math.ceil(im.height/4)
            samples=alpha.resize((cols,rows),Image.Resampling.BOX).tobytes()
            packed=bytearray((cols*rows+7)//8)
            for i,value in enumerate(samples):
                if value>=128:packed[i//8]|=1<<(i%8)
        value={"cols":cols,"rows":rows,"bits":base64.b64encode(packed).decode("ascii")}
        silhouettes[sha]=value;return value
    def safe_asset(folder, relative, expected, size, mask=False):
        path=part_path(folder,relative)
        require(path.is_relative_to(library_root),"Illustrated asset outside library")
        require(git_sha(path.read_bytes())==expected,f"Original Git hash mismatch: {path}")
        with Image.open(path) as im:
            require(list(im.size)==size and "A" in im.mode, f"Illustrated frame/mask dimensions or alpha invalid: {path}")
            require(im.getchannel("A").getbbox() is not None,f"Empty illustrated frame/mask: {path}")
        return path.relative_to(root).as_posix()
    for entry in catalog["athletes"]:
        aid=entry["id"];require(aid not in ids and aid and entry["gender"] in ("male","female"),"Invalid illustrated athlete")
        ids.add(aid)
        path=part_path(library_root,entry["actionSet"]);require(path.is_relative_to(library_root),"Invalid illustrated action set")
        spec=read_json(path)
        require(spec.get("schemaVersion")==1 and REQUIRED<=set(spec["actions"]),"Illustrated action coverage incomplete")
        require(0<spec["fastPeriodMs"]<=spec["normalPeriodMs"],"Invalid cadence")
        declared={};frame_by_id={}
        for name,action in spec["actions"].items():
            source_path=part_path(path.parent,action["source"])
            require(source_path.is_relative_to(library_root),"Illustrated manifest outside library")
            source=read_json(source_path);frames=source[action["group"]]
            require(len(frames)>1 and len({f["id"] for f in frames})==len(frames),"Missing or repeated frame ID")
            cues=action.get("cues")
            if cues is None:cues=[i*action["durationMs"]/len(frames) for i in range(len(frames)+1)]
            require(len(cues)==len(frames)+1 and cues[0]==0 and all(b>a for a,b in zip(cues,cues[1:])),"Invalid illustrated frame timing")
            cid=f"demo/runner/{aid}/illustrated/{name}"
            built=[]
            for i,f in enumerate(frames):
                w=f.get("width",source.get("size",[258,334])[0]);h=334
                reg=f.get("registrationX",w/2);ground=spec["groundY"];size=[w,h]
                image=safe_asset(source_path.parent,f["image"],f["imageGitBlob"],size)
                mask=safe_asset(source_path.parent,f["printMask"],f["printMaskGitBlob"],size,True)
                image_id=f"demo/runner/{aid}/illustrated/cel/{f['id']}"
                mask_id=image_id+"/print-mask"
                r={"path":image,"sourceSize":size,"gitBlob":f["imageGitBlob"]}
                if entry.get("palette"):r["palette"]={**entry["palette"],"centerX":reg}
                mr={"path":mask,"sourceSize":size,"gitBlob":f["printMaskGitBlob"]}
                for key,value in ((image_id,r),(mask_id,mr)):
                    require(key not in resources or resources[key]==value,f"Inconsistent reused cel {key}")
                    resources[key]=value
                bx,by,angle=f["shirtPrint"];ps=f.get("printScale",[1,1])
                # Area coverage of the authored print mask, in the rotated
                # shirt-local ink box, for 1/2/3/4 digit layouts. This is a
                # cheap build-time proxy for occlusion, not runtime readback.
                coverage=[]
                with Image.open(root/mask) as mask_image:
                    alpha=mask_image.getchannel("A");rad=math.radians(angle);cs,sn=math.cos(rad),math.sin(rad)
                    for width in (29,42,46,50):
                        total=0
                        for iy in range(16):
                            for ix in range(16):
                                x=((ix+.5)/16-.5)*width*ps[0];y=((iy+.5)/16-.5)*38*ps[1]
                                px=round(bx+cs*x-sn*y);py=round(by+sn*x+cs*y)
                                total+=alpha.getpixel((px,py)) if 0<=px<w and 0<=py<h else 0
                        coverage.append(round(total/(256*255),4))
                head=f.get("faceCenter",[reg,by-80])
                forehead=f.get("foreheadRight",[head[0]-24,head[1]-25])
                hand=f.get("hand",f.get("rightHand",[reg-35,by]))
                frame={"image":image_id,"printMask":mask_id,"celId":f["id"],"sourceSize":size,
                       "pivot":[reg,ground-.39*h],"groundY":ground,"durationMs":cues[i+1]-cues[i],
                       "anchors":{"bib":[bx,by,46*ps[0],38*ps[1]],"head":head,"forehead":forehead,"hand":hand,"torso":[bx,by]},
                       "shirtPrint":[bx,by,angle],"printScale":ps,"printCoverage":coverage,
                       "silhouette":silhouette(image,f["imageGitBlob"])}
                if "laneProgress" in f:frame["laneProgress"]=f["laneProgress"]
                built.append(frame)
            if "direction" in action:
                progress=[f.get("laneProgress") for f in built]
                require(all(isinstance(v,(int,float)) for v in progress) and progress[0]==0 and progress[-1]==1 and all(a<=b for a,b in zip(progress,progress[1:])),"Invalid lane trajectory")
            if "contactMs" in action:
                require(0<action["contactMs"]<cues[-1],"Invalid contact marker")
            jump=action.get("jump")
            if jump:require(0<=jump["start"]<jump["apex"]<jump["end"]<=cues[-1] and 0<jump["height"]<=h/2,"Invalid jump")
            hold=action.get("impactHoldMs")
            if hold:
                contact=action.get("contactMs")
                require(0<hold<=400 and isinstance(contact,(int,float)) and 0<=contact<cues[-1],"Invalid impact hold")
                i=next(i for i in range(len(cues)-1) if cues[i]<=contact<cues[i+1])
                require(cues[i+1]-contact>=hold,"Impact hold must fit the remaining contact cel")
                if jump:
                    if action.get("catchAtApex"):
                        require(jump["start"]<contact==jump["apex"] and contact+hold<jump["end"],"Powered catch must reach apex at contact and descend after hold")
                    else:require(jump["start"]>=contact+hold,"Jump may not start during the contact hold")
            if action.get("catchAtApex"):
                require(name in ("fever","inferno") and jump and hold and action.get("held"),"Invalid apex catch contract")
            clips[cid]={"playback":"loop" if action.get("loop") else "once","frames":built,
                        "illustrated":{k:v for k,v in action.items() if k not in ("source","group","cues","durationMs")}}
            declared[name]=cid
        # Every variant uses one complete action set. The modes are only the
        # semantic UI thumbnail/registry interface, not fallback animation.
        actors.append({"id":aid,"gender":entry["gender"],"engine":"full-cel-v1",
                       "illustrated":{"actions":declared,"normalPeriodMs":spec["normalPeriodMs"],"fastPeriodMs":spec["fastPeriodMs"]},
                       "modes":{m:{"run":declared["run"]} for m in ("normal","fever","inferno")}})
    require(bool(actors),"Empty illustrated catalog")
    merge_disjoint(result["resources"],resources,"illustrated resources")
    merge_disjoint(result["clips"],clips,"illustrated clips")
    result["actors"]={"runners":actors,**result["actors"]}
    result["illustratedEngine"]="full-cel-v1"
