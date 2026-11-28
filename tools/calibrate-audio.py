"""Measure the shipping audio at the reference mix and calculate per-source trims."""
import argparse
import base64
import json
import os
import re
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DRAW = ROOT / 'assets' / 'draw'
MIX = ROOT / 'data' / 'audio-mix.json'

# Full user faders. The reference voice levels include the steady-state scene gain,
# or the loudest normal gesture in the case of the spool. Gameplay ducking stays live.
# Each short cue is set by its loudest 400 ms and a separate transient ceiling.
EFFECTS = {
    # key          voice   momentary LUFS   dBTP
    'accept':      (1.00,       -23.5,     -10.0),
    'board':       (0.96,       -23.5,     -10.0),
    'detent':      (0.79,       -28.5,     -11.5),
    'four':        (0.94,       -22.5,      -9.0),
    'identify':    (0.90,       -22.0,     -10.0),
    'omen4':       (0.92,       -23.5,     -10.0),
    'omen5':       (0.67,       -22.5,      -9.0),
    'registered':  (0.92,       -28.5,     -11.5),
    'repeat':      (0.78,       -28.5,     -11.5),
    'scan':        (0.90,       -22.0,     -10.0),
    'slot':        (0.82,       -28.5,     -11.5),
    'spool':       (0.40,       -27.0,     -12.0),
}
MASTER = .93
# key group       voice    integrated LUFS   momentary ceiling   dBTP
SUSTAINED = {
    'trailer':    (.93,         -22.5,           -17.5,          -5.0),
    'berth':      (.85,         -30.5,           -24.5,         -10.0),
    'flight-deck':(.98,         -30.0,           -26.5,         -12.0),
}


def source_files(temp):
    files = {}
    for bank in ('sound-bank', 'flight-deck'):
        script = (DRAW / (bank + '.js')).read_text()
        values = json.loads(script.split('=', 1)[1].strip().removesuffix(';'))
        for key, value in values.items():
            path = temp / (key + '.flac')
            path.write_bytes(base64.b64decode(value, validate=True))
            files[key] = path
    for path in DRAW.glob('ship-*.m4a'):
        ship, role = path.stem.rsplit('-', 1)
        files[role + '-' + ship] = path
    return files


def measure(executable, pair):
    key, path = pair
    filters = []
    if key in EFFECTS:
        voice, momentary_target, peak_ceiling = EFFECTS[key]
        if key == 'identify':
            # In a scored reveal the mechanical opening gives way to the trailer.
            filters.append('atrim=end=3.916667')
        if key == 'spool':
            # The fastest forward turn also shifts the bearing's pitch.
            filters.extend(('aresample=48000', 'asetrate=62400', 'aresample=48000'))
        filters.append('apad=pad_dur=0.4')
    else:
        role = key.split('-ship-')[0]
        voice, integrated_target, momentary_target, peak_ceiling = SUSTAINED[role]
    filters.extend((f'volume={voice * MASTER:.6f}', 'ebur128=peak=true'))
    process = subprocess.run([executable, '-nostdin', '-hide_banner', '-nostats', '-i', str(path),
                              '-af', ','.join(filters), '-f', 'null', '-'],
                             stderr=subprocess.PIPE, text=True, check=True)
    blocks, summary = process.stderr.rsplit('Summary:', 1)
    momentary = max(float(m) for m in re.findall(r'\bM:\s*(-?[\d.]+)', blocks))
    integrated = float(re.search(r'\bI:\s+([-\d.]+) LUFS', summary)[1])
    peak = float(re.search(r'\bPeak:\s+([-\d.]+)', summary)[1])
    trim = min(momentary_target - momentary, peak_ceiling - peak)
    if key not in EFFECTS:
        trim = min(trim, integrated_target - integrated)
    return key, (integrated, momentary, peak, round(trim, 1))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--ffmpeg', default=os.environ.get('FFMPEG', 'ffmpeg'))
    parser.add_argument('--write', action='store_true', help='Update data/audio-mix.json')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as folder:
        files = source_files(Path(folder))
        with ThreadPoolExecutor(max_workers=4) as workers:
            measurements = dict(workers.map(lambda pair: measure(args.ffmpeg, pair), sorted(files.items())))
    print('Source              original I / max M / true peak      trim      calibrated I / max M / true peak')
    trims = {}
    for key, (integrated, momentary, peak, trim) in measurements.items():
        print(f'{key:20} {integrated:6.1f} {momentary:7.1f} {peak:9.1f} {trim:9.1f}'
              f' {integrated + trim:14.1f} {momentary + trim:7.1f} {peak + trim:9.1f}')
        if trim:
            trims[key] = trim
    if args.write:
        MIX.write_text(json.dumps(trims, indent=2) + '\n')


if __name__ == '__main__':
    main()
