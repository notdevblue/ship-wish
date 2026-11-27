"""Project a manually retrieved Wiki matrix snapshot onto public fan-demo fields."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re

HERE = Path(__file__).resolve().parents[1]
STUDY = HERE / 'studies/star-citizen'
GROUND = {215,218,271,240,272,143,229,111,112,137,131,136,132,281,134,135,138,145,147}

def en(row, field):
    return (row.get(field) or {}).get('en_EN') or ''

def project(rows):
    manifest = json.loads((STUDY / 'PUBLISH-ASSETS.json').read_text())
    art = {}
    approved = {asset['path']: asset['sha256'] for asset in manifest}
    for asset in manifest:
        name = asset['path']
        if match := re.fullmatch(r'assets/display/ship-(?:full-[ab]-full-[ab]|edition)-rsi-([0-9]+)\.jpg', name):
            file = STUDY / name
            if hashlib.sha256(file.read_bytes()).hexdigest() != asset['sha256']:
                raise ValueError(f'Image hash mismatch: {name}')
            identity = int(match[1])
            if identity not in art or name.startswith('assets/display/ship-edition-'):
                art[identity] = name
    for image in json.loads((STUDY / 'data/ship-rosters/images-manifest.json').read_text()):
        match = re.fullmatch(r'rsi-([0-9]+)', image['ship_id'])
        if not match or not re.fullmatch(r'img-[0-9]+', image['id']):
            continue
        name = f"assets/display/ships-{image['id']}.jpg"
        if name in approved:
            assert hashlib.sha256((STUDY / name).read_bytes()).hexdigest() == approved[name]
            art.setdefault(int(match[1]), name)
    result = []
    for row in rows:
        identity, name = row['id'], row['name']
        status, size, role = (en(row, key) for key in ('production_status','size','type'))
        price = row.get('msrp')
        assert type(identity) is int and identity > 0 and isinstance(name,str) and 0<len(name)<=150
        assert status in ('flight-ready','in-concept')
        assert price is None or type(price) is int and 0<price<100000
        # Equipment beacons remain searchable, but aren't vehicles or a drop.
        kind = 'equipment' if identity in {152,153} else 'ground' if (identity in GROUND or size.lower() in ('vehicle','undefined') or role.lower()=='ground') else 'ship'
        result.append(dict(id=identity,name=name,status=status,price=price,kind=kind,size=size,role=role,
                           maker=row['manufacturer']['name'],art=art.get(identity),slug=row['slug']))
    assert len({r['id'] for r in result}) == len(result)
    return sorted(result,key=lambda r:(r['name'].casefold(),r['id']))

if __name__ == '__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--date',required=True)
    p.add_argument('pages',nargs='+',type=Path)
    a=p.parse_args()
    from datetime import date
    date.fromisoformat(a.date)
    pages=[json.loads(path.read_text()) for path in a.pages]
    totals={page['meta']['total'] for page in pages}
    assert len(totals)==1
    assert all(page['meta']['current_page']==i and page['meta']['last_page']==len(pages) for i,page in enumerate(pages,1))
    rows=[r for page in pages for r in page['data']]
    assert totals=={len(rows)}
    result=project(rows)
    output=dict(date=a.date,source='https://api.star-citizen.wiki/ship-matrix/vehicles',rows=result)
    (HERE/'data/fleet.json').write_text(json.dumps(output,ensure_ascii=False,separators=(',',':'))+'\n')
    print(Counter((r['status'],r['kind']) for r in result), 'art',sum(r['art'] is not None for r in result), 'unpriced',sum(r['price'] is None for r in result))
