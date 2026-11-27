"""Generate the public fleet edition; keep the offline prototype unchanged."""
import base64
import json
from pathlib import Path

HERE=Path(__file__).resolve().parent
html=(HERE/'ship-wish.html').read_text()

def replace(old,new):
    global html
    if html.count(old)!=1:
        raise ValueError(f'Offline template seam changed: {old[:80]}')
    html=html.replace(old,new,1)

fleet=json.loads((HERE/'fleet.json').read_text())
assert fleet['rows'] and len({row['id'] for row in fleet['rows']})==len(fleet['rows'])
assert all(any(row['status']==status and row['kind']=='ship' and (0 if row['price'] is None else 3 if row['price']<100 else 4 if row['price']<300 else 5)==tier for row in fleet['rows']) for status,tiers in (('flight-ready',(0,3,4,5)),('in-concept',(0,4,5))) for tier in tiers)
assert not any(row['status']=='in-concept' and row['kind']=='ship' and row['price'] is not None and row['price']<100 for row in fleet['rows'])
assert all(any(row['id']==identity and row['status']==status and row['art'] and row['price']>=300 for row in fleet['rows']) for identity,status in ((28,'flight-ready'),(175,'in-concept')))
style=(HERE/'fleet.css').read_text()
js=(HERE/'fleet.js').read_text().replace("/* FLEET_DATA */ {}",json.dumps(fleet,ensure_ascii=False).replace('<','\\u003c')).replace("/* COMMUNITY_LOGO */ ''",json.dumps('data:image/webp;base64,'+base64.b64encode((HERE/'art/community.webp').read_bytes()).decode()))
replace('</style>',style+'</style>')
replace('<div class="stage"><section','<div class="stage"><div class="banner-tabs" role="group" aria-label="기원 배너"><button type="button" class="quiet" id="playable" aria-pressed="true">플라이트 레디</button><button type="button" class="quiet" id="concept" aria-pressed="false">컨셉 함선</button></div><section')
replace('<p>이드리스의 궤적 · CAPITAL SIGNAL</p>','<p id="intro"></p>')
replace('<div class="tech">PICKUP / AEGIS</div><h2>Idris-P</h2><div class="stars" aria-label="별 다섯 개">★★★★★</div><div class="tech">CAPITAL · FRIGATE</div>','<div class="tech" id="maker"></div><h2 id="shipname"></h2><div class="stars" id="shipclass"></div>')
head=html.index('<h3>함선 등장 시</h3>'); end=html.index('<h3>기본 슬롯 확률</h3>',head)
html=html[:head]+'<h3>함선 등장 시</h3><dl><div><dt class="blue">★★★</dt><dd id="rate-0"></dd></div><div><dt class="purple">★★★★</dt><dd id="rate-1"></dd></div><div><dt class="gold">★★★★★</dt><dd id="rate-2"></dd></div><div><dt>미분류</dt><dd id="rate-3"></dd></div></dl>'+html[end:]
replace('<nav aria-label="기원 정보">','<nav aria-label="기원 정보"><button type="button" id="fleet-open" class="quiet">함선 도감</button>')
replace('</main>','<p class="fan">This is an unofficial Star Citizen fan site, not affiliated with the Cloud Imperium group of companies. All content on this site not authored by its host or users are property of their respective owners. <a href="https://robertsspaceindustries.com/">공식 사이트</a> · Star Citizen® © Cloud Imperium Rights LLC and Cloud Imperium Rights Ltd.</p></main>')
replace('<li>함선 등장 시: 소형 60% · 중형 30% · 대형 9.9% · 캐피털 0.1%</li>','<li>함선 등장 시: <span id="tier-rates"></span></li>')
replace('<li>일반 슬롯의 Idris-P 확률은 0.005%. 이 배너의 캐피털은 모두 Idris-P.</li>','<li>USD MSRP 기준: 3★ $100 미만 · 4★ $100–299 · 5★ $300 이상. 가격이 없으면 미분류. 성능 등급이나 현재 구매가는 아니에요.</li><li>5★가 나오면 50%는 픽업 확정, 나머지는 픽업 포함 전체 5★ 균등 추첨. 다른 등급은 등급 내 균등 추첨.</li><li>출처: <a href="https://api.star-citizen.wiki/ship-matrix/vehicles">Star Citizen Wiki Ship Matrix</a> (<span id="snapshot"></span> 수집). 상태는 매트릭스 표기이며, 라이브 서버 실탑승 검증은 아니에요.</li>')
replace('함선 없이 89회가 지나면 다음 슬롯은 함선 확정. 함선 획득 시 카운터가 초기화되며, 이드리스가 확정되는 건 아니에요.','선택한 배너에서 함선 없이 89회가 지나면 다음 슬롯은 함선 확정. 함선 획득 시 해당 배너만 초기화돼요. 지상차량은 천장에 포함되지 않아요.')
replace('<script>','''<dialog id="fleet-dialog" aria-labelledby="fleet-title"><div class="topline"><h2 id="fleet-title">함선 도감 · FLEET INDEX</h2><button type="button" class="quiet" id="fleet-close">닫기</button></div><div class="fleet-controls"><input id="fleet-filter" type="search" placeholder="이름·제조사 검색" aria-label="함선 검색"><select id="fleet-status" aria-label="개발 상태"><option value="">모든 상태</option><option value="flight-ready">플라이트 레디</option><option value="in-concept">컨셉</option></select><span id="fleet-count" aria-live="polite"></span></div><ul id="fleet-list"></ul></dialog><script>''')
start=html.index('const art='); end=html.index('const labels=',start)
html=html[:start]+"const art={};\nconst items={rifle:{name:'P4-AR 소총',kind:'gear',tier:3},pistol:{name:'Coda 권총',kind:'gear',tier:3},helmet:{name:'탐사 헬멧',kind:'gear',tier:3}};\n"+html[end:]
replace("const labels={gear:'FPS 장비',ground:'지상차량',small:'소형 함선',medium:'중형 함선',large:'대형 함선',capital:'캐피털'};","const labels={gear:'FPS 장비',ground:'지상차량',ship:'함선'};")
replace("const colors={gear:'#8acbff',ground:'#94d9c5',small:'#c3a5ff',medium:'#c3a5ff',large:'#ffdc8d',capital:'#ffbd78'};","const colors=['#9fb1ca','','','#8acbff','#c3a5ff','#ffdc8d'];")
replace("const key='ship-wish/v1';",js+"\nconst key='ship-wish/v2';")
replace("Number.isInteger(v.pity)&&v.pity>=0&&v.pity<90","v.pity&&[playable,planned].every(s=>Number.isInteger(v.pity[s])&&v.pity[s]>=0&&v.pity[s]<90)")
replace('pity:0,history:[]','pity:{[playable]:0,[planned]:0},history:[]')
replace("$('pity').textContent=state.pity; $('fill').style.width=`${state.pity/90*100}%`","$('pity').textContent=state.pity[active]; $('fill').style.width=`${state.pity[active]/90*100}%`")
replace("function ground(){return pick(['buggy','ursa'])}","function ground(){return pick(pools[active].ground)}")
start=html.index(' if(state.pity===89'); end=html.index('\nfunction draw(n)',start)
html=html[:start]+''' if(state.pity[active]===89||r>=.95){state.pity[active]=0;return fleetShip()}
 state.pity[active]++;return r>=.85?ground():pick(['rifle','pistol','helmet']);
}
function image(id){const img=document.createElement('img');img.src=art[id];img.alt='';img.loading='lazy';return decoratePhoto(img)}'''+html[end:]
replace("el.dataset.kind=item.kind;el.style.setProperty('--tier',colors[item.kind]);","el.dataset.kind=item.kind;if(item.status)el.dataset.status=item.status;el.style.setProperty('--tier',colors[item.tier]);")
replace("tier.textContent='★'.repeat(item.tier)+' · '+labels[item.kind];","tier.textContent=tierText(item.tier)+' · '+labels[item.kind];")
replace('el.append(tier,name);return el;',"el.append(tier,name);if(item.status){const detail=document.createElement('small');detail.textContent=`${stageName[item.status]} · ${usd(item.price)}`;el.append(detail)}return el;")
replace("drops.includes('idris')?'이드리스 실화냐. 승무원은 별도 모집.':","drops.includes(`ship-${picks[active]}`)?'픽업 신호 포착!':")
start=html.index("$('hero').src=art.idris;"); end=html.index('scatter(document',start)
html=html[:start]+"$('fleet-close').onclick=()=>$('fleet-dialog').close();\ninitFleet();\n"+html[end:]
replace("$(''+id).setAttribute('aria-pressed',String(status===match));","$(id).setAttribute('aria-pressed',String(status===match));\n paint();")
(HERE/'fleet-wish.html').write_text(html)
