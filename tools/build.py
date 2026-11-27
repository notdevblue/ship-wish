"""Bundle the Ship Wish page from explicit source inputs and locked npm tools."""
import argparse
import base64
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FONT = ROOT.parent / 'eva-experiments/assets'
SRC = ROOT / 'src'


def embed(path, mime):
    return f'data:{mime};base64,' + base64.b64encode(path.read_bytes()).decode('ascii')


def literal(value):
    return json.dumps(value, ensure_ascii=False).replace('<', '\\u003c')


def build():
    fleet = json.loads((ROOT / 'data/fleet.json').read_text())
    pickups = json.loads((ROOT / 'data/pickups.json').read_text())
    by_id = {row['id']: row for row in fleet['rows']}
    if len(by_id) != len(fleet['rows']) or not pickups or len(set(pickups)) != len(pickups):
        raise ValueError('Invalid roster or pickup IDs')
    if not all(i in by_id and by_id[i]['kind'] == 'ship' and by_id[i]['art'] for i in pickups):
        raise ValueError('Every pickup needs a matching ship and image')
    font = embed(FONT / 'NotoSansKR.woff2', 'font/woff2')
    css = (SRC / 'styles.css').read_text().replace('/* FONT */',
        f'@font-face{{font-family:"Noto Demo";src:url({font}) format("woff2");font-weight:100 900;font-display:swap}}')
    assets = {'fleet': fleet, 'pickupIds': pickups,
              'community': embed(ROOT / 'assets/community.webp', 'image/webp')}
    scene = subprocess.check_output(['node', '-e', '''
        const {outputFiles} = require('esbuild').buildSync({ entryPoints:['src/dock-scene.js'],
          bundle:true, minify:true, write:false, format:'iife', platform:'browser',
          target:'es2020', legalComments:'inline', supported:{'template-literal':false} });
        process.stdout.write(outputFiles[0].text);
    '''], cwd=ROOT, text=True)
    runtime = scene + '\nconst WishAssets = ' + literal(assets) + ';\n' + '\n'.join(
        (SRC / name).read_text() for name in ('rules.js', 'storage.js', 'cinema.js', 'app.js'))
    license_text = '\n'.join(line.rstrip() for line in (FONT / 'NotoSansKR-OFL.txt').read_text().splitlines())
    three_license = (ROOT / 'node_modules/three/LICENSE').read_text().strip()
    license_text += '\n\nThree.js license\n' + three_license
    html = (SRC / 'index.html').read_text()
    for slot, content in {'STYLES': f'<style>\n{css}</style>', 'RUNTIME': f'<script>\n{runtime}</script>',
                          'LICENSE': f'<!-- Embedded Noto Sans KR license\n{license_text}\n-->'}.items():
        marker = f'<!-- {slot} -->'
        if html.count(marker) != 1:
            raise ValueError(f'Expected one {slot} insertion point')
        html = html.replace(marker, content, 1)
    return html


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT / 'fleet-wish.html')
    parser.parse_args().output.write_text(build())
