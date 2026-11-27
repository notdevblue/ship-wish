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
assert all(any(row['id']==identity and row['kind']=='ship' and row['art'] for row in fleet['rows']) for identity in (28,55,170,175,149,63))
style=(HERE/'fleet.css').read_text()
js=(HERE/'fleet.js').read_text().replace("/* FLEET_DATA */ {}",json.dumps(fleet,ensure_ascii=False).replace('<','\\u003c')).replace("/* COMMUNITY_LOGO */ ''",json.dumps('data:image/webp;base64,'+base64.b64encode((HERE/'art/community.webp').read_bytes()).decode()))
replace('</style>',style+'</style>')
replace('<div class="stage"><section','<div class="stage"><label class="banner-tabs">한정 픽업 <select class="quiet" id="pickup"></select></label><section')
replace('<p>이드리스의 궤적 · CAPITAL SIGNAL</p>','<p id="intro"></p>')
replace('<div class="tech">PICKUP / AEGIS</div><h2>Idris-P</h2><div class="stars" aria-label="별 다섯 개">★★★★★</div><div class="tech">CAPITAL · FRIGATE</div>','<div class="tech" id="maker"></div><h2 id="shipname"></h2><div class="stars" id="shipclass"></div>')
head=html.index('<h3>함선 등장 시</h3>'); end=html.index('<h3>기본 슬롯 확률</h3>',head)
html=html[:head]+'<h3>함선 등장 시</h3><dl><div><dt class="blue">★★★</dt><dd>62%</dd></div><div><dt class="purple">★★★★</dt><dd>25%</dd></div><div><dt class="gold">★★★★★</dt><dd>9%</dd></div><div><dt>미분류</dt><dd>4%</dd></div></dl>'+html[end:]
replace('<nav aria-label="기원 정보">','<nav aria-label="기원 정보"><button type="button" id="fleet-open" class="quiet">함선 도감</button>')
replace('</main>','<p class="fan">This is an unofficial Star Citizen fan site, not affiliated with the Cloud Imperium group of companies. All content on this site not authored by its host or users are property of their respective owners. <a href="https://robertsspaceindustries.com/">공식 사이트</a> · Star Citizen® © Cloud Imperium Rights LLC and Cloud Imperium Rights Ltd.</p></main>')
replace('<li>함선 등장 시: 소형 60% · 중형 30% · 대형 9.9% · 캐피털 0.1%</li>','<li>함선 등장 시: 3★ 62% · 4★ 25% · 5★ 9% · 미분류 4%. 일반 풀은 컨셉과 플라이트 레디 공통.</li>')
replace('<li>일반 슬롯의 Idris-P 확률은 0.005%. 이 배너의 캐피털은 모두 Idris-P.</li>','<li>USD MSRP 기준: 3★ $100 미만 · 4★ $100–299 · 5★ $300 이상. 가격이 없으면 미분류. 성능 등급이나 현재 구매가는 아니에요.</li><li>5★가 나오면 50%는 픽업 확정, 나머지는 픽업 포함 전체 5★ 균등 추첨. 다른 등급은 등급 내 균등 추첨.</li><li>출처: <a href="https://api.star-citizen.wiki/ship-matrix/vehicles">Star Citizen Wiki Ship Matrix</a> (<span id="snapshot"></span> 수집). 상태는 매트릭스 표기이며, 라이브 서버 실탑승 검증은 아니에요.</li>')
replace('5★가 나오면 50%는 픽업 확정, 나머지는 픽업 포함 전체 5★ 균등 추첨. 다른 등급은 등급 내 균등 추첨.','5★가 나오면 50%는 선택한 한정 함선, 나머지 50%는 일반 5★ 중 균등 추첨. 한정 함선은 일반 풀에 나오지 않아요. Kraken은 가격 미확인인 한정 5★ 예외예요. <a href="https://robertsspaceindustries.com/spectrum/community/SC/forum/1/thread/iae-2956-faq-choose-your-adventure">IAE 2956 수량 한정 목록</a> 기준이며 현재 판매 여부와는 무관해요.')
replace('함선 없이 89회가 지나면 다음 슬롯은 함선 확정. 함선 획득 시 카운터가 초기화되며, 이드리스가 확정되는 건 아니에요.','5★ 없이 89회가 지나면 다음 슬롯은 5★ 확정. 반천에서 일반 5★가 나오면 다음 5★는 선택한 픽업 확정이에요. 픽업을 얻으면 다시 반천으로 돌아가고, 픽업을 바꾸거나 새로고침해도 천장과 확정은 이어져요.')
replace('5★가 나오면 50%는 선택한 한정 함선','반천 상태에서 5★가 나오면 50%는 선택한 한정 함선')
replace('90회 천장</b> · 함선 최소 1대','90회 천장</b> · 5★ 함선 확정')
replace('함선 천장 <span class="tech" style="display:inline">/ SHIP GUARANTEE</span>','5★ 천장 · <span id="pity-mode"></span>')
replace('<script>','''<dialog id="fleet-dialog" aria-labelledby="fleet-title"><div class="topline"><h2 id="fleet-title">함선 도감 · FLEET INDEX</h2><button type="button" class="quiet" id="fleet-close">닫기</button></div><div class="fleet-controls"><input id="fleet-filter" type="search" placeholder="이름·제조사 검색" aria-label="함선 검색"><select id="fleet-status" aria-label="개발 상태"><option value="">모든 상태</option><option value="flight-ready">플라이트 레디</option><option value="in-concept">컨셉</option></select><span id="fleet-count" aria-live="polite"></span></div><ul id="fleet-list"></ul></dialog><script>''')
start=html.index('const art='); end=html.index('const labels=',start)
html=html[:start]+"const art={};\nconst items={rifle:{name:'P4-AR 소총',kind:'gear',tier:3},pistol:{name:'Coda 권총',kind:'gear',tier:3},helmet:{name:'탐사 헬멧',kind:'gear',tier:3}};\n"+html[end:]
replace("const labels={gear:'FPS 장비',ground:'지상차량',small:'소형 함선',medium:'중형 함선',large:'대형 함선',capital:'캐피털'};","const labels={gear:'FPS 장비',ground:'지상차량',ship:'함선'};")
replace("const colors={gear:'#8acbff',ground:'#94d9c5',small:'#c3a5ff',medium:'#c3a5ff',large:'#ffdc8d',capital:'#ffbd78'};","const colors=['#9fb1ca','','','#8acbff','#c3a5ff','#ffdc8d'];")
replace("const key='ship-wish/v1';",js+"\nconst key='ship-wish/v3';")
replace("const v=JSON.parse(localStorage.getItem(key));", "const current=localStorage.getItem(key);\n  const v=JSON.parse(current??localStorage.getItem('ship-wish/v2'));\n  if(!current&&v?.pity&&[playable,planned].every(s=>Number.isInteger(v.pity[s])&&v.pity[s]>=0&&v.pity[s]<90))v.pity=Math.max(v.pity[playable],v.pity[planned]);")
replace('return {...v,history:', 'return {...v,guaranteed:v.guaranteed===true,history:')
replace('pity:0,history:[]','pity:0,guaranteed:false,history:[]')
replace("$('pity').textContent=state.pity;","$('pity').textContent=state.pity; $('pity-mode').textContent=state.guaranteed?'다음 5★ 픽업 확정':'반천 · 50/50';")
replace("function ground(){return pick(['buggy','ursa'])}","function ground(){return pick(pool.ground)}")
start=html.index(' if(state.pity===89'); end=html.index('\nfunction draw(n)',start)
html=html[:start]+''' if(state.pity===89)return fleetShip(true);
 state.pity++;
 if(r>=.95)return fleetShip(false);
 return r>=.85?ground():pick(['rifle','pistol','helmet']);
}
function image(id){const img=document.createElement('img');img.src=art[id];img.alt='';img.loading='lazy';return decoratePhoto(img)}'''+html[end:]
replace("el.dataset.kind=item.kind;el.style.setProperty('--tier',colors[item.kind]);","el.dataset.kind=item.kind;if(item.status)el.dataset.status=item.status;if(limited.has(id))el.dataset.limited='true';el.style.setProperty('--tier',colors[item.tier]);")
replace("tier.textContent='★'.repeat(item.tier)+' · '+labels[item.kind];","tier.textContent=tierText(item.tier)+' · '+labels[item.kind];")
replace('el.append(tier,name);return el;',"el.append(tier,name);if(item.status){const detail=document.createElement('small');detail.textContent=`${stageName[item.status]} · ${usd(item.price)}`;el.append(detail)}return el;")
replace("drops.includes('idris')?'이드리스 실화냐. 승무원은 별도 모집.':","drops.includes(active)?'한정 픽업 신호 포착!':")
start=html.index("$('hero').src=art.idris;"); end=html.index('scatter(document',start)
html=html[:start]+"$('fleet-close').onclick=()=>$('fleet-dialog').close();\ninitFleet();\n"+html[end:]

(HERE/'fleet-wish.html').write_text(html)
