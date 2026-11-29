"""Export SUP-101 R02 QA as a portable HTML using exact archived assets."""
import argparse,base64,json
from pathlib import Path

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("output",type=Path)
    ap.add_argument("--png-masters",action="store_true",help="Also decode lossless WebP cels into PNG working copies")
    args=ap.parse_args()
    root=Path(__file__).resolve().parent
    html=(root/"index.html").read_text(encoding="utf-8")
    start=html.index("const DATA=")+len("const DATA=")
    data, length=json.JSONDecoder().raw_decode(html[start:])
    for key, relative in data["assets"].items():
        path=(root/relative).resolve()
        if not path.is_relative_to(root):
            raise ValueError("Asset outside review directory")
        mime="image/webp" if path.suffix==".webp" else "image/png"
        data["assets"][key]="data:"+mime+";base64,"+base64.b64encode(path.read_bytes()).decode()
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(html[:start]+json.dumps(data,ensure_ascii=False,separators=(",",":"))+html[start+length:],encoding="utf-8")
    if args.png_masters:
        from PIL import Image
        for actor in data["manifest"]["actors"].values():
            for frame in actor["frames"]:
                target=args.output.parent/frame["pngMaster"]
                target.parent.mkdir(parents=True,exist_ok=True)
                with Image.open(root/frame["image"]) as image:
                    image.save(target,"PNG")
    print(args.output)

if __name__=="__main__":
    main()
