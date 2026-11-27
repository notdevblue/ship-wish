const fleet=/* FLEET_DATA */ {};
const community=/* COMMUNITY_LOGO */ '';
const playable='flight-ready', planned='in-concept';
const stageName={[playable]:'플라이트 레디',[planned]:'컨셉'};
const picks={[playable]:28,[planned]:175};
const usd=n=>n===null?'가격 미확인':`$${n.toLocaleString('en-US')}`;
function starsFor(price){return price===null?0:price>=300?5:price>=100?4:3}
function tierText(n){return n?'★'.repeat(n):'미분류'}
let active=playable;
for(const row of fleet.rows){
 const id=`ship-${row.id}`;
 items[id]={...row,tier:starsFor(row.price)};
 if(row.art)art[id]='/studies/star-citizen/'+row.art;
}
const pools=Object.fromEntries([playable,planned].map(status=>{
 const rows=Object.keys(items).filter(id=>items[id].status===status);
 return [status,{ground:rows.filter(id=>items[id].kind==='ground'),tiers:[3,4,5,0].map(tier=>rows.filter(id=>items[id].kind==='ship'&&items[id].tier===tier))}];
}));
function fleetShip(){
 const r=Math.random(), index=active===planned?(r<.62?1:r<.96?2:3):(r<.62?0:r<.87?1:r<.96?2:3);
 const pool=pools[active].tiers[index];
 const featured=`ship-${picks[active]}`;
 if(pool.includes(featured)&&Math.random()<.5)return featured;
 return pick(pool);
}
function setBanner(status){
 active=status;
 const featured=`ship-${picks[status]}`, row=items[featured];
 $('intro').textContent=`${stageName[status]} 픽업 · ${row.maker}`;
 $('shipname').textContent=row.name;
 $('shipclass').textContent=`${tierText(row.tier)} · ${usd(row.price)} MSRP`;
 $('maker').textContent=`PICKUP / ${row.maker.toUpperCase()}`;
 $('hero').src=art[featured];
 $('hero').alt=row.name;
 $('tier-rates').textContent=status===planned?'3★ 0% · 4★ 62% · 5★ 34% · 미분류 4%':'3★ 62% · 4★ 25% · 5★ 9% · 미분류 4%';
 for(const [i,rate] of (status===planned?[0,62,34,4]:[62,25,9,4]).entries())$('rate-'+i).textContent=rate+'%';
 for(const [id,match] of [['playable',playable],['concept',planned]])$(''+id).setAttribute('aria-pressed',String(status===match));
 $('featured').replaceChildren();
 const seen=Object.keys(items).filter(id=>items[id].status===status&&items[id].kind==='ship'&&id!==featured&&art[id]);
 const cards=status===playable?['ship-60','ship-58','ship-167']:['ship-63',...seen.filter(id=>id!=='ship-63').slice(0,2)];
 for(const id of cards){
  const item=items[id], el=document.createElement('div');el.className='mini';
  const body=document.createElement('div'), label=document.createElement('b'), meta=document.createElement('span');
  label.textContent=item.name;meta.textContent=`${tierText(item.tier)} · ${usd(item.price)}`;
  body.append(label,meta);el.append(art[id]?image(id):document.createElement('span'),body);$('featured').append(el);
 }
}
function fleetList(){
 const query=$('fleet-filter').value.trim().toLowerCase();
 const status=$('fleet-status').value;
 const rows=fleet.rows.filter(row=>(!status||row.status===status)&&`${row.name} ${row.maker} ${row.role}`.toLowerCase().includes(query));
 $('fleet-count').textContent=`${rows.length} / ${fleet.rows.length}`;
 $('fleet-list').replaceChildren(...rows.map(row=>{
  const id=`ship-${row.id}`,item=items[id];
  const li=document.createElement('li'); li.dataset.status=row.status;
  const link=document.createElement('a');
  if(/^[a-z0-9-]+$/.test(row.slug)){link.href='https://api.star-citizen.wiki/api/shipmatrix/vehicles/'+row.slug;link.target='_blank';link.rel='noopener noreferrer';}
  link.textContent=row.name;
  const title=document.createElement('div'), desc=document.createElement('small'), grade=document.createElement('strong');
  desc.textContent=`${stageName[row.status]} · ${row.maker} · ${row.role}${row.art?'':' · 아트 미확인'}${row.kind==='equipment'?' · 추첨 제외':''}`;
  grade.textContent=`${tierText(item.tier)} · ${usd(row.price)}`;
  title.append(link,desc);li.append(art[id]?image(id):document.createElement('span'),title,grade);
  return li;
 }));
}
function decoratePhoto(img){
 const box=document.createElement('span');box.className='photo';box.append(img);
 const credit=document.createElement('span');credit.className='watermark';
 const logo=document.createElement('img');logo.src=community;logo.alt='Made by the Community';
 const text=document.createElement('small');text.textContent='© Cloud Imperium';credit.append(logo,text);box.append(credit);return box;
}
function initFleet(){
 $('playable').onclick=()=>setBanner(playable);$('concept').onclick=()=>setBanner(planned);
 $('fleet-filter').oninput=fleetList;$('fleet-status').onchange=fleetList;
 $('fleet-open').onclick=()=>{fleetList();$('fleet-dialog').showModal()};
 const credit=decoratePhoto($('hero'));credit.classList.add('hero-box');document.querySelector('.banner').prepend(credit);
 $('snapshot').textContent=fleet.date;
 setBanner(playable);
}
