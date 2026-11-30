"""Export the exact R07 reviewer as a self-contained HTML file."""
import argparse, base64, json
from pathlib import Path
if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    root=Path(__file__).resolve().parent
    html=(root/'index.html').read_text(encoding='utf-8')
    start=html.index('const DATA=')+len('const DATA=')
    data,length=json.JSONDecoder().raw_decode(html[start:])
    for key,relative in data['assets'].items():
        path=(root/relative).resolve()
        if not path.is_relative_to(root):raise ValueError(relative)
        mime='image/webp' if path.suffix=='.webp' else 'image/png'
        data['assets'][key]=f'data:{mime};base64,'+base64.b64encode(path.read_bytes()).decode('ascii')
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(html[:start]+json.dumps(data,ensure_ascii=False,separators=(',',':'))+html[start+length:],encoding='utf-8')
