"""Build the portable HTML; Pillow is only needed to regenerate image crops."""
import argparse
import base64
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
FONT = HERE.parents[1] / 'eva-experiments' / 'assets'
ASSETS = HERE / 'art'
BOXES = {
    'idris': (408, 78, 762, 279),
    'gladius': (188, 310, 289, 377),
    'cutlass': (392, 309, 516, 377),
    'apollo': (616, 310, 736, 378),
    'buggy': (185, 198, 246, 226),
}

def crop(path):
    from PIL import Image, ImageDraw, ImageFilter
    original = Image.open(path).convert('RGBA')
    if original.size != (850, 464):
        raise ValueError(f'Expected 850 × 464, got {original.size}')
    ASSETS.mkdir(exist_ok=True)
    for key, box in BOXES.items():
        image = original.crop(box)
        w, h = image.size
        mask = Image.new('L', image.size)
        draw = ImageDraw.Draw(mask)
        if key == 'idris':
            # Hand-traced contour excludes the original banner labels.
            hull = [(421,241),(430,210),(448,180),(479,152),(526,131),(544,111),(535,101),
                    (554,87),(579,81),(593,91),(606,98),(634,92),(662,85),(677,86),
                    (690,97),(713,92),(725,110),(741,107),(753,119),(751,134),(738,148),
                    (724,150),(719,173),(699,194),(675,214),(646,221),(609,246),(565,259),
                    (505,274),(460,264)]
            draw.polygon([(x-box[0],y-box[1]) for x,y in hull],fill=255)
            mask = mask.filter(ImageFilter.GaussianBlur(1.7))
        else:
            draw.rectangle((4, 3, w-5, h-4), fill=255)
            mask = mask.filter(ImageFilter.GaussianBlur(3))
        image.putalpha(mask)
        image.save(ASSETS / f'{key}.webp', quality=88, method=6)

def data(path, mime):
    return f'data:{mime};base64,' + base64.b64encode(path.read_bytes()).decode()

parser = argparse.ArgumentParser()
parser.add_argument('--crop-from', type=Path)
parser.add_argument('--output', type=Path, default=HERE / 'ship-wish.html')
args = parser.parse_args()
if args.crop_from:
    crop(args.crop_from)
html = (HERE / 'template.html').read_text()
font = data(FONT / 'NotoSansKR.woff2', 'font/woff2')
html = html.replace('/* EMBED_FONT */', f'@font-face{{font-family:"Noto Demo";src:url({font}) format("woff2");font-weight:100 900;font-display:swap}}')
html = html.replace('/* EMBED_ART */ {}', json.dumps({key: data(ASSETS / f'{key}.webp', 'image/webp') for key in BOXES}))
license_text = '\n'.join(line.rstrip() for line in (FONT / 'NotoSansKR-OFL.txt').read_text().splitlines())
html = html.replace('<!-- EMBED_LICENSE -->', f'<!-- Embedded Noto Sans KR license\n{license_text}\n-->')
args.output.write_text(html)
