"""Bundle the Ship Wish page from explicit source inputs."""
import argparse
import base64
import json
import hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FONT = ROOT / 'assets'
SRC = ROOT / 'src'


def embed(path, mime):
    return f'data:{mime};base64,' + base64.b64encode(path.read_bytes()).decode('ascii')


def literal(value):
    return json.dumps(value, ensure_ascii=False).replace('<', '\\u003c')


def audio_banks(draw, take, write):
    ids = []
    for path in draw.glob(f'ship-*-{take}.m4a'):
        ship = int(path.name.split('-')[1])
        suffix = 'trailer' if take == 'trailer' else 'berth-audio'
        target = draw / f'ship-{ship}-{suffix}.js'
        key = f'{take}-ship-{ship}'
        encoded = base64.b64encode(path.read_bytes()).decode('ascii')
        local = f'(window.SHIP_TRAILER_BANK ||= {{}})["{key}"] = "{encoded}";\n'
        if not target.is_file() or target.read_text() != local:
            if not write:
                raise ValueError(f'Stale local audio bank: {target.name}. Run tools/build.py.')
            target.write_text(local)
        ids.append(ship)
    return sorted(ids)


def resource_manifest(fleet, commercials, entries, orbits, html):
    draw = ROOT / 'assets/draw'
    paths = {ROOT / 'studies/star-citizen' / row['art'] for row in fleet['rows'] if row['art']}
    for path in draw.iterdir():
        if path.name.startswith('ship-'):
            fields = path.stem.split('-')
            ship, kind = int(fields[1]), fields[2]
            used = (kind == 'entry' and ship in entries or
                    kind == 'commercial' and ship in commercials or
                    kind == 'orbit' and ship in orbits and commercials.get(ship, 'orbit') == 'orbit' or
                    kind == 'berth' and commercials.get(ship) == 'berth')
            if (used and path.suffix in ('.webp', '.mp4')) or path.suffix == '.m4a':
                paths.add(path)
        elif (path.suffix in ('.webp', '.mp4', '.js', '.md') and
              not path.name.startswith('catalogue-') and path.name != 'docking-pier.webp'):
            paths.add(path)
    records = []
    for path in sorted(paths):
        data = path.read_bytes()
        records.append([path.relative_to(ROOT).as_posix(), len(data), hashlib.sha256(data).hexdigest()])
    page = html.encode()
    records.append(['fleet-wish.html', len(page), hashlib.sha256(page).hexdigest()])
    return json.dumps({'files': records}, ensure_ascii=False, separators=(',', ':')) + '\n'


def build(write_banks=False):
    fleet = json.loads((ROOT / 'data/fleet.json').read_text())
    pickups = json.loads((ROOT / 'data/pickups.json').read_text())
    by_id = {row['id']: row for row in fleet['rows']}
    if len(by_id) != len(fleet['rows']) or not pickups or len(set(pickups)) != len(pickups):
        raise ValueError('Invalid roster or pickup IDs')
    if not all(i in by_id and by_id[i]['kind'] == 'ship' and by_id[i]['art'] for i in pickups):
        raise ValueError('Every pickup needs a matching ship and image')
    font = embed(FONT / 'NotoSansKR.woff2', 'font/woff2')
    css = (SRC / 'styles.css').read_text().replace('/* FONT */',
        f'@font-face{{font-family:DockKR;src:url({font}) format("woff2");font-weight:100 900;font-display:swap}}')
    # Newly catalogued hulls without a film can still use the dock and their original plate.
    orbit_ids = sorted(int(path.name.split('-')[1]) for path in
                       (ROOT / 'assets/draw').glob('ship-*-orbit-wide.mp4'))
    draw = ROOT / 'assets/draw'
    # Some cuts finish on the existing ship-specific orbit. Others have a new matching berth.
    commercials = {}
    for path in sorted(draw.glob('ship-*-commercial-wide.mp4')):
        ship = int(path.name.split('-')[1])
        berth = 'berth' if (draw / f'ship-{ship}-berth-wide.mp4').is_file() else 'orbit'
        for shot in ('commercial', berth):
            for layout in ('wide', 'portrait'):
                for extension in ('mp4', 'webp'):
                    required = draw / f'ship-{ship}-{shot}-{layout}.{extension}'
                    if not required.is_file():
                        raise ValueError(f'Missing reveal asset: {required.name}')
        commercials[ship] = berth
    trailer_ids = audio_banks(draw, 'trailer', write_banks)
    berth_audio_ids = audio_banks(draw, 'berth', write_banks)
    titles = json.loads((ROOT / 'data/reveal-title-ms.json').read_text())
    if {str(ship) for ship in commercials} != titles.keys() or not all(
        isinstance(ms, (int, float)) and ms > 0 for ms in titles.values()
    ):
        raise ValueError('Each commercial needs its ship-name cue in data/reveal-title-ms.json')
    film_entries = [27, 28, 55, 63, 149, 170, 175, 274, 275]
    assets = {'filmEntries': film_entries,'fleet': fleet, 'pickupIds': pickups, 'orbitIds': orbit_ids, 'commercials': commercials,
              'revealTitleMs': titles,
              'audioTrimDb': json.loads((ROOT / 'data/audio-mix.json').read_text()),
              'trailerIds': trailer_ids, 'berthAudioIds': berth_audio_ids,
              'community': embed(ROOT / 'assets/community.webp', 'image/webp')}
    css += '\n' + '\n'.join((SRC / name).read_text() for name in ('theatre.css', 'panels.css'))
    scripts = ('rules.js', 'storage.js', 'draw-media.js', 'draw-audio.js', 'draw-coupler-layout.js', 'draw-coupler.js', 'draw-gate.js',
               'fleet-index.js', 'app.js', 'draw.js', 'resources.js')
    runtime = 'const WishAssets = ' + literal(assets) + ';\n' + '\n'.join(
        (SRC / name).read_text() for name in scripts)
    license_text = '\n'.join(line.rstrip() for line in (FONT / 'NotoSansKR-OFL.txt').read_text().splitlines())
    html = (SRC / 'index.html').read_text()
    for slot, content in {'STYLES': f'<style>\n{css}</style>', 'RUNTIME': f'<script>\n{runtime}</script>',
                          'LICENSE': f'<!-- Embedded Noto Sans KR license\n{license_text}\n-->'}.items():
        marker = f'<!-- {slot} -->'
        if html.count(marker) != 1:
            raise ValueError(f'Expected one {slot} insertion point')
        html = html.replace(marker, content, 1)
    if write_banks:
        (ROOT / 'ship-resources.json').write_text(resource_manifest(fleet, commercials, film_entries, orbit_ids, html))
    return html


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT / 'fleet-wish.html')
    output = parser.parse_args().output
    output.write_text(build(write_banks=output.resolve() == (ROOT / 'fleet-wish.html').resolve()))
