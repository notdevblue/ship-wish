import json
import re
import struct
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def movie_seconds(path):
    """Read the ISO movie header without decoding the media payload."""
    with path.open('rb') as stream:
        while header := stream.read(8):
            size, kind = struct.unpack('>I4s', header)
            if size == 1:
                size = struct.unpack('>Q', stream.read(8))[0] - 8
            if kind == b'moov':
                continue
            if kind == b'mvhd':
                fields = stream.read(32)
                scale, duration = (struct.unpack_from('>IQ', fields, 20) if fields[0] == 1
                                   else struct.unpack_from('>II', fields, 12))
                return duration / scale
            if size < 8:
                break
            stream.seek(size - 8, 1)
    raise ValueError(f'Missing movie header in {path.name}')


class BuildTest(unittest.TestCase):
    def test_idris_door_hides_the_variant_in_both_layouts(self):
        draw = ROOT / 'assets/draw'
        for layout in ('wide', 'portrait'):
            for extension in ('mp4', 'webp'):
                suffix = f'-entry-{layout}.{extension}'
                with self.subTest(layout=layout, extension=extension):
                    self.assertEqual((draw / ('ship-27' + suffix)).read_bytes(),
                                     (draw / ('ship-28' + suffix)).read_bytes(),
                                     'Both forms must share the door footage and its slow-decoder fallback.')

    def test_every_ship_name_falls_inside_its_scored_film_in_both_layouts(self):
        draw = ROOT / 'assets/draw'
        cues = json.loads((ROOT / 'data/reveal-title-ms.json').read_text())
        for ship, title_ms in cues.items():
            with self.subTest(ship=ship):
                score = movie_seconds(draw / f'ship-{ship}-trailer.m4a')
                for layout in ('wide', 'portrait'):
                    duration = movie_seconds(draw / f'ship-{ship}-commercial-{layout}.mp4')
                    self.assertGreater(title_ms, 0)
                    self.assertLess(title_ms / 1000, duration)
                    self.assertAlmostEqual(duration, score, delta=.08)

    def test_public_build_has_its_own_source_and_reproduces_artifact(self):
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / 'index.html'
            subprocess.run(['python3', str(ROOT / 'tools/build.py'), '--output', str(output)],
                           cwd=tmp, check=True)
            html = output.read_text()
            self.assertEqual(output.read_bytes(), (ROOT / 'fleet-wish.html').read_bytes())
            self.assertNotRegex(html, r'<!-- (?:STYLES|RUNTIME|LICENSE) -->')
            self.assertEqual(len(re.findall(r'<script>', html)), 1)
            self.assertNotIn('ship-wish/v1', html)
            self.assertNotIn('ship-wish/playable-draw', html)
            self.assertNotIn('research/first-flight/', html)
            for path in ('assets/draw/sound-bank.js', 'assets/draw/flight-deck.js', 'assets/draw/w-first.webp',
                         'assets/draw/p-first.webp', 'assets/draw/credits.md'):
                self.assertIn(path, html)
                self.assertTrue((ROOT / path).is_file(), path)
            pickups = set(json.loads((ROOT / 'data/pickups.json').read_text()))
            rows = json.loads((ROOT / 'data/fleet.json').read_text())['rows']
            rare = [row['id'] for row in rows if row['id'] in pickups or
                    (row['kind'] == 'ship' and (row['price'] or 0) >= 600)]
            assets = json.loads(re.search(r'const WishAssets = (.+);\n', html).group(1))
            cuts = assets['commercials']
            self.assertEqual(set(assets['trailerIds']), set(rare))
            self.assertTrue(set(assets['berthAudioIds']).issubset(rare))
            self.assertEqual({int(ship) for ship in cuts}, set(rare))
            for layout in ('wide', 'portrait'):
                port = f'port-closed-{layout}.webp'
                self.assertIn(port, html)
                self.assertTrue((ROOT / 'assets/draw' / port).is_file(), port)
                for prefix in (f'ship-{ship}' for ship in assets['filmEntries']):
                    for extension in ('mp4', 'webp'):
                        name = f'{prefix}-entry-{layout}.{extension}'
                        self.assertTrue((ROOT / 'assets/draw' / name).is_file(), name)
                for ship, hold in cuts.items():
                    self.assertIn(hold, ('orbit', 'berth'))
                    for shot in ('commercial', hold):
                        for extension in ('mp4', 'webp'):
                            path = ROOT / 'assets/draw' / f'ship-{ship}-{shot}-{layout}.{extension}'
                            self.assertGreater(path.stat().st_size, 0)
                for ship in set(rare) - pickups - {27}:
                    for extension in ('mp4', 'webp'):
                        name = f'ship-{ship}-orbit-{layout}.{extension}'
                        self.assertTrue((ROOT / 'assets/draw' / name).is_file(), name)


if __name__ == '__main__':
    unittest.main()
